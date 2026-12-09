"""Scope Readiness Scorer — computes 0-100 Clarity Index & Risk Assessment."""

from app.schemas import ConflictFlag, ReadinessDimension, ReadinessScore, VagueTermFlag
from app.services.evidence_lock import EvidenceLockedItem


CORE_DIMENSIONS: list[tuple[str, str, tuple[str, ...]]] = [
    ("deliverable", "Deliverables & Pages", ("deliverable", "goal")),
    ("feature", "Core Features", ("feature",)),
    ("date", "Timeline & Deadlines", ("date",)),
    ("budget", "Budget & Pricing", ("budget",)),
    ("content", "Content & Assets", ("content",)),
    ("responsibility", "Hosting & Ownership", ("responsibility",)),
    ("definition_of_done", "Definition of Done", ("definition_of_done",)),
]


def compute_readiness_score(
    locked_items: list[EvidenceLockedItem],
    vague_terms: list[VagueTermFlag],
    conflicts: list[ConflictFlag],
    downgraded_count: int = 0,
) -> ReadinessScore:
    dimensions: list[ReadinessDimension] = []
    blockers: list[str] = []
    confirmed_dims = 0
    dim_points = 0.0

    for key, label, categories in CORE_DIMENSIONS:
        matching = [i for i in locked_items if i.category in categories]
        has_confirmed = any(i.status == "confirmed" for i in matching)
        has_unclear = any(i.status == "unclear" for i in matching)
        has_missing = any(i.status == "missing" for i in matching)

        if has_confirmed and not has_unclear and not has_missing:
            dim_status = "confirmed"
            confirmed_dims += 1
            dim_points += 12.5
        elif has_confirmed and (has_unclear or has_missing):
            dim_status = "unclear"
            dim_points += 7.5
            blockers.append(f"{label} partially specified — unresolved sub-decisions remain")
        elif has_unclear:
            dim_status = "unclear"
            dim_points += 4.5
            blockers.append(f"{label} uses ambiguous wording")
        else:
            dim_status = "missing"
            blockers.append(f"{label} missing")

        dimensions.append(ReadinessDimension(key=key, label=label, status=dim_status))

    vague_penalty = min(16.0, len(vague_terms) * 3.5)
    conflict_penalty = min(16.0, len(conflicts) * 8.0)
    downgrade_penalty = min(12.0, downgraded_count * 6.0)

    raw_score = 12.5 + dim_points - vague_penalty - conflict_penalty - downgrade_penalty
    score = max(5, min(100, round(raw_score)))

    if score >= 75 and confirmed_dims >= 5 and len(conflicts) == 0:
        readiness_label = "Ready to Quote & Build"
    elif score >= 45:
        readiness_label = "Needs Clarification"
    else:
        readiness_label = "High Risk — Do Not Quote Yet"

    if conflicts:
        blockers.insert(0, f"{len(conflicts)} scope/timeline conflict(s) detected")

    return ReadinessScore(
        score=score,
        label=readiness_label,
        confirmed_dimensions=confirmed_dims,
        total_dimensions=len(CORE_DIMENSIONS),
        blockers=blockers[:5],
        dimensions=dimensions,
    )
