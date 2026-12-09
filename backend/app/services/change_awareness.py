"""Project DNA & Change Awareness (Scope Guard Diff Engine)."""

import re

from app.models import BriefVersion, RequirementItem
from app.schemas import DiffItemChange, ScopeDiffOut


CATEGORY_TO_BRIEF_SECTION: dict[str, str] = {
    "deliverable": "Deliverables",
    "goal": "Confirmed Scope",
    "feature": "Features",
    "constraint": "Constraints",
    "date": "Timeline & Deadlines",
    "budget": "Budget & Pricing",
    "responsibility": "Responsibilities & Content",
    "content": "Responsibilities & Content",
    "definition_of_done": "Definition of Done",
    "exclusion": "Out of Scope",
}


def _tokens(text: str) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9]+", text.lower()) if len(t) > 2}


def _find_best_match(
    comp_item: RequirementItem,
    base_items: list[RequirementItem],
    used_base_ids: set[str],
) -> RequirementItem | None:
    """Match requirements across versions by exact normalized title or token Jaccard similarity."""
    comp_title = comp_item.title.strip().lower()
    # 1. Exact category + title match
    for b in base_items:
        if b.id not in used_base_ids and b.category == comp_item.category and b.title.strip().lower() == comp_title:
            return b

    # 2. High token overlap within same category (handles LLM rephrasing like "Payment Processing" vs "Stripe Payments")
    comp_tokens = _tokens(comp_item.title)
    if not comp_tokens:
        return None
    best_item: RequirementItem | None = None
    best_score = 0.0
    for b in base_items:
        if b.id in used_base_ids or b.category != comp_item.category:
            continue
        b_tokens = _tokens(b.title)
        if not b_tokens:
            continue
        union = comp_tokens | b_tokens
        score = len(comp_tokens & b_tokens) / len(union)
        if score >= 0.45 and score > best_score:
            best_score = score
            best_item = b
    return best_item


def compute_scope_diff(base: BriefVersion, compare: BriefVersion) -> ScopeDiffOut:
    """Compare two BriefVersions and identify added, removed, modified, and scope creep items."""
    base_items = list(base.requirements)
    used_base_ids: set[str] = set()

    changes: list[DiffItemChange] = []
    impacted_sections: set[str] = set()
    added_count = 0
    removed_count = 0
    modified_count = 0
    scope_creep_count = 0

    is_base_approved = base.status == "approved"

    for comp_item in compare.requirements:
        section = CATEGORY_TO_BRIEF_SECTION.get(comp_item.category, "Confirmed Scope")
        base_item = _find_best_match(comp_item, base_items, used_base_ids)

        if base_item is None:
            is_creep = (
                is_base_approved
                and comp_item.category in ("deliverable", "feature", "constraint", "date")
                and comp_item.status in ("confirmed", "unclear")
            )
            change_type = "scope_creep_risk" if is_creep else "added"
            if is_creep:
                scope_creep_count += 1
            else:
                added_count += 1
            impacted_sections.add(section)
            changes.append(
                DiffItemChange(
                    change_type=change_type,
                    category=comp_item.category,
                    title=comp_item.title,
                    previous_status=None,
                    new_status=comp_item.status,
                    details=(
                        f"New requirement introduced after approved v{base.version_number} baseline — review scope & estimate impact."
                        if is_creep
                        else f"New {comp_item.status} item added in v{compare.version_number}."
                    ),
                    evidence_quote=comp_item.evidence_quote,
                )
            )
        else:
            used_base_ids.add(base_item.id)
            if (
                base_item.status != comp_item.status
                or (base_item.resolved_answer or "") != (comp_item.resolved_answer or "")
                or base_item.title.strip().lower() != comp_item.title.strip().lower()
                or base_item.description != comp_item.description
            ):
                modified_count += 1
                impacted_sections.add(section)
                changes.append(
                    DiffItemChange(
                        change_type="modified",
                        category=comp_item.category,
                        title=comp_item.title,
                        previous_status=base_item.status,
                        new_status=comp_item.status,
                        details=f"Updated from '{base_item.title}' ({base_item.status}) to '{comp_item.title}' ({comp_item.status}).",
                        evidence_quote=comp_item.evidence_quote,
                    )
                )

    for base_item in base_items:
        if base_item.id not in used_base_ids:
            removed_count += 1
            section = CATEGORY_TO_BRIEF_SECTION.get(base_item.category, "Confirmed Scope")
            impacted_sections.add(section)
            changes.append(
                DiffItemChange(
                    change_type="removed",
                    category=base_item.category,
                    title=base_item.title,
                    previous_status=base_item.status,
                    new_status=None,
                    details=f"Present in v{base.version_number} but absent in v{compare.version_number}.",
                    evidence_quote=base_item.evidence_quote,
                )
            )

    return ScopeDiffOut(
        base_version_id=base.id,
        base_version_number=base.version_number,
        compare_version_id=compare.id,
        compare_version_number=compare.version_number,
        added_count=added_count,
        removed_count=removed_count,
        modified_count=modified_count,
        scope_creep_risk_count=scope_creep_count,
        impacted_brief_sections=sorted(impacted_sections),
        changes=changes,
    )
