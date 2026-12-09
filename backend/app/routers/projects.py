from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AuditEvent, BriefVersion, ClarificationQuestion, Project, RequirementItem
from app.schemas import (
    ApproveVersionRequest,
    BriefUpdateRequest,
    BriefVersionOut,
    ClientReplyApplyRequest,
    ProjectDetailOut,
    ProjectSummaryOut,
    QuestionAnswerRequest,
    RequirementCreateRequest,
    RequirementUpdateRequest,
    ScopeDiffOut,
)
from app.services.change_awareness import compute_scope_diff
from app.services.evidence_lock import find_verbatim_span
from app.services.persistence import recompile_version_brief, version_to_out
from app.services.reply_resolver import apply_client_reply_to_version

router = APIRouter(prefix="/api", tags=["projects"])


def _get_version_or_404(db: Session, version_id: str) -> BriefVersion:
    version = db.query(BriefVersion).filter(BriefVersion.id == version_id).first()
    if not version:
        raise HTTPException(status_code=404, detail="Brief version not found.")
    return version


def _ensure_draft(version: BriefVersion) -> None:
    if version.status == "approved":
        raise HTTPException(
            status_code=409,
            detail="Approved brief versions are immutable. Analyze a follow-up request to create a new draft version.",
        )


@router.get("/projects", response_model=list[ProjectSummaryOut])
def list_projects(
    q: str | None = Query(default=None, max_length=120),
    db: Session = Depends(get_db),
):
    query = db.query(Project)
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter((Project.title.ilike(like)) | (Project.client_name.ilike(like)))
    projects = query.order_by(Project.updated_at.desc()).all()
    summaries: list[ProjectSummaryOut] = []
    for p in projects:
        latest = p.versions[0] if p.versions else None
        summaries.append(
            ProjectSummaryOut(
                id=p.id,
                title=p.title,
                client_name=p.client_name,
                latest_version_number=latest.version_number if latest else 0,
                latest_status=latest.status if latest else "draft",
                created_at=p.created_at,
                updated_at=p.updated_at,
            )
        )
    return summaries


@router.get("/projects/{project_id}", response_model=ProjectDetailOut)
def get_project(project_id: str, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")
    return ProjectDetailOut(
        id=project.id,
        title=project.title,
        client_name=project.client_name,
        created_at=project.created_at,
        updated_at=project.updated_at,
        versions=[version_to_out(v) for v in project.versions],
    )


@router.delete("/projects/{project_id}")
def delete_project(project_id: str, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")
    db.delete(project)
    db.commit()
    return {"deleted": True, "project_id": project_id}


@router.get("/projects/{project_id}/audit")
def get_project_audit(project_id: str, db: Session = Depends(get_db)):
    events = (
        db.query(AuditEvent)
        .filter(AuditEvent.project_id == project_id)
        .order_by(AuditEvent.created_at.desc())
        .limit(100)
        .all()
    )
    return {
        "events": [
            {
                "id": e.id,
                "version_id": e.version_id,
                "action": e.action,
                "actor": e.actor,
                "details": e.details_json,
                "created_at": e.created_at,
            }
            for e in events
        ]
    }


@router.get("/projects/{project_id}/diff", response_model=ScopeDiffOut)
def diff_project_versions(
    project_id: str,
    base_version_id: str = Query(...),
    compare_version_id: str = Query(...),
    db: Session = Depends(get_db),
):
    base = (
        db.query(BriefVersion)
        .filter(BriefVersion.id == base_version_id, BriefVersion.project_id == project_id)
        .first()
    )
    compare = (
        db.query(BriefVersion)
        .filter(BriefVersion.id == compare_version_id, BriefVersion.project_id == project_id)
        .first()
    )
    if not base or not compare:
        raise HTTPException(status_code=404, detail="One or both brief versions were not found for this project.")
    return compute_scope_diff(base, compare)


@router.post("/versions/{version_id}/requirements", response_model=BriefVersionOut)
def create_requirement(
    version_id: str,
    payload: RequirementCreateRequest,
    db: Session = Depends(get_db),
):
    version = _get_version_or_404(db, version_id)
    _ensure_draft(version)

    span = find_verbatim_span(version.raw_request, payload.evidence_quote)
    max_order = max((r.order_index for r in version.requirements), default=-1)
    req = RequirementItem(
        version_id=version.id,
        category=payload.category,
        status=payload.status,
        title=payload.title.strip(),
        description=payload.description.strip(),
        evidence_quote=span.quote if span else payload.evidence_quote,
        evidence_start=span.start_char if span else None,
        evidence_end=span.end_char if span else None,
        evidence_verified=span is not None,
        is_ai_suggestion=False,
        user_edited=True,
        order_index=max_order + 1,
    )
    db.add(req)
    db.flush()
    db.refresh(version)
    recompile_version_brief(db, version)
    db.add(
        AuditEvent(
            project_id=version.project_id,
            version_id=version.id,
            action="requirement_added",
            actor="human",
            details_json={"title": req.title, "status": req.status},
        )
    )
    db.commit()
    db.refresh(version)
    return version_to_out(version)


@router.patch("/versions/{version_id}/requirements/{req_id}", response_model=BriefVersionOut)
def update_requirement(
    version_id: str,
    req_id: str,
    payload: RequirementUpdateRequest,
    db: Session = Depends(get_db),
):
    version = _get_version_or_404(db, version_id)
    _ensure_draft(version)

    req = (
        db.query(RequirementItem)
        .filter(RequirementItem.id == req_id, RequirementItem.version_id == version_id)
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Requirement item not found.")

    if payload.category is not None:
        req.category = payload.category
    if payload.title is not None:
        req.title = payload.title.strip()
    if payload.description is not None:
        req.description = payload.description.strip()
    if payload.resolved_answer is not None:
        req.resolved_answer = payload.resolved_answer.strip() or None
    if payload.evidence_quote is not None:
        span = find_verbatim_span(version.raw_request, payload.evidence_quote)
        if span:
            req.evidence_quote = span.quote
            req.evidence_start = span.start_char
            req.evidence_end = span.end_char
            req.evidence_verified = True
        else:
            req.evidence_quote = payload.evidence_quote.strip() or None
            req.evidence_start = None
            req.evidence_end = None
            req.evidence_verified = False
    if payload.status is not None:
        req.status = payload.status
        if payload.status == "confirmed":
            req.downgraded_reason = None
            req.is_ai_suggestion = False

    req.user_edited = True
    db.flush()
    db.refresh(version)
    recompile_version_brief(db, version)
    db.add(
        AuditEvent(
            project_id=version.project_id,
            version_id=version.id,
            action="requirement_updated",
            actor="human",
            details_json={"req_id": req.id, "title": req.title, "status": req.status},
        )
    )
    db.commit()
    db.refresh(version)
    return version_to_out(version)


@router.delete("/versions/{version_id}/requirements/{req_id}", response_model=BriefVersionOut)
def delete_requirement(version_id: str, req_id: str, db: Session = Depends(get_db)):
    version = _get_version_or_404(db, version_id)
    _ensure_draft(version)
    req = (
        db.query(RequirementItem)
        .filter(RequirementItem.id == req_id, RequirementItem.version_id == version_id)
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Requirement item not found.")

    title = req.title
    db.delete(req)
    db.flush()
    db.refresh(version)
    recompile_version_brief(db, version)
    db.add(
        AuditEvent(
            project_id=version.project_id,
            version_id=version.id,
            action="requirement_deleted",
            actor="human",
            details_json={"title": title},
        )
    )
    db.commit()
    db.refresh(version)
    return version_to_out(version)


@router.post("/versions/{version_id}/questions/{question_id}/answer", response_model=BriefVersionOut)
def answer_question(
    version_id: str,
    question_id: str,
    payload: QuestionAnswerRequest,
    db: Session = Depends(get_db),
):
    version = _get_version_or_404(db, version_id)
    _ensure_draft(version)

    q = (
        db.query(ClarificationQuestion)
        .filter(ClarificationQuestion.id == question_id, ClarificationQuestion.version_id == version_id)
        .first()
    )
    if not q:
        raise HTTPException(status_code=404, detail="Clarification question not found.")

    answer_text = payload.client_answer.strip()
    q.client_answer = answer_text
    q.is_resolved = payload.mark_resolved

    if payload.apply_to_brief:
        cat_map = {
            "timeline": "date",
            "deliverables": "deliverable",
            "payments": "feature",
            "auth": "feature",
            "content": "content",
            "budget": "budget",
            "responsibility": "responsibility",
            "definition_of_done": "definition_of_done",
            "design": "constraint",
            "scope": "feature",
        }
        target_cat = cat_map.get(q.category, "feature")

        matched_req = next(
            (
                r
                for r in version.requirements
                if r.status in ("unclear", "missing") and r.category == target_cat
            ),
            None,
        )
        if matched_req:
            matched_req.status = "confirmed"
            matched_req.resolved_answer = answer_text
            matched_req.is_ai_suggestion = False
            matched_req.user_edited = True
            matched_req.downgraded_reason = None
        else:
            max_order = max((r.order_index for r in version.requirements), default=-1)
            db.add(
                RequirementItem(
                    version_id=version.id,
                    category=target_cat,
                    status="confirmed",
                    title=f"Client Clarification ({q.category})",
                    description=q.question,
                    resolved_answer=answer_text,
                    evidence_quote=q.related_quote,
                    evidence_verified=bool(q.related_quote),
                    is_ai_suggestion=False,
                    user_edited=True,
                    order_index=max_order + 1,
                )
            )
        db.flush()
        db.refresh(version)
        recompile_version_brief(db, version)

    db.add(
        AuditEvent(
            project_id=version.project_id,
            version_id=version.id,
            action="question_answered",
            actor="human",
            details_json={"question": q.question, "answer": answer_text},
        )
    )
    db.commit()
    db.refresh(version)
    return version_to_out(version)


@router.post("/versions/{version_id}/apply-reply", response_model=BriefVersionOut)
def apply_client_reply(
    version_id: str,
    payload: ClientReplyApplyRequest,
    db: Session = Depends(get_db),
):
    """Parse a pasted client reply email/message and resolve matching questions & brief fields."""
    version = _get_version_or_404(db, version_id)
    _ensure_draft(version)
    updated, _count = apply_client_reply_to_version(db, version, payload.reply_text)
    return version_to_out(updated)


@router.patch("/versions/{version_id}/brief", response_model=BriefVersionOut)
def update_brief(
    version_id: str,
    payload: BriefUpdateRequest,
    db: Session = Depends(get_db),
):
    version = _get_version_or_404(db, version_id)
    _ensure_draft(version)

    if payload.brief_data is not None:
        version.brief_data_json = payload.brief_data.model_dump()
        if payload.brief_data.project_title.strip():
            version.project.title = payload.brief_data.project_title.strip()[:200]
        if payload.brief_data.client_name and payload.brief_data.client_name != "To be confirmed":
            version.project.client_name = payload.brief_data.client_name.strip()[:160]
    if payload.checklist is not None:
        version.checklist_json = [c.model_dump() for c in payload.checklist]

    db.add(
        AuditEvent(
            project_id=version.project_id,
            version_id=version.id,
            action="brief_edited",
            actor="human",
            details_json={"version_number": version.version_number},
        )
    )
    db.commit()
    db.refresh(version)
    return version_to_out(version)


@router.post("/versions/{version_id}/approve", response_model=BriefVersionOut)
def approve_version(
    version_id: str,
    payload: ApproveVersionRequest,
    db: Session = Depends(get_db),
):
    version = _get_version_or_404(db, version_id)
    if version.status == "approved":
        return version_to_out(version)

    version.status = "approved"
    version.approved_by = payload.approved_by.strip()
    version.approved_at = datetime.now(timezone.utc)

    db.add(
        AuditEvent(
            project_id=version.project_id,
            version_id=version.id,
            action="version_approved",
            actor="human",
            details_json={
                "version_number": version.version_number,
                "approved_by": version.approved_by,
            },
        )
    )
    db.commit()
    db.refresh(version)
    return version_to_out(version)


@router.get("/versions/{version_id}/export")
def export_version_artifact(
    version_id: str,
    format: str = Query(
        default="markdown",
        pattern="^(markdown|plain|qa_checklist|client_email|client_chat)$",
    ),
    tone: str = Query(default="friendly", pattern="^(friendly|formal)$"),
    db: Session = Depends(get_db),
):
    """Export a confirmed-only brief (markdown/plain), QA checklist, or client clarification message."""
    version = _get_version_or_404(db, version_id)
    brief = version.brief_data_json or {}
    checklist = version.checklist_json or []
    title = brief.get("project_title", "Project Brief")
    client = brief.get("client_name", "To be confirmed")
    slug = title.lower().replace(" ", "-")

    if format == "qa_checklist":
        lines = [f"# QA Acceptance Checklist — {title} (v{version.version_number})", ""]
        confirmed = [r for r in version.requirements if r.status == "confirmed" and r.category != "exclusion"]
        for r in confirmed:
            quote_note = f' *(Source: "{r.evidence_quote}")*' if r.evidence_quote else ""
            lines.append(f"- [ ] Verify **{r.title}** ({r.category}){quote_note}")
        unresolved = [r for r in version.requirements if r.status != "confirmed"]
        if unresolved:
            lines.extend(["", "## Blocked / To Be Confirmed Before QA"])
            for r in unresolved:
                lines.append(f"- [ ] Resolve: {r.title} ({r.status})")
        return {"format": format, "filename": f"{slug}-qa.md", "content": "\n".join(lines)}

    if format == "client_chat":
        open_qs = [q for q in version.questions if not q.is_resolved]
        target_qs = open_qs if open_qs else version.questions
        lines = [f"Quick questions for *{title}*:", ""]
        for idx, q in enumerate(target_qs, 1):
            lines.append(f"{idx}. {q.question}")
        return {"format": format, "filename": f"{slug}-chat.txt", "content": "\n".join(lines)}

    if format == "client_email":
        open_qs = [q for q in version.questions if not q.is_resolved]
        target_qs = open_qs if open_qs else version.questions
        confirmed_titles = [
            r.title for r in version.requirements if r.status == "confirmed" and r.category != "exclusion"
        ][:4]

        if tone == "formal":
            lines = [f"Subject: Scope Clarifications — {title}", "", "Hello,", ""]
            if confirmed_titles:
                lines.append("Confirmed so far:")
                lines.extend([f"• {t}" for t in confirmed_titles])
                lines.append("")
            lines.append("Please confirm the following items to finalize the project brief:")
            lines.append("")
            for idx, q in enumerate(target_qs, 1):
                lines.append(f"{idx}. [{q.priority.upper()}] {q.question}")
            lines.extend(["", "Best regards,"])
        else:
            lines = [f"Subject: Quick questions — {title}", "", "Hi,", ""]
            if confirmed_titles:
                lines.append("Confirmed so far:")
                lines.extend([f"• {t}" for t in confirmed_titles])
                lines.append("")
            lines.append(f"Could you confirm these {len(target_qs)} points before we start?")
            lines.append("")
            for idx, q in enumerate(target_qs, 1):
                lines.append(f"{idx}. {q.question}")
            lines.extend(["", "Thanks!"])
        return {"format": format, "filename": f"{slug}-questions.txt", "content": "\n".join(lines)}

    md_lines = [
        f"# {title}",
        f"**Client:** {client}",
        f"**Version:** v{version.version_number} ({version.status})",
        "",
        "## Summary",
        brief.get("summary", ""),
        "",
        "## Deliverables",
        *[f"- {d}" for d in brief.get("deliverables", ["To be confirmed"])],
        "",
        "## Features",
        *[f"- {f}" for f in brief.get("features", ["To be confirmed"])],
        "",
        "## Tech & Constraints",
        *[f"- {c}" for c in brief.get("constraints", ["To be confirmed"])],
    ]
    out_of_scope = brief.get("out_of_scope") or []
    if out_of_scope:
        md_lines.extend(["", "## Out of Scope", *[f"- {o}" for o in out_of_scope]])
    md_lines.extend(
        [
            "",
            "## Timeline",
            brief.get("timeline_and_deadlines", "To be confirmed"),
            "",
            "## Budget",
            brief.get("budget_and_pricing", "To be confirmed"),
            "",
            "## Ownership & Content",
            brief.get("responsibilities_and_content", "To be confirmed"),
            "",
            "## Definition of Done",
            brief.get("definition_of_done", "To be confirmed"),
            "",
            "## Checklist",
            *[
                f"- [{'x' if c.get('checked') else ' '}] {c.get('title')} ({'Confirmed' if c.get('status') == 'confirmed' else 'To be confirmed'})"
                for c in checklist
            ],
        ]
    )
    if (brief.get("custom_notes") or "").strip():
        md_lines.extend(["", "## Notes", brief["custom_notes"]])

    content = "\n".join(md_lines)
    if format == "plain":
        content = content.replace("# ", "").replace("## ", "").replace("**", "")
        return {"format": "plain", "filename": f"{slug}-brief.txt", "content": content}

    return {"format": "markdown", "filename": f"{slug}-brief.md", "content": content}
