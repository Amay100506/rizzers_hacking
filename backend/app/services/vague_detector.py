"""Deterministic Vague Wording and Conflict Detector."""

import re

from app.schemas import ConflictFlag, VagueTermFlag


VAGUE_LEXICON: list[dict[str, str]] = [
    # Visual / Style ambiguity
    {
        "pattern": r"\bmodern\b",
        "term": "modern",
        "reason": "Subjective design adjective — does not define visual style, reference sites, or brand guidelines.",
        "question": "What does 'modern' look like to you? Can you share 2-3 reference websites or brand guidelines?",
    },
    {
        "pattern": r"\b(clean|sleek|minimalist|minimal|nice|beautiful|attractive|professional)\b",
        "term": "subjective aesthetic term",
        "reason": "Subjective appearance wording without concrete layout, typography, or design tokens.",
        "question": "Do you have existing brand colors, fonts, or reference examples for the visual style?",
    },
    {
        "pattern": r"\b(user[- ]friendly|intuitive|seamless|engaging|responsive)\b",
        "term": "UX quality term",
        "reason": "Broad usability goal without measurable UX criteria, target devices, or accessibility standards.",
        "question": "Which devices/screen sizes must be prioritized, and are there specific UX flows or accessibility standards (e.g., WCAG) required?",
    },
    # Timeline / Urgency ambiguity
    {
        "pattern": r"\b(quickly|asap|soon|fast|urgent|urgently|right away|shortly)\b",
        "term": "vague timeline",
        "reason": "Relative urgency term instead of a concrete target date or milestone schedule.",
        "question": "What exact target launch date or milestone deadline are you aiming for?",
    },
    # Scope / Complexity ambiguity
    {
        "pattern": r"\b(simple|basic|lightweight|standard|regular)\b",
        "term": "vague scope size",
        "reason": "Minimizes complexity without specifying exact pages, user roles, or edge cases.",
        "question": "Which exact pages, user roles, and core actions are mandatory for the initial version?",
    },
    {
        "pattern": r"\b(etc\.?|and more|and so on|similar|stuff like that)\b",
        "term": "open-ended scope ('etc.')",
        "reason": "Open-ended list hides unstated deliverables and creates scope creep risk.",
        "question": "Could you list every specific item intended by the open-ended phrasing so nothing is missed?",
    },
    {
        "pattern": r"\b(scalable|enterprise[- ]grade|robust|high[- ]performance|secure)\b",
        "term": "non-functional requirement",
        "reason": "Broad technical expectation without concrete traffic targets, SLAs, or compliance standards.",
        "question": "What expected user volume, uptime targets, or security/compliance requirements apply?",
    },
    {
        "pattern": r"\b(cheap|affordable|reasonable|budget[- ]friendly|low cost)\b",
        "term": "vague budget",
        "reason": "Qualitative cost expectation without a numeric budget range.",
        "question": "What is your target budget range for this project?",
    },
    {
        "pattern": r"\b(ai[- ]powered|smart|intelligent|automated)\b",
        "term": "vague AI/automation",
        "reason": "Does not specify what AI/automation must actually do, accuracy expectations, or model constraints.",
        "question": "What specific tasks should the AI or automation perform, and how will output quality be evaluated?",
    },
]


def detect_vague_terms(raw_request: str) -> list[VagueTermFlag]:
    """Scan raw_request for vague wording and return exact character spans."""
    flags: list[VagueTermFlag] = []
    seen_spans: set[tuple[int, int]] = set()

    for entry in VAGUE_LEXICON:
        regex = re.compile(entry["pattern"], re.IGNORECASE)
        for match in regex.finditer(raw_request):
            span = (match.start(), match.end())
            if span in seen_spans:
                continue
            seen_spans.add(span)
            matched_text = raw_request[match.start() : match.end()]
            flags.append(
                VagueTermFlag(
                    term=matched_text,
                    quote=matched_text,
                    start_char=match.start(),
                    end_char=match.end(),
                    reason=entry["reason"],
                    suggested_question=entry["question"],
                )
            )

    flags.sort(key=lambda f: (f.start_char if f.start_char is not None else 10**9))
    return flags


def detect_conflicts(raw_request: str) -> list[ConflictFlag]:
    """Detect common scope/timeline/budget contradictions in the client request."""
    lower = raw_request.lower()
    conflicts: list[ConflictFlag] = []

    urgent_match = re.search(
        r"\b(quickly|asap|urgent|urgently|this week|few days|2 days|3 days|48 hours)\b",
        lower,
    )
    heavy_features = re.findall(
        r"\b(e-?commerce|payments?|checkout|multi[- ]tenant|admin dashboard|mobile app|real[- ]time|chat|analytics|rbac|sso|integrations?)\b",
        lower,
    )
    unique_heavy = list(dict.fromkeys(heavy_features))

    if urgent_match and len(unique_heavy) >= 2:
        urgent_phrase = raw_request[urgent_match.start() : urgent_match.end()]
        conflicts.append(
            ConflictFlag(
                title="Timeline vs. Feature Complexity Tension",
                description=(
                    f"Request asks for rapid delivery ('{urgent_phrase}') alongside multiple substantial capabilities "
                    f"({', '.join(unique_heavy[:4])}). Clarify MVP phase vs. full launch."
                ),
                quotes=[urgent_phrase] + unique_heavy[:3],
            )
        )

    simple_match = re.search(r"\b(simple|basic|small|minimal|mvp)\b", lower)
    if simple_match and len(unique_heavy) >= 3:
        simple_phrase = raw_request[simple_match.start() : simple_match.end()]
        conflicts.append(
            ConflictFlag(
                title="'Simple' Framing vs. Multi-Module Scope",
                description=(
                    f"Request describes the project as '{simple_phrase}' while mentioning several complex systems "
                    f"({', '.join(unique_heavy[:4])}). Align on what is truly in Phase 1."
                ),
                quotes=[simple_phrase] + unique_heavy[:3],
            )
        )

    cheap_match = re.search(r"\b(cheap|low budget|small budget|minimal cost)\b", lower)
    custom_match = re.search(r"\b(custom design|from scratch|mobile apps?|native app|full platform)\b", lower)
    if cheap_match and custom_match:
        conflicts.append(
            ConflictFlag(
                title="Budget Expectation vs. Custom Build Scope",
                description="Low-budget phrasing appears alongside custom-build expectations. Clarify budget range or off-the-shelf tooling options.",
                quotes=[
                    raw_request[cheap_match.start() : cheap_match.end()],
                    raw_request[custom_match.start() : custom_match.end()],
                ],
            )
        )

    return conflicts
