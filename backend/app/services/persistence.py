"""Persistence helpers for mapping ORM models to schemas and recompiling drafts."""

from sqlalchemy.orm import Session

from app.models import AuditEvent, BriefVersion, ClarificationQuestion, Project, RequirementItem
from app.schemas import (
    BriefSectionData,
    BriefVersionOut,
    ChecklistItem,
    ClarificationQuestionOut,
    ConflictFlag,
    PipelineTrace,
    RequirementItemOut,
    VagueTermFlag,
)
from app.services.brief_compiler import compile_brief_and_checklist
from app.services.estimator import compute_advisory_estimate
from app.services.evidence_lock import EvidenceLockedItem
from app.services.pipeline import PipelineResult
from app.services.readiness import compute_readiness_score


def version_to_out(version: BriefVersion) -> BriefVersionOut:
    questions_out = [
        ClarificationQuestionOut(
            id=q.id,
            priority=q.priority,
            category=q.category,
            question=q.question,
            rationale=q.rationale,
            related_quote=q.related_quote,
            related_requirement_id=q.related_requirement_id,
            suggested_answers=list(q.suggested_answers_json or []),
            client_answer=q.client_answer,
            is_resolved=q.is_resolved,
            order_index=q.order_index,
        )
        for q in version.questions
    ]
    return BriefVersionOut(
        id=version.id,
        project_id=version.project_id,
        version_number=version.version_number,
        status=version.status,
        raw_request=version.raw_request,
        summary=version.summary,
        engine_used=version.engine_used,
        pipeline_trace=PipelineTrace.model_validate(version.pipeline_trace_json or {}),
        vague_terms=[VagueTermFlag.model_validate(v) for v in (version.vague_terms_json or [])],
        conflicts=[ConflictFlag.model_validate(c) for c in (version.conflicts_json or [])],
        brief_data=BriefSectionData.model_validate(version.brief_data_json),
        checklist=[ChecklistItem.model_validate(c) for c in (version.checklist_json or [])],
        requirements=[RequirementItemOut.model_validate(r) for r in version.requirements],
        questions=questions_out,
        approved_by=version.approved_by,
        approved_at=version.approved_at,
        created_at=version.created_at,
        updated_at=version.updated_at,
    )


def save_pipeline_result(
    db: Session,
    raw_request: str,
    result: PipelineResult,
    project: Project | None = None,
    project_title: str | None = None,
    client_name: str | None = None,
) -> BriefVersion:
    if project is None:
        title = (project_title or result.brief_data.project_title or "Untitled Project").strip()
        project = Project(title=title[:200], client_name=client_name)
        db.add(project)
        db.flush()
        next_version_number = 1
    else:
        existing_max = max((v.version_number for v in project.versions), default=0)
        next_version_number = existing_max + 1
        if client_name and not project.client_name:
            project.client_name = client_name

    version = BriefVersion(
        project_id=project.id,
        version_number=next_version_number,
        status="draft",
        raw_request=raw_request,
        summary=result.summary,
        engine_used=result.engine_used,
        pipeline_trace_json=result.trace.model_dump(),
        vague_terms_json=[v.model_dump() for v in result.vague_terms],
        conflicts_json=[c.model_dump() for c in result.conflicts],
        brief_data_json=result.brief_data.model_dump(),
        checklist_json=[c.model_dump() for c in result.checklist],
    )
    db.add(version)
    db.flush()

    req_ids: list[str] = []
    for idx, item in enumerate(result.locked_items):
        req = RequirementItem(
            version_id=version.id,
            category=item.category,
            status=item.status,
            title=item.title,
            description=item.description,
            evidence_quote=item.evidence_quote,
            evidence_start=item.evidence_start,
            evidence_end=item.evidence_end,
            evidence_verified=item.evidence_verified,
            downgraded_reason=item.downgraded_reason,
            is_ai_suggestion=item.is_ai_suggestion,
            order_index=idx,
        )
        db.add(req)
        db.flush()
        req_ids.append(req.id)

    # Link checklist source_requirement_id accurately
    recompiled_brief, recompiled_checklist = compile_brief_and_checklist(
        project_title=project.title,
        client_name=project.client_name,
        summary=result.summary,
        locked_items=result.locked_items,
        item_ids=req_ids,
    )
    version.brief_data_json = recompiled_brief.model_dump()
    version.checklist_json = [c.model_dump() for c in recompiled_checklist]

    for idx, q in enumerate(result.questions):
        question_row = ClarificationQuestion(
            version_id=version.id,
            priority=q.priority,
            category=q.category,
            question=q.question,
            rationale=q.rationale,
            related_quote=q.related_quote,
            suggested_answers_json=q.suggested_answers,
            order_index=idx,
        )
        db.add(question_row)

    db.add(
        AuditEvent(
            project_id=project.id,
            version_id=version.id,
            action="analyzed",
            actor="system",
            details_json={
                "version_number": next_version_number,
                "engine_used": result.engine_used,
                "evidence_lock_downgraded": result.trace.evidence_lock_downgraded,
            },
        )
    )

    db.commit()
    db.refresh(version)
    return version


def recompile_version_brief(db: Session, version: BriefVersion) -> BriefVersion:
    """Recompile brief_data_json and checklist_json from current RequirementItems."""
    locked_items: list[EvidenceLockedItem] = []
    req_ids: list[str] = []
    resolved_answers: list[str | None] = []

    for r in version.requirements:
        locked_items.append(
            EvidenceLockedItem(
                category=r.category,
                status=r.status,
                title=r.title,
                description=r.description,
                evidence_quote=r.evidence_quote,
                evidence_start=r.evidence_start,
                evidence_end=r.evidence_end,
                evidence_verified=r.evidence_verified,
                downgraded_reason=r.downgraded_reason,
                is_ai_suggestion=r.is_ai_suggestion,
            )
        )
        req_ids.append(r.id)
        resolved_answers.append(r.resolved_answer)

    existing_notes = (version.brief_data_json or {}).get("custom_notes", "")
    existing_title = (version.brief_data_json or {}).get("project_title") or version.project.title
    existing_client = version.project.client_name or (version.brief_data_json or {}).get("client_name")
    if existing_client == "To be confirmed":
        existing_client = None

    confirmed_items = [i for i in locked_items if i.status == "confirmed"]
    unclear_count = sum(1 for i in locked_items if i.status == "unclear")
    missing_count = sum(1 for i in locked_items if i.status == "missing")
    if confirmed_items:
        names = ", ".join(i.title for i in confirmed_items[:5])
        version.summary = (
            f"Confirmed scope mentions: {names}. "
            f"{unclear_count} item(s) require clarification and {missing_count} essential decision(s) remain To be confirmed."
        )

    brief, checklist = compile_brief_and_checklist(
        project_title=existing_title,
        client_name=existing_client,
        summary=version.summary,
        locked_items=locked_items,
        item_ids=req_ids,
        resolved_answers=resolved_answers,
    )
    brief.custom_notes = existing_notes
    version.brief_data_json = brief.model_dump()
    version.checklist_json = [c.model_dump() for c in checklist]

    # Recalculate live Scope Readiness Score after user edits/answers
    trace_dict = dict(version.pipeline_trace_json or {})
    vague_flags = [VagueTermFlag.model_validate(v) for v in (version.vague_terms_json or [])]
    conflicts = [ConflictFlag.model_validate(c) for c in (version.conflicts_json or [])]
    readiness = compute_readiness_score(
        locked_items=locked_items,
        vague_terms=vague_flags,
        conflicts=conflicts,
        downgraded_count=int(trace_dict.get("evidence_lock_downgraded", 0)),
    )
    trace_dict["readiness"] = readiness.model_dump()
    trace_dict["advisory_estimate"] = compute_advisory_estimate(locked_items).model_dump()
    version.pipeline_trace_json = trace_dict

    db.flush()
    return version
