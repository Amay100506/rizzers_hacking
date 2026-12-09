"""Deterministic 6-Stage NLP Analyzer (Domain-Aware + Negation/Exclusion Support).

Produces genuine, evidence-backed extraction from any pasted project request without
fabricating deadlines, prices, features, or responsibilities.
"""

import re

from app.schemas import (
    RawClarificationQuestion,
    RawExtractedRequirement,
    RawExtractionPayload,
)
from app.services.vague_detector import detect_conflicts, detect_vague_terms


def _split_sentences(text: str) -> list[str]:
    """Split text into clean sentences/clauses while keeping original phrasing intact."""
    parts = re.split(r"(?<=[.!?])\s+|\n+|(?<=;)\s+", text.strip())
    return [p.strip() for p in parts if p.strip()]


NEGATION_PREFIX_RE = re.compile(
    r"\b(?:no|not|don't\s+need|do\s+not\s+need|don't\s+want|without|skip|exclude|excluding|omit|not\s+required|phase\s*2(?:\s*only)?|later\s+phase)\b",
    re.I,
)


def _is_negated_in_clause(clause: str, match_start_in_clause: int) -> bool:
    """Check if the matched keyword is preceded closely by a negation/exclusion phrase."""
    window = clause[max(0, match_start_in_clause - 40) : match_start_in_clause]
    return bool(NEGATION_PREFIX_RE.search(window))


def _find_positive_clause(sentences: list[str], pattern: re.Pattern[str]) -> str | None:
    for s in sentences:
        m = pattern.search(s)
        if m and not _is_negated_in_clause(s, m.start()):
            return s
    return None


def _extract_exclusions(sentences: list[str]) -> list[tuple[str, str]]:
    """Extract explicit client exclusions / out-of-scope / Phase-2 deferrals."""
    exclusions: list[tuple[str, str]] = []
    excl_re = re.compile(
        r"\b(?:no\s+(?:need\s+for\s+)?|don't\s+need\s+(?:a|an)?\s*|do\s+not\s+(?:need|include)\s+|without\s+|skip\s+(?:the\s+)?|exclude\s+|out\s+of\s+scope[:\s]+|phase\s*2[:\s]+)([a-z0-9\s\-/&]{3,55})",
        re.I,
    )
    for s in sentences:
        for m in excl_re.finditer(s):
            subject = re.split(r"[.,;!?]|\b(?:for\s+now|right\s+now|yet|initially)\b", m.group(1))[0].strip()
            if len(subject) >= 3 and subject.lower() not in {"rush", "worries", "problem"}:
                exclusions.append((f"Excluded: {subject.title()}", s))
    return exclusions


DELIVERABLE_PATTERNS: list[tuple[str, str, re.Pattern[str]]] = [
    ("E-commerce Website", "Build an online store / e-commerce platform.", re.compile(r"\be-?commerce\b|\bonline\s*store\b|\bshop(?:ping)?\s*(?:site|website|platform)\b", re.I)),
    ("Website / Web Application", "Build a website or web application.", re.compile(r"\b(website|web\s*app(?:lication)?|web\s*portal|site)\b", re.I)),
    ("Mobile Application", "Build a mobile application (iOS/Android).", re.compile(r"\b(mobile\s*app|ios\s*app|android\s*app|react\s*native|flutter)\b", re.I)),
    ("Landing Page", "Create a marketing or product landing page.", re.compile(r"\blanding\s*page\b", re.I)),
    ("Admin Dashboard / Portal", "Provide an administration dashboard or internal portal.", re.compile(r"\b(admin\s*(?:panel|dashboard|portal)|dashboard|backoffice)\b", re.I)),
    ("REST API / Backend Service", "Develop backend APIs or service endpoints.", re.compile(r"\b(api|backend|server|microservice)\b", re.I)),
    ("Website Redesign", "Redesign an existing website or interface.", re.compile(r"\b(redesign|revamp|refresh)\b", re.I)),
]

FEATURE_PATTERNS: list[tuple[str, str, re.Pattern[str]]] = [
    ("Payment Processing", "Support payment collection or checkout.", re.compile(r"\b(payments?|checkout|stripe|razorpay|paypal|billing|subscriptions?)\b", re.I)),
    ("User Accounts & Authentication", "Provide user registration, login, or account management.", re.compile(r"\b(user\s*accounts?|login|sign\s*up|auth(?:entication)?|profiles?|sso)\b", re.I)),
    ("Search & Filtering", "Allow users to search or filter records/products.", re.compile(r"\b(search|filter(?:ing)?|sorting)\b", re.I)),
    ("Booking / Scheduling", "Enable appointment booking, reservations, or calendar scheduling.", re.compile(r"\b(booking|scheduling|appointments?|calendar|reservations?)\b", re.I)),
    ("Notifications & Email Alerts", "Send automated emails, SMS, or push notifications.", re.compile(r"\b(notifications?|email\s*alerts?|sms|push\s*alerts?|reminders?)\b", re.I)),
    ("Content Management (CMS / Blog)", "Allow editing content, pages, or blog posts.", re.compile(r"\b(cms|blog|manage\s*content|edit\s*pages)\b", re.I)),
    ("Analytics & Reporting", "Display metrics, reports, or exportable summaries.", re.compile(r"\b(analytics|reporting|reports?|metrics|export\s*(?:csv|pdf))\b", re.I)),
    ("Contact / Lead Capture Form", "Include a contact, inquiry, or quote request form.", re.compile(r"\b(contact\s*form|lead\s*form|inquiry\s*form|newsletter)\b", re.I)),
    ("Role-Based Access Control", "Support distinct user roles and permissions.", re.compile(r"\b(roles?|permissions?|rbac|multi[- ]tenant)\b", re.I)),
    ("Third-Party Integrations", "Integrate with external tools or APIs.", re.compile(r"\b(integrat(?:e|ion|ions)|webhook|crm|slack|zapier|erp)\b", re.I)),
    ("File Upload / Media Management", "Allow uploading or managing documents/media.", re.compile(r"\b(upload|file\s*management|attachments?|gallery)\b", re.I)),
]

CONCRETE_DATE_RE = re.compile(
    r"\b(?:"
    r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:\s*,?\s*\d{4})?"
    r"|\d{4}-\d{2}-\d{2}"
    r"|\d{1,2}/\d{1,2}(?:/\d{2,4})?"
    r"|in\s+\d+\s+(?:days?|weeks?|months?)"
    r"|within\s+\d+\s+(?:days?|weeks?|months?)"
    r"|by\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|end\s+of\s+(?:week|month|q[1-4]))"
    r"|q[1-4]\s*\d{4}"
    r")\b",
    re.I,
)

VAGUE_DATE_RE = re.compile(
    r"\b(quickly|asap|soon|fast|urgent|urgently|right away|shortly|this week|no rush)\b",
    re.I,
)

BUDGET_RE = re.compile(
    r"(?:[\$€£₹]\s*\d[\d,]*(?:\s*[kKmM])?|\b\d[\d,]*(?:\s*[kK])?\s*(?:usd|eur|inr|gbp|dollars?)\b|\bbudget\s*(?:is|of|:)?\s*[\$€£₹]?\d[\d,]*)",
    re.I,
)

TECH_CONSTRAINT_RE = re.compile(
    r"\b(react|next\.?js|vue|angular|wordpress|shopify|webflow|django|fastapi|python|node\.?js|postgres(?:ql)?|mysql|mongodb|aws|vercel|docker|tailwind|stripe|razorpay|gdpr|hipaa|wcag|seo)\b",
    re.I,
)

RESPONSIBILITY_RE = re.compile(
    r"\b(we(?:'ll|\s+will)\s+(?:provide|supply|send|handle|manage)|client\s+(?:provides?|supplies?|will\s+send)|you(?:'ll|\s+will)\s+(?:handle|host|deploy|write|design)|our\s+team\s+will|copy\s+and\s+images\s+(?:are|will\s+be)\s+(?:ready|provided)|hosting\s+(?:is|will\s+be))\b",
    re.I,
)

CONTENT_MENTION_RE = re.compile(
    r"\b(copy|text|content|images?|photos?|videos?|logo|branding|brand\s*guidelines?|assets?)\b",
    re.I,
)

PAGE_COUNT_RE = re.compile(
    r"\b(\d+\s*pages?(?:\s*:\s*[^.!?]+)?|home\s*page|about\s*page|pricing\s*page|contact\s*page|product\s*pages?)\b",
    re.I,
)

DOD_RE = re.compile(
    r"\b(definition\s+of\s+done|acceptance\s+criteria|revisions?|qa|testing|launch\s+checklist|handoff|handover|staging|sign[- ]off)\b",
    re.I,
)


def _detect_project_type(raw_request: str) -> str:
    lower = raw_request.lower()
    if re.search(r"\be-?commerce|online store|checkout|cart\b", lower):
        return "E-Commerce Platform"
    if re.search(r"\bclinic|patient|booking|appointment|reservation\b", lower):
        return "Booking / Service Portal"
    if re.search(r"\bmobile app|ios|android|flutter|react native\b", lower):
        return "Mobile Application"
    if re.search(r"\bsaas|multi[- ]tenant|subscription|dashboard\b", lower):
        return "SaaS Web Application"
    if re.search(r"\blanding page|marketing site|portfolio\b", lower):
        return "Marketing / Landing Website"
    if re.search(r"\bapi|microservice|backend\b", lower):
        return "Backend API / Integration"
    return "Web Application"


def run_deterministic_extraction(raw_request: str) -> RawExtractionPayload:
    """Run domain-aware deterministic 6-stage NLP extraction over raw_request."""
    sentences = _split_sentences(raw_request)
    project_type = _detect_project_type(raw_request)
    requirements: list[RawExtractedRequirement] = []
    questions: list[RawClarificationQuestion] = []
    seen_titles: set[str] = set()

    def add_req(req: RawExtractedRequirement) -> None:
        key = f"{req.category}:{req.title.lower()}"
        if key not in seen_titles:
            seen_titles.add(key)
            requirements.append(req)

    # 0. Explicit Exclusions / Out-of-Scope
    for excl_title, excl_clause in _extract_exclusions(sentences):
        add_req(
            RawExtractedRequirement(
                category="exclusion",
                status="confirmed",
                title=excl_title,
                description="Client explicitly excluded or deferred this item from initial scope.",
                evidence_quote=excl_clause,
            )
        )

    # 1. Deliverables (negation-aware)
    has_deliverable = False
    for title, desc, pattern in DELIVERABLE_PATTERNS:
        clause = _find_positive_clause(sentences, pattern)
        if clause:
            has_deliverable = True
            add_req(
                RawExtractedRequirement(
                    category="deliverable",
                    status="confirmed",
                    title=title,
                    description=desc,
                    evidence_quote=clause,
                )
            )

    if not has_deliverable:
        add_req(
            RawExtractedRequirement(
                category="deliverable",
                status="missing",
                title="Primary Deliverable / Platform Type",
                description="The request does not explicitly name the final deliverable (website, web app, mobile app, API, etc.).",
                is_ai_suggestion=True,
            )
        )

    # Page / screen count clarity
    page_clause = _find_positive_clause(sentences, PAGE_COUNT_RE)
    if page_clause:
        m = PAGE_COUNT_RE.search(page_clause)
        page_detail = m.group(0).strip() if m else page_clause
        add_req(
            RawExtractedRequirement(
                category="deliverable",
                status="confirmed",
                title="Specified Pages / Sitemap",
                description=f"Client specified: {page_detail}.",
                evidence_quote=page_clause,
            )
        )
    else:
        add_req(
            RawExtractedRequirement(
                category="deliverable",
                status="missing",
                title="Exact Page Count & Sitemap",
                description="Number of pages, screens, or core views is not stated in the request.",
                is_ai_suggestion=True,
            )
        )

    # 2. Features (negation-aware)
    feature_count = 0
    for title, desc, pattern in FEATURE_PATTERNS:
        clause = _find_positive_clause(sentences, pattern)
        if clause:
            feature_count += 1
            add_req(
                RawExtractedRequirement(
                    category="feature",
                    status="confirmed",
                    title=title,
                    description=desc,
                    evidence_quote=clause,
                )
            )
            match_in_clause = pattern.search(clause)
            matched_word = match_in_clause.group(0) if match_in_clause else clause

            if title == "Payment Processing" and not re.search(r"\b(stripe|razorpay|paypal|square|adyen|upi)\b", raw_request, re.I):
                add_req(
                    RawExtractedRequirement(
                        category="feature",
                        status="unclear",
                        title="Payment Gateway & Supported Methods",
                        description="Payments are requested, but gateway provider (e.g., Stripe, Razorpay, PayPal), currencies, and one-time vs. subscription billing are unspecified.",
                        evidence_quote=matched_word,
                    )
                )
            if title == "User Accounts & Authentication" and not re.search(r"\b(google|oauth|sso|email|magic\s*link|2fa|mfa)\b", raw_request, re.I):
                add_req(
                    RawExtractedRequirement(
                        category="feature",
                        status="unclear",
                        title="Authentication Method & User Roles",
                        description="User accounts are requested, but sign-in methods (email/password, OAuth, SSO) and role permissions are unspecified.",
                        evidence_quote=matched_word,
                    )
                )

    if feature_count == 0:
        add_req(
            RawExtractedRequirement(
                category="feature",
                status="missing",
                title="Core Functional Features & User Flows",
                description="No specific functional features or interactive user actions are stated.",
                is_ai_suggestion=True,
            )
        )

    # Domain-specific gap intelligence
    if project_type == "E-Commerce Platform" and not re.search(r"\b(sku|products?|catalog|inventory|shipping|tax|vat|gst)\b", raw_request, re.I):
        add_req(
            RawExtractedRequirement(
                category="feature",
                status="missing",
                title="Product Catalog Size, Shipping & Tax Rules",
                description="E-commerce request does not state initial SKU count, shipping zones/rates, or tax rules.",
                is_ai_suggestion=True,
            )
        )
    if project_type == "Booking / Service Portal" and not re.search(r"\b(cancel|reschedul|timezone|reminder|slot\s*duration)\b", raw_request, re.I):
        add_req(
            RawExtractedRequirement(
                category="feature",
                status="missing",
                title="Cancellation, Rescheduling & Timezone Rules",
                description="Booking portal request does not specify slot durations, timezone handling, or cancellation rules.",
                is_ai_suggestion=True,
            )
        )

    # 3. Timeline / Dates
    concrete_date_match = CONCRETE_DATE_RE.search(raw_request)
    vague_date_match = VAGUE_DATE_RE.search(raw_request)
    if concrete_date_match:
        clause = _find_positive_clause(sentences, CONCRETE_DATE_RE) or concrete_date_match.group(0)
        add_req(
            RawExtractedRequirement(
                category="date",
                status="confirmed",
                title=f"Target Timeline ({concrete_date_match.group(0)})",
                description="Concrete timeframe or target date explicitly mentioned by the client.",
                evidence_quote=clause,
            )
        )
    elif vague_date_match:
        phrase = raw_request[vague_date_match.start() : vague_date_match.end()]
        add_req(
            RawExtractedRequirement(
                category="date",
                status="unclear",
                title=f"Ambiguous Timeline ('{phrase}')",
                description=f"Client used '{phrase}' instead of a concrete launch date or milestone schedule.",
                evidence_quote=phrase,
            )
        )
    else:
        add_req(
            RawExtractedRequirement(
                category="date",
                status="missing",
                title="Target Deadline & Milestones",
                description="No launch date, delivery window, or milestone schedule is mentioned.",
                is_ai_suggestion=True,
            )
        )

    # 4. Constraints & Tech Stack
    tech_matches = list(dict.fromkeys(m.group(0) for m in TECH_CONSTRAINT_RE.finditer(raw_request)))
    if tech_matches:
        first_clause = _find_positive_clause(sentences, TECH_CONSTRAINT_RE) or tech_matches[0]
        add_req(
            RawExtractedRequirement(
                category="constraint",
                status="confirmed",
                title=f"Technology / Compliance Constraint ({', '.join(tech_matches[:4])})",
                description=f"Explicitly referenced platforms, stack, or standards: {', '.join(tech_matches)}.",
                evidence_quote=first_clause,
            )
        )
    else:
        add_req(
            RawExtractedRequirement(
                category="constraint",
                status="missing",
                title="Technical, Hosting & Browser/Device Constraints",
                description="No preferred tech stack, hosting environment, or compliance requirements specified.",
                is_ai_suggestion=True,
            )
        )

    # 5. Budget
    budget_match = BUDGET_RE.search(raw_request)
    if budget_match:
        clause = _find_positive_clause(sentences, BUDGET_RE) or budget_match.group(0)
        add_req(
            RawExtractedRequirement(
                category="budget",
                status="confirmed",
                title=f"Budget Constraint ({budget_match.group(0).strip()})",
                description="Client stated a budget figure or range in the request.",
                evidence_quote=clause,
            )
        )
    else:
        add_req(
            RawExtractedRequirement(
                category="budget",
                status="missing",
                title="Budget Range & Payment Terms",
                description="No budget range, billing model (fixed vs. hourly), or payment schedule is provided.",
                is_ai_suggestion=True,
            )
        )

    # 6. Responsibilities & Content Ownership
    resp_match = RESPONSIBILITY_RE.search(raw_request)
    if resp_match:
        clause = _find_positive_clause(sentences, RESPONSIBILITY_RE) or resp_match.group(0)
        add_req(
            RawExtractedRequirement(
                category="responsibility",
                status="confirmed",
                title="Stated Team / Client Responsibilities",
                description="Client specified ownership for assets, copy, or infrastructure.",
                evidence_quote=clause,
            )
        )
    else:
        add_req(
            RawExtractedRequirement(
                category="responsibility",
                status="missing",
                title="Hosting, Domain & Post-Launch Maintenance Owner",
                description="Not specified who manages domain setup, hosting accounts, and post-launch support.",
                is_ai_suggestion=True,
            )
        )

    content_match = CONTENT_MENTION_RE.search(raw_request)
    if content_match and resp_match:
        add_req(
            RawExtractedRequirement(
                category="content",
                status="confirmed",
                title="Client-Supplied Content & Brand Assets",
                description="Client confirmed they will supply copy/brand assets.",
                evidence_quote=_find_positive_clause(sentences, CONTENT_MENTION_RE) or content_match.group(0),
            )
        )
    elif content_match:
        phrase = raw_request[content_match.start() : content_match.end()]
        add_req(
            RawExtractedRequirement(
                category="content",
                status="unclear",
                title="Content & Brand Asset Ownership",
                description=f"'{phrase}' is mentioned, but it is unclear whether the client supplies final copy/images or expects content creation.",
                evidence_quote=phrase,
            )
        )
    else:
        add_req(
            RawExtractedRequirement(
                category="content",
                status="missing",
                title="Copywriting, Images & Brand Assets",
                description="Unclear who provides website copy, product data, photography, logo, and brand guidelines.",
                is_ai_suggestion=True,
            )
        )

    # 7. Definition of Done
    dod_match = DOD_RE.search(raw_request)
    if dod_match:
        clause = _find_positive_clause(sentences, DOD_RE) or dod_match.group(0)
        add_req(
            RawExtractedRequirement(
                category="definition_of_done",
                status="confirmed",
                title="Acceptance / Handoff Criteria Mentioned",
                description="Client mentioned launch, revision, or QA expectations.",
                evidence_quote=clause,
            )
        )
    else:
        add_req(
            RawExtractedRequirement(
                category="definition_of_done",
                status="missing",
                title="Definition of Done & Revision Policy",
                description="Acceptance criteria, testing sign-off, and included revision rounds are not defined.",
                is_ai_suggestion=True,
            )
        )

    # 8. Vague wording & adaptive questions with 1-click quick-fill options
    vague_flags = detect_vague_terms(raw_request)
    conflicts = detect_conflicts(raw_request)

    seen_questions: set[str] = set()

    def add_question(q: RawClarificationQuestion) -> None:
        norm = q.question.strip().lower()
        if norm not in seen_questions:
            seen_questions.add(norm)
            questions.append(q)

    for req in requirements:
        if req.status == "unclear":
            if req.category == "date":
                add_question(
                    RawClarificationQuestion(
                        priority="high",
                        category="timeline",
                        question="What is your exact target launch date or hard deadline, and are there interim milestones?",
                        rationale=req.description,
                        related_quote=req.evidence_quote,
                        suggested_answers=[
                            "Target launch in 4 weeks",
                            "Phased MVP in 3 weeks, full release in 6 weeks",
                        ],
                    )
                )
            elif "Payment" in req.title:
                add_question(
                    RawClarificationQuestion(
                        priority="high",
                        category="payments",
                        question="Which payment gateway (e.g., Stripe, Razorpay, PayPal) and payment types (one-time, subscriptions, currencies) are required?",
                        rationale=req.description,
                        related_quote=req.evidence_quote,
                        suggested_answers=[
                            "Stripe (Cards + Apple/Google Pay, USD)",
                            "Razorpay (UPI, Cards, Netbanking, INR)",
                        ],
                    )
                )
            elif "Authentication" in req.title:
                add_question(
                    RawClarificationQuestion(
                        priority="medium",
                        category="auth",
                        question="Which login methods (email/password, Google/OAuth, magic links) and user roles are needed?",
                        rationale=req.description,
                        related_quote=req.evidence_quote,
                        suggested_answers=[
                            "Email/password + Google OAuth (Customer & Admin roles)",
                            "Passwordless magic-link email login",
                        ],
                    )
                )
            elif req.category == "content":
                add_question(
                    RawClarificationQuestion(
                        priority="high",
                        category="content",
                        question="Will you supply final text copy, images, and brand assets, or should content creation be included in scope?",
                        rationale=req.description,
                        related_quote=req.evidence_quote,
                        suggested_answers=[
                            "Client provides all copy, logo, and images",
                            "Builder supplies placeholder layout; client swaps copy before launch",
                        ],
                    )
                )

    for v in vague_flags:
        if "modern" in v.term.lower() or "aesthetic" in v.term.lower():
            add_question(
                RawClarificationQuestion(
                    priority="medium",
                    category="design",
                    question=v.suggested_question,
                    rationale=f"Flagged vague wording: '{v.quote}' — {v.reason}",
                    related_quote=v.quote,
                    suggested_answers=[
                        "Clean minimalist SaaS aesthetic (reference links to be shared)",
                        "Follow existing brand palette & typography guide",
                    ],
                )
            )
        elif "timeline" in v.reason.lower() or v.quote.lower() in {"quickly", "asap", "soon", "fast", "urgent"}:
            if not any(q.category == "timeline" for q in questions):
                add_question(
                    RawClarificationQuestion(
                        priority="high",
                        category="timeline",
                        question=v.suggested_question,
                        rationale=f"Flagged vague wording: '{v.quote}' — {v.reason}",
                        related_quote=v.quote,
                        suggested_answers=[
                            "Target launch in 4 weeks",
                            "Phased MVP in 3 weeks",
                        ],
                    )
                )
        else:
            add_question(
                RawClarificationQuestion(
                    priority="medium",
                    category="scope",
                    question=v.suggested_question,
                    rationale=f"Flagged vague wording: '{v.quote}' — {v.reason}",
                    related_quote=v.quote,
                )
            )

    missing_titles = {r.title for r in requirements if r.status == "missing"}
    if "Exact Page Count & Sitemap" in missing_titles:
        add_question(
            RawClarificationQuestion(
                priority="high",
                category="deliverables",
                question="How many pages or core screens are needed for launch (e.g., Home, Catalog, Cart/Checkout, Account, Contact)?",
                rationale="Page count and sitemap are missing from the request.",
                suggested_answers=[
                    "5 core pages: Home, Catalog, Product Detail, Cart/Checkout, Account",
                    "Landing page + Dashboard + Settings (3 views)",
                ],
            )
        )
    if "Product Catalog Size, Shipping & Tax Rules" in missing_titles:
        add_question(
            RawClarificationQuestion(
                priority="high",
                category="scope",
                question="Roughly how many products/SKUs will launch initially, and do you need automated shipping/tax calculations?",
                rationale="E-commerce catalog size and tax/shipping rules significantly affect build effort.",
                suggested_answers=[
                    "Up to 50 SKUs, flat-rate domestic shipping, standard tax",
                    "Digital products only (no physical shipping)",
                ],
            )
        )
    if "Cancellation, Rescheduling & Timezone Rules" in missing_titles:
        add_question(
            RawClarificationQuestion(
                priority="medium",
                category="scope",
                question="What booking slot durations, timezone behavior, and cancellation/rescheduling rules apply?",
                rationale="Booking workflows require explicit scheduling and cancellation rules.",
                suggested_answers=[
                    "30-min slots, local clinic timezone, free cancel up to 24h prior",
                ],
            )
        )
    if "Target Deadline & Milestones" in missing_titles:
        add_question(
            RawClarificationQuestion(
                priority="high",
                category="timeline",
                question="What is your target delivery date or timeline expectation for the first release?",
                rationale="No target date or timeline was stated.",
                suggested_answers=[
                    "Beta in 3 weeks, production launch in 5 weeks",
                    "Flexible — target completion within 6 weeks",
                ],
            )
        )
    if "Copywriting, Images & Brand Assets" in missing_titles:
        add_question(
            RawClarificationQuestion(
                priority="high",
                category="content",
                question="Who will provide the written copy, product/service details, images, and logo/brand guidelines?",
                rationale="Content ownership is missing and frequently delays handoff.",
                suggested_answers=[
                    "Client provides final copy, logo, and photography",
                    "Builder writes starter copy for client review",
                ],
            )
        )
    if "Budget Range & Payment Terms" in missing_titles:
        add_question(
            RawClarificationQuestion(
                priority="medium",
                category="budget",
                question="Do you have a target budget range or preferred engagement model (fixed-scope vs. phased MVP)?",
                rationale="No budget range was specified.",
                suggested_answers=[
                    "Fixed-price MVP ($3,000–$5,000 range, 50% upfront / 50% launch)",
                    "Time & materials / weekly milestone billing",
                ],
            )
        )
    if "Hosting, Domain & Post-Launch Maintenance Owner" in missing_titles:
        add_question(
            RawClarificationQuestion(
                priority="low",
                category="responsibility",
                question="Who will own domain/hosting setup and post-launch maintenance after deployment?",
                rationale="Operational responsibilities are unspecified.",
                suggested_answers=[
                    "Client owns domain/cloud accounts; builder deploys to production",
                    "Builder manages hosting & updates on monthly retainer",
                ],
            )
        )
    if "Definition of Done & Revision Policy" in missing_titles:
        add_question(
            RawClarificationQuestion(
                priority="low",
                category="definition_of_done",
                question="What criteria define final sign-off (e.g., mobile responsiveness, staging review, number of revision rounds)?",
                rationale="Definition of done is not specified.",
                suggested_answers=[
                    "Staging sign-off + mobile/desktop QA + 2 revision rounds included",
                ],
            )
        )

    priority_rank = {"high": 0, "medium": 1, "low": 2}
    questions.sort(key=lambda q: priority_rank.get(q.priority, 3))

    confirmed_items = [r for r in requirements if r.status == "confirmed"]
    unclear_count = sum(1 for r in requirements if r.status == "unclear")
    missing_count = sum(1 for r in requirements if r.status == "missing")

    if confirmed_items:
        confirmed_names = ", ".join(r.title for r in confirmed_items[:5])
        summary = (
            f"Detected {project_type}. Confirmed scope mentions: {confirmed_names}. "
            f"{unclear_count} item(s) require clarification and {missing_count} essential decision(s) remain To be confirmed."
        )
    else:
        summary = (
            f"Detected {project_type} with high-level intent and no concrete specifications yet. "
            f"{unclear_count} item(s) are unclear and {missing_count} essential decision(s) remain To be confirmed."
        )

    return RawExtractionPayload(
        project_type=project_type,
        summary=summary,
        requirements=requirements,
        questions=questions[:10],
        conflicts=conflicts,
    )
