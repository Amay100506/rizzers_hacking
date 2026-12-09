"""Client Reply Auto-Resolver.

Extracts confirmed decisions from a pasted client email/chat reply and maps them
directly onto open ClarificationQuestions and Missing/Unclear RequirementItems.
"""

import re
from rapidfuzz import fuzz
from sqlalchemy.orm import Session

from app.models import AuditEvent, BriefVersion, RequirementItem
from app.services.deterministic_nlp import run_deterministic_extraction
from app.services.persistence import recompile_version_brief


GATEWAY_RE = re.compile(r"\b(stripe|razorpay|paypal|square|adyen|upi)\b", re.I)
AUTH_RE = re.compile(r"\b(google|oauth|sso|email(?:\s*/\s*password)?|magic\s*link|2fa|mfa)\b", re.I)


def _split_clauses(text: str) -> list[str]:
    return [c.strip() for c in re.split(r"(?<=[.!?])\s+|\n+", text.strip()) if c.strip()]


def _find_clause(clauses: list[str], pattern: re.Pattern[str]) -> str | None:
    for c in clauses:
        if pattern.search(c):
            return c
    return None


def _fuzzy_match_clause(
    clauses: list[str], target_texts: list[str], min_score: float = 64.0
) -> str | None:
    """Use RapidFuzz token_set_ratio to match an open question to a reply clause."""
    best_clause: str | None = None
    best_score = min_score
    for clause in clauses:
        if len(clause) < 6:
            continue
        for target in target_texts:
            if not target:
                continue
            score = fuzz.token_set_ratio(clause.lower(), target.lower())
            if score > best_score:
                best_score = score
                best_clause = clause
    return best_clause


def apply_client_reply_to_version(
    db: Session,
    version: BriefVersion,
    reply_text: str,
) -> tuple[BriefVersion, int]:
    """Parse a client reply and resolve matching open questions & requirements."""
    clauses = _split_clauses(reply_text)
    extracted = run_deterministic_extraction(reply_text)
    resolved_count = 0

    # Map category -> confirmed answer phrase from the reply
    resolved_by_cat: dict[str, str] = {}
    for req in extracted.requirements:
        if req.status == "confirmed" and req.evidence_quote:
            # Prefer specific value if present, else full clause
            resolved_by_cat.setdefault(req.category, req.evidence_quote)

    # Check payment gateway & auth specifics directly in reply
    gateway_clause = _find_clause(clauses, GATEWAY_RE)
    auth_clause = _find_clause(clauses, AUTH_RE)

    # 1. Update matching unclear/missing requirements
    for item in version.requirements:
        if item.status == "confirmed":
            continue

        answer: str | None = None
        if item.category == "feature" and "Payment" in item.title and gateway_clause:
            answer = gateway_clause
        elif item.category == "feature" and "Authentication" in item.title and auth_clause:
            answer = auth_clause
        elif item.category in resolved_by_cat:
            answer = resolved_by_cat[item.category]

        if answer:
            item.status = "confirmed"
            item.resolved_answer = answer
            item.is_ai_suggestion = False
            item.downgraded_reason = None
            item.user_edited = True
            resolved_count += 1

    # Add any newly confirmed exclusions or deliverables from reply not already present
    existing_titles = {r.title.lower() for r in version.requirements}
    max_order = max((r.order_index for r in version.requirements), default=-1)
    for req in extracted.requirements:
        if req.status == "confirmed" and req.category == "exclusion" and req.title.lower() not in existing_titles:
            max_order += 1
            db.add(
                RequirementItem(
                    version_id=version.id,
                    category="exclusion",
                    status="confirmed",
                    title=req.title,
                    description=req.description,
                    resolved_answer=req.evidence_quote,
                    is_ai_suggestion=False,
                    user_edited=True,
                    order_index=max_order,
                )
            )
            resolved_count += 1

    # 2. Mark matching open clarification questions as resolved
    q_cat_to_req_cat = {
        "timeline": "date",
        "deliverables": "deliverable",
        "budget": "budget",
        "content": "content",
        "responsibility": "responsibility",
        "definition_of_done": "definition_of_done",
        "payments": "feature",
        "auth": "feature",
    }
    for q in version.questions:
        if q.is_resolved:
            continue
        ans: str | None = None
        if q.category == "payments" and gateway_clause:
            ans = gateway_clause
        elif q.category == "auth" and auth_clause:
            ans = auth_clause
        else:
            mapped_cat = q_cat_to_req_cat.get(q.category)
            if mapped_cat and mapped_cat in resolved_by_cat:
                ans = resolved_by_cat[mapped_cat]
            else:
                ans = _fuzzy_match_clause(
                    clauses,
                    [q.question, *(q.suggested_answers_json or [])],
                    min_score=64.0,
                )

        if ans:
            q.client_answer = ans
            q.is_resolved = True
            resolved_count += 1

    db.flush()
    db.refresh(version)
    recompile_version_brief(db, version)

    db.add(
        AuditEvent(
            project_id=version.project_id,
            version_id=version.id,
            action="client_reply_applied",
            actor="human",
            details_json={"resolved_count": resolved_count},
        )
    )
    db.commit()
    db.refresh(version)
    return version, resolved_count
