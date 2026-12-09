"""Brief & Checklist Compiler.

Compiles an editable Project Brief and Deliverables Checklist strictly from
Evidence-Locked 'confirmed' requirements (and human-provided answers).
Unresolved fields are explicitly marked 'To be confirmed'.
"""

import uuid

from app.schemas import BriefSectionData, ChecklistItem
from app.services.evidence_lock import EvidenceLockedItem


def _format_confirmed_entry(
    title: str, description: str, resolved_answer: str | None = None, category: str = ""
) -> str:
    if resolved_answer:
        if category in ("date", "budget", "responsibility", "content", "definition_of_done"):
            return f"{resolved_answer} (Confirmed by client)"
        return f"{title}: {resolved_answer}"
    if description:
        return f"{title} — {description}"
    return title


def compile_brief_and_checklist(
    project_title: str,
    client_name: str | None,
    summary: str,
    locked_items: list[EvidenceLockedItem],
    item_ids: list[str] | None = None,
    resolved_answers: list[str | None] | None = None,
) -> tuple[BriefSectionData, list[ChecklistItem]]:
    """Build BriefSectionData and ChecklistItem list using ONLY confirmed or human-resolved items."""
    confirmed_scope: list[str] = []
    deliverables: list[str] = []
    features: list[str] = []
    constraints: list[str] = []
    out_of_scope: list[str] = []
    dates: list[str] = []
    budgets: list[str] = []
    responsibilities: list[str] = []
    dods: list[str] = []
    open_decisions: list[str] = []
    checklist: list[ChecklistItem] = []

    for idx, item in enumerate(locked_items):
        req_id = item_ids[idx] if item_ids and idx < len(item_ids) else None
        ans = resolved_answers[idx] if resolved_answers and idx < len(resolved_answers) else None

        is_confirmed = item.status == "confirmed"
        entry = _format_confirmed_entry(item.title, item.description, ans, item.category)

        if is_confirmed:
            if item.category in ("deliverable", "goal"):
                deliverables.append(entry)
                confirmed_scope.append(item.title)
                checklist.append(
                    ChecklistItem(
                        id=str(uuid.uuid4()),
                        title=item.title if not ans else f"{item.title} ({ans})",
                        category=item.category,
                        status="confirmed",
                        evidence_quote=item.evidence_quote,
                        checked=False,
                        source_requirement_id=req_id,
                    )
                )
            elif item.category == "feature":
                features.append(entry)
                confirmed_scope.append(item.title)
                checklist.append(
                    ChecklistItem(
                        id=str(uuid.uuid4()),
                        title=item.title if not ans else f"{item.title} ({ans})",
                        category=item.category,
                        status="confirmed",
                        evidence_quote=item.evidence_quote,
                        checked=False,
                        source_requirement_id=req_id,
                    )
                )
            elif item.category == "constraint":
                constraints.append(entry)
            elif item.category == "exclusion":
                out_of_scope.append(entry)
            elif item.category == "date":
                dates.append(entry)
            elif item.category == "budget":
                budgets.append(entry)
            elif item.category in ("responsibility", "content"):
                responsibilities.append(entry)
            elif item.category == "definition_of_done":
                dods.append(entry)
        else:
            # Unclear or missing items remain open decisions ("To be confirmed")
            open_decisions.append(f"[To be confirmed] {item.title}")
            if item.category in ("deliverable", "feature", "definition_of_done"):
                checklist.append(
                    ChecklistItem(
                        id=str(uuid.uuid4()),
                        title=f"{item.title} — To be confirmed",
                        category=item.category,
                        status="to_be_confirmed",
                        evidence_quote=item.evidence_quote,
                        checked=False,
                        source_requirement_id=req_id,
                    )
                )

    brief = BriefSectionData(
        project_title=project_title or "Untitled Project Brief",
        client_name=client_name.strip() if client_name and client_name.strip() else "To be confirmed",
        summary=summary,
        confirmed_scope=confirmed_scope if confirmed_scope else ["To be confirmed"],
        deliverables=deliverables if deliverables else ["To be confirmed"],
        features=features if features else ["To be confirmed"],
        constraints=constraints if constraints else ["To be confirmed"],
        out_of_scope=out_of_scope,
        timeline_and_deadlines="; ".join(dates) if dates else "To be confirmed",
        budget_and_pricing="; ".join(budgets) if budgets else "To be confirmed",
        responsibilities_and_content="; ".join(responsibilities) if responsibilities else "To be confirmed",
        definition_of_done="; ".join(dods) if dods else "To be confirmed",
        open_decisions=open_decisions,
        custom_notes="",
    )

    return brief, checklist
