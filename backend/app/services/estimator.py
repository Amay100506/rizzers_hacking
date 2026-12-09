"""Advisory Effort & Complexity Estimator.

Strictly labeled as an internal advisory range (never a client commitment),
derived from confirmed deliverables, features, and constraints.
"""

from app.schemas import AdvisoryEstimate
from app.services.evidence_lock import EvidenceLockedItem


CATEGORY_BASE_HOURS: dict[str, tuple[int, int]] = {
    "deliverable": (16, 28),
    "feature": (10, 18),
    "constraint": (4, 8),
    "definition_of_done": (4, 8),
}

HIGH_EFFORT_KEYWORDS = (
    "e-commerce",
    "payment",
    "multi-tenant",
    "rbac",
    "analytics",
    "mobile",
    "booking",
    "integration",
    "admin",
)


def compute_advisory_estimate(locked_items: list[EvidenceLockedItem]) -> AdvisoryEstimate:
    confirmed = [
        i for i in locked_items if i.status == "confirmed" and i.category != "exclusion"
    ]
    min_hrs = 12
    max_hrs = 20
    drivers: list[str] = []

    for item in confirmed:
        base_min, base_max = CATEGORY_BASE_HOURS.get(item.category, (2, 4))
        lower_title = item.title.lower()
        if any(kw in lower_title for kw in HIGH_EFFORT_KEYWORDS):
            base_min += 8
            base_max += 14
        min_hrs += base_min
        max_hrs += base_max
        if item.category in ("deliverable", "feature", "constraint") and len(drivers) < 5:
            drivers.append(item.title)

    # Account for unresolved uncertainty buffer
    unresolved_count = sum(1 for i in locked_items if i.status != "confirmed")
    if unresolved_count > 0:
        max_hrs += unresolved_count * 4

    if max_hrs >= 140 or len(confirmed) >= 6:
        tier = "Multi-Module"
    elif max_hrs >= 70 or len(confirmed) >= 3:
        tier = "Standard"
    else:
        tier = "Lightweight"

    weeks_min = max(1, round(min_hrs / 30))
    weeks_max = max(weeks_min + 1, round(max_hrs / 25))

    return AdvisoryEstimate(
        is_advisory=True,
        complexity_tier=tier,
        estimated_hours_min=min_hrs,
        estimated_hours_max=max_hrs,
        estimated_weeks_range=f"{weeks_min}–{weeks_max} weeks",
        drivers=drivers,
    )
