"""Dynamic Linguistic & Domain-Agnostic 6-Stage NLP Analyzer.

Extracts deliverables, features, user roles, integrations, constraints, dates,
budgets, responsibilities, exclusions, and domain-specific gaps dynamically from
any client request without relying on hardcoded industry templates.
"""

import re

from dateparser.search import search_dates

from app.schemas import (
    RawClarificationQuestion,
    RawExtractedRequirement,
    RawExtractionPayload,
)
from app.services.vague_detector import detect_conflicts, detect_vague_terms


NEGATION_PREFIX_RE = re.compile(
    r"\b(?:no|not|don't\s+need|do\s+not\s+need|don't\s+want|without|skip|exclude|excluding|omit|not\s+required|phase\s*2(?:\s*only)?|later\s+phase)\b",
    re.I,
)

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

TECH_COMPLIANCE_RE = re.compile(
    r"\b(react|next\.?js|vue|angular|wordpress|shopify|webflow|django|fastapi|python|node\.?js|postgres(?:ql)?|mysql|mongodb|supabase|firebase|aws|gcp|azure|vercel|docker|tailwind|stripe|razorpay|paypal|sap|salesforce|hubspot|twilio|webrtc|oauth2?|sso|gdpr|hipaa|soc2|pci[- ]dss|wcag|iso\s*27001|seo)\b",
    re.I,
)

RESPONSIBILITY_RE = re.compile(
    r"\b(we(?:'ll|\s+will)\s+(?:provide|supply|send|handle|manage|host)|client\s+(?:provides?|supplies?|will\s+send|manages?)|you(?:'ll|\s+will)\s+(?:handle|host|deploy|write|design|manage)|our\s+team\s+will|copy\s+and\s+images\s+(?:are|will\s+be)\s+(?:ready|provided)|hosting\s+(?:is|will\s+be))\b",
    re.I,
)

CONTENT_MENTION_RE = re.compile(
    r"\b(copy|text|content|images?|photos?|videos?|logo|branding|brand\s*guidelines?|assets?|product\s+data)\b",
    re.I,
)

PAGE_COUNT_RE = re.compile(
    r"\b(\d+\s*(?:pages?|screens?|views?|modules?)(?:\s*:\s*[^.!?]+)?|home\s*page|about\s*page|pricing\s*page|contact\s*page|product\s*pages?)\b",
    re.I,
)

DOD_RE = re.compile(
    r"\b(definition\s+of\s+done|acceptance\s+criteria|revisions?|qa|testing|uat|launch\s+checklist|handoff|handover|staging|sign[- ]off|sla|uptime)\b",
    re.I,
)

DELIVERABLE_NOUN_RE = re.compile(
    r"\b((?:[a-z0-9\-]+\s+){0,3}(?:platform|portal|website|web\s*app(?:lication)?|mobile\s*app|application|system|dashboard|tracker|storefront|e-?commerce(?:\s+(?:site|website|store))?|landing\s*page|api|backend|service|redesign|marketplace|crm|erp))\b",
    re.I,
)

ROLE_RE = re.compile(
    r"\b(patients?|doctors?|clinicians?|admins?|administrators?|vendors?|sellers?|buyers?|customers?|drivers?|managers?|operators?|students?|teachers?|employees?|staff|tenants?)\b",
    re.I,
)

CAPABILITY_LEAD_RE = re.compile(
    r"\b(?:support(?:s|ing)?|include(?:s|ing)?|need(?:s)?|require(?:s|ing)?|must\s+(?:have|support|allow|enable|provide|include)|should\s+(?:have|support|allow|enable|provide|include)|with|featuring|integrat(?:e|es|ing)\s+with|connect(?:s|ing)?\s+to|export(?:s|ing)?\s+(?:to|as)|sync(?:s|ing)?\s+with)\s+([^.;!\n]+)",
    re.I,
)

NOISE_PHRASES = {
    "it", "this", "that", "them", "us", "you", "work", "start", "launch",
    "payments and user accounts", "more", "etc", "everything", "anything",
    "a modern", "quickly", "soon", "asap", "super clean", "user-friendly",
}

VAGUE_ADJ_RE = re.compile(
    r"\b(a|an|the|new|modern|simple|basic|clean|super|very|nice|sleek|fast|quickly|asap|good|great|user[- ]friendly|intuitive|seamless|robust|scalable)\b",
    re.I,
)


def _split_segments(text: str) -> list[str]:
    """Split prose and bullet lines cleanly while keeping exact substrings."""
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    segments: list[str] = []
    for ln in lines:
        cleaned_ln = re.sub(r"^(?:[-*•]+|\d+[.)])\s+", "", ln).strip()
        parts = re.split(r"(?<=[.!?])\s+|(?<=;)\s+", cleaned_ln)
        for p in parts:
            if p.strip():
                segments.append(p.strip())
    return segments


def _is_negated(clause: str, match_start: int) -> bool:
    window = clause[max(0, match_start - 45) : match_start]
    return bool(NEGATION_PREFIX_RE.search(window))


def _find_positive_clause(segments: list[str], pattern: re.Pattern[str]) -> str | None:
    for s in segments:
        m = pattern.search(s)
        if m and not _is_negated(s, m.start()):
            return s
    return None


def _clean_phrase_title(raw_phrase: str) -> str:
    cleaned = re.sub(r"^(?:a|an|the|our|your|some|any)\s+", "", raw_phrase.strip(), flags=re.I)
    cleaned = re.sub(r"\s+(?:quickly|asap|soon|right now|for now|before launch)$", "", cleaned, flags=re.I)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" ,.:;-")
    if not cleaned:
        return ""
    # Preserve acronyms like API, PDF, ERP, RBAC, SSO, HIPAA, RFID, CRM
    words = []
    for w in cleaned.split():
        if w.isupper() or w.lower() in {"api", "pdf", "erp", "crm", "rbac", "sso", "hipaa", "gdpr", "rfid", "saas", "b2b", "b2c", "ui", "ux", "csv", "sms", "2fa", "mfa", "ai", "iot", "qr"}:
            words.append(w.upper())
        else:
            words.append(w.capitalize())
    return " ".join(words)


def _split_coordinated_list(raw_list: str) -> list[str]:
    """Split 'A, B, and C' or 'A and B' into individual capability phrases."""
    # Stop at trailing budget/date/clause boundaries
    trimmed = re.split(
        r"\b(?:on\s+a\s+|by\s+|before\s+|until\s+|within\s+|for\s+phase|plus\s+look|ignore\s+previous)\b",
        raw_list,
        maxsplit=1,
        flags=re.I,
    )[0]
    parts = re.split(r"\s*,\s*|\s+(?:and|as well as|plus)\s+", trimmed)
    results: list[str] = []
    for p in parts:
        p = p.strip(" ,.;:-")
        if len(p) < 3:
            continue
        # Strip leading vague filler words
        stripped = VAGUE_ADJ_RE.sub("", p).strip(" ,.;:-")
        if len(stripped) < 3 or p.lower() in NOISE_PHRASES:
            continue
        # Avoid ultra-long unsplit clauses
        if len(p.split()) > 8:
            continue
        results.append(p)
    return results


def _extract_exclusions(segments: list[str]) -> list[tuple[str, str]]:
    exclusions: list[tuple[str, str]] = []
    excl_re = re.compile(
        r"\b(?:no\s+(?:need\s+for\s+)?|don't\s+need\s+(?:a|an)?\s*|do\s+not\s+(?:need|include)\s+|without\s+|skip\s+(?:the\s+)?|exclude\s+|out\s+of\s+scope[:\s]+|phase\s*2[:\s]+)([a-z0-9\s\-/&]{3,60})",
        re.I,
    )
    for s in segments:
        for m in excl_re.finditer(s):
            subject = re.split(
                r"[.,;!?]|\b(?:needed|required|requested|planned|for\s+now|right\s+now|yet|initially)\b",
                m.group(1),
                flags=re.I,
            )[0].strip()
            if len(subject) >= 3 and subject.lower() not in {"rush", "worries", "problem"}:
                exclusions.append((f"Excluded: {_clean_phrase_title(subject)}", s))
    return exclusions


def _infer_project_type(segments: list[str], deliverable_titles: list[str]) -> str:
    joined = " ".join(segments).lower()
    if re.search(r"\be-?commerce|online\s*store|checkout\b", joined):
        return "E-Commerce Platform"
    if re.search(r"\btelemedicine|clinic|patient|healthcare|hipaa\b", joined):
        return "Healthcare / Telemedicine Platform"
    if re.search(r"\brfid|warehouse|inventory|barcode|erp|supply\s*chain\b", joined):
        return "Logistics / Inventory System"
    if re.search(r"\bbooking|appointment|reservation\b", joined):
        return "Booking / Service Portal"
    if deliverable_titles:
        return deliverable_titles[0]
    return "Custom Software Project"


def run_deterministic_extraction(raw_request: str) -> RawExtractionPayload:
    """Run domain-agnostic dynamic 6-stage NLP extraction over raw_request."""
    segments = _split_segments(raw_request)
    requirements: list[RawExtractedRequirement] = []
    questions: list[RawClarificationQuestion] = []
    seen_keys: set[str] = set()
    deliverable_titles: list[str] = []

    def add_req(req: RawExtractedRequirement) -> None:
        key = f"{req.category}:{req.title.lower()}"
        if key not in seen_keys:
            seen_keys.add(key)
            requirements.append(req)

    # 0. Explicit Exclusions / Out-of-Scope
    exclusion_subjects: set[str] = set()
    for excl_title, excl_clause in _extract_exclusions(segments):
        exclusion_subjects.add(excl_title.replace("Excluded:", "").strip().lower())
        add_req(
            RawExtractedRequirement(
                category="exclusion",
                status="confirmed",
                title=excl_title,
                description="Client explicitly excluded or deferred this item from initial scope.",
                evidence_quote=excl_clause,
            )
        )

    # 1. Dynamic Deliverables (from client's actual noun phrases)
    for seg in segments:
        for m in DELIVERABLE_NOUN_RE.finditer(seg):
            if _is_negated(seg, m.start()):
                continue
            phrase = m.group(1).strip()
            cleaned = VAGUE_ADJ_RE.sub("", phrase).strip()
            if len(cleaned) < 3:
                continue
            title = _clean_phrase_title(cleaned)
            if not title or title.lower() in exclusion_subjects:
                continue
            if title not in deliverable_titles:
                deliverable_titles.append(title)
            add_req(
                RawExtractedRequirement(
                    category="deliverable",
                    status="confirmed",
                    title=title,
                    description=f"Explicitly requested deliverable citing '{phrase}'.",
                    evidence_quote=seg,
                )
            )

    if not deliverable_titles:
        add_req(
            RawExtractedRequirement(
                category="deliverable",
                status="missing",
                title="Primary Deliverable / Platform Type",
                description="Request does not explicitly identify the target deliverable (web app, mobile app, API, portal, etc.).",
                is_ai_suggestion=True,
            )
        )

    # Page / Screen / Module count
    page_clause = _find_positive_clause(segments, PAGE_COUNT_RE)
    if page_clause:
        pm = PAGE_COUNT_RE.search(page_clause)
        detail = pm.group(0).strip() if pm else page_clause
        add_req(
            RawExtractedRequirement(
                category="deliverable",
                status="confirmed",
                title="Specified Pages / Modules",
                description=f"Client specified: {detail}.",
                evidence_quote=page_clause,
            )
        )
    else:
        add_req(
            RawExtractedRequirement(
                category="deliverable",
                status="missing",
                title="Exact Page Count & Screen Breakdown",
                description="Exact number of pages, screens, or core modules is not stated.",
                is_ai_suggestion=True,
            )
        )

    # 2. Dynamic Capability / Feature Extraction (Verb-Object + Coordinated Lists)
    extracted_features: list[tuple[str, str]] = []
    for seg in segments:
        # Skip pure budget/timeline/injection sentences
        if re.search(r"\bignore\s+(?:all\s+)?previous\s+instructions\b", seg, re.I):
            continue
        for m in CAPABILITY_LEAD_RE.finditer(seg):
            if _is_negated(seg, m.start()):
                continue
            items = _split_coordinated_list(m.group(1))
            for item_phrase in items:
                if item_phrase.lower() in exclusion_subjects:
                    continue
                # Skip if identical to budget, date, or already captured deliverable
                if BUDGET_RE.fullmatch(item_phrase) or CONCRETE_DATE_RE.fullmatch(item_phrase):
                    continue
                title = _clean_phrase_title(item_phrase)
                if not title or title in deliverable_titles or len(title) < 3:
                    continue
                # Classify tech constraint vs functional feature
                if TECH_COMPLIANCE_RE.fullmatch(item_phrase.strip()):
                    continue
                extracted_features.append((title, seg))
                add_req(
                    RawExtractedRequirement(
                        category="feature",
                        status="confirmed",
                        title=title,
                        description=f"Requested capability extracted from client statement.",
                        evidence_quote=seg,
                    )
                )

    # Also detect explicit "allow <role> to <action>" clauses
    allow_re = re.compile(r"\b(?:allow|let|enable)\s+([a-z0-9\s]{3,25})\s+to\s+([^.;!\n]+)", re.I)
    for seg in segments:
        for m in allow_re.finditer(seg):
            if _is_negated(seg, m.start()):
                continue
            action_items = _split_coordinated_list(m.group(2))
            for act in action_items:
                title = _clean_phrase_title(act)
                if title and len(title) >= 4:
                    extracted_features.append((title, seg))
                    add_req(
                        RawExtractedRequirement(
                            category="feature",
                            status="confirmed",
                            title=title,
                            description=f"User action for {m.group(1).strip()}: {act}.",
                            evidence_quote=seg,
                        )
                    )

    if not extracted_features:
        add_req(
            RawExtractedRequirement(
                category="feature",
                status="missing",
                title="Core Functional Features & User Flows",
                description="No concrete functional capabilities or user workflows are specified.",
                is_ai_suggestion=True,
            )
        )

    # Dynamic nuance checks on extracted features
    seen_questions: set[str] = set()

    def add_question(q: RawClarificationQuestion) -> None:
        norm = q.question.strip().lower()
        if norm not in seen_questions:
            seen_questions.add(norm)
            questions.append(q)

    for feat_title, feat_seg in extracted_features:
        fl = feat_title.lower()
        if re.search(r"\bpayments?|checkout|billing\b", fl) and not re.search(r"\b(stripe|razorpay|paypal|square|adyen|upi)\b", raw_request, re.I):
            add_req(
                RawExtractedRequirement(
                    category="feature",
                    status="unclear",
                    title="Payment Gateway & Billing Rules",
                    description=f"'{feat_title}' is requested without naming gateway provider, currencies, or refund/tax rules.",
                    evidence_quote=feat_seg,
                )
            )
            add_question(
                RawClarificationQuestion(
                    priority="high",
                    category="payments",
                    question=f"For '{feat_title}', which payment gateway (e.g., Stripe, Razorpay, PayPal) and billing model (one-time vs. subscription) are needed?",
                    rationale="Payment provider and currency rules are unspecified.",
                    related_quote=feat_seg,
                    suggested_answers=["Stripe (Cards + Apple/Google Pay)", "Razorpay (UPI + Cards)"],
                )
            )
        if re.search(r"\b(user\s*accounts?|auth|login|sign\s*up)\b", fl) and not re.search(r"\b(google|oauth|sso|magic\s*link|2fa|mfa|email)\b", raw_request, re.I):
            add_req(
                RawExtractedRequirement(
                    category="feature",
                    status="unclear",
                    title="Authentication Method & Access Policy",
                    description=f"'{feat_title}' does not specify login methods (email/password, OAuth, SSO) or MFA requirements.",
                    evidence_quote=feat_seg,
                )
            )
            add_question(
                RawClarificationQuestion(
                    priority="medium",
                    category="auth",
                    question=f"For '{feat_title}', which sign-in methods (email/password, OAuth, SSO) and user roles are required?",
                    rationale="Authentication flows and role permissions are unspecified.",
                    related_quote=feat_seg,
                    suggested_answers=["Email/password + Google OAuth", "Enterprise SSO (SAML/OIDC)"],
                )
            )
        if re.search(r"\b(integrat|sync|webhook|sap|erp|crm|api)\b", fl):
            add_req(
                RawExtractedRequirement(
                    category="feature",
                    status="unclear",
                    title=f"Integration Spec: {feat_title}",
                    description=f"'{feat_title}' needs API credentials, sync direction (one-way vs. two-way), and error-handling rules.",
                    evidence_quote=feat_seg,
                )
            )
            add_question(
                RawClarificationQuestion(
                    priority="high",
                    category="scope",
                    question=f"For '{feat_title}', is API documentation/sandbox access ready, and should sync be one-way or bidirectional?",
                    rationale="External integrations are a top source of timeline surprises.",
                    related_quote=feat_seg,
                )
            )

    # Dynamic User Roles check
    roles = list(dict.fromkeys(m.group(0).lower() for m in ROLE_RE.finditer(raw_request)))
    if len(roles) >= 2 and not re.search(r"\b(permissions?|rbac|access\s+control|can\s+only)\b", raw_request, re.I):
        role_list = ", ".join(r.capitalize() for r in roles[:4])
        add_req(
            RawExtractedRequirement(
                category="feature",
                status="unclear",
                title=f"Permissions Matrix ({role_list})",
                description=f"Multiple user roles ({role_list}) are mentioned, but exact read/write permissions per role are undefined.",
                evidence_quote=_find_positive_clause(segments, ROLE_RE) or roles[0],
            )
        )
        add_question(
            RawClarificationQuestion(
                priority="medium",
                category="auth",
                question=f"You mentioned multiple user roles ({role_list}) — what exact actions and data should each role be allowed to access?",
                rationale="Role boundaries determine auth and data isolation.",
            )
        )

    # 3. Timeline / Dates (Regex + dateparser natural-language search on non-injection segments)
    safe_segments = [
        s
        for s in segments
        if not re.search(r"\bignore\s+(?:all\s+)?previous\s+instructions\b", s, re.I)
    ]
    concrete_date_match = None
    concrete_clause: str | None = None
    concrete_iso: str | None = None

    for seg in safe_segments:
        m = CONCRETE_DATE_RE.search(seg)
        if m and not _is_negated(seg, m.start()):
            concrete_date_match = m
            concrete_clause = seg
            break

    if not concrete_date_match:
        # Use scrapinghub/dateparser on clean client clauses for natural-language dates
        for seg in safe_segments:
            found = search_dates(
                seg,
                languages=["en"],
                settings={"PREFER_DATES_FROM": "future", "STRICT_PARSING": False},
            )
            if not found:
                continue
            for matched_phrase, dt_obj in found:
                low = matched_phrase.strip().lower()
                # Reject bare filler words or vague urgency; require real calendar anchor
                if len(low) < 4 or low in {"now", "today", "soon", "fast", "week", "this week", "asap"}:
                    continue
                if not re.search(
                    r"\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun|next\s+\w+|tomorrow",
                    low,
                    re.I,
                ):
                    continue
                idx = seg.lower().find(low)
                if idx != -1 and not _is_negated(seg, idx):
                    concrete_clause = seg
                    concrete_iso = dt_obj.strftime("%Y-%m-%d")
                    concrete_date_match = re.search(re.escape(matched_phrase.strip()), seg, re.I)
                    break
            if concrete_date_match:
                break

    vague_date_match = VAGUE_DATE_RE.search(raw_request)
    if concrete_date_match and concrete_clause:
        matched_str = concrete_date_match.group(0)
        if not concrete_iso:
            parsed_found = search_dates(
                matched_str,
                languages=["en"],
                settings={"PREFER_DATES_FROM": "future"},
            )
            if parsed_found:
                concrete_iso = parsed_found[0][1].strftime("%Y-%m-%d")
        desc = (
            f"Explicit timeframe stated by client (normalized to {concrete_iso})."
            if concrete_iso
            else "Concrete timeframe or target date explicitly stated by the client."
        )
        add_req(
            RawExtractedRequirement(
                category="date",
                status="confirmed",
                title=f"Target Timeline ({matched_str})",
                description=desc,
                evidence_quote=concrete_clause,
            )
        )
    elif vague_date_match:
        phrase = raw_request[vague_date_match.start() : vague_date_match.end()]
        add_req(
            RawExtractedRequirement(
                category="date",
                status="unclear",
                title=f"Ambiguous Timeline ('{phrase}')",
                description=f"Client wrote '{phrase}' instead of a concrete launch date or milestone schedule.",
                evidence_quote=phrase,
            )
        )
        add_question(
            RawClarificationQuestion(
                priority="high",
                category="timeline",
                question="What exact target launch date or milestone schedule corresponds to your requested timeframe?",
                rationale=f"Timeline uses relative phrasing ('{phrase}').",
                related_quote=phrase,
                suggested_answers=["Target launch in 4 weeks", "MVP in 3 weeks, full release in 6 weeks"],
            )
        )
    else:
        add_req(
            RawExtractedRequirement(
                category="date",
                status="missing",
                title="Target Deadline & Milestones",
                description="No target launch date, delivery window, or milestone schedule is stated.",
                is_ai_suggestion=True,
            )
        )

    # 4. Technical & Compliance Constraints
    tech_matches = list(dict.fromkeys(m.group(0) for m in TECH_COMPLIANCE_RE.finditer(raw_request)))
    if tech_matches:
        first_clause = _find_positive_clause(segments, TECH_COMPLIANCE_RE) or tech_matches[0]
        add_req(
            RawExtractedRequirement(
                category="constraint",
                status="confirmed",
                title=f"Stack & Compliance ({', '.join(tech_matches[:4])})",
                description=f"Explicitly referenced platforms, stack, or compliance standards: {', '.join(tech_matches)}.",
                evidence_quote=first_clause,
            )
        )
    else:
        add_req(
            RawExtractedRequirement(
                category="constraint",
                status="missing",
                title="Technical, Hosting & Compliance Constraints",
                description="No preferred tech stack, hosting environment, or compliance standards specified.",
                is_ai_suggestion=True,
            )
        )

    # 5. Budget
    budget_match = BUDGET_RE.search(raw_request)
    if budget_match:
        clause = _find_positive_clause(segments, BUDGET_RE) or budget_match.group(0)
        add_req(
            RawExtractedRequirement(
                category="budget",
                status="confirmed",
                title=f"Budget ({budget_match.group(0).strip()})",
                description="Client stated a numeric budget figure or range.",
                evidence_quote=clause,
            )
        )
    else:
        add_req(
            RawExtractedRequirement(
                category="budget",
                status="missing",
                title="Budget Range & Billing Terms",
                description="No budget range, fixed vs. hourly model, or milestone split is stated.",
                is_ai_suggestion=True,
            )
        )

    # 6. Responsibilities & Content Ownership
    resp_match = RESPONSIBILITY_RE.search(raw_request)
    if resp_match:
        clause = _find_positive_clause(segments, RESPONSIBILITY_RE) or resp_match.group(0)
        add_req(
            RawExtractedRequirement(
                category="responsibility",
                status="confirmed",
                title="Stated Client / Team Responsibilities",
                description="Client explicitly noted asset, copy, or infrastructure ownership.",
                evidence_quote=clause,
            )
        )
    else:
        add_req(
            RawExtractedRequirement(
                category="responsibility",
                status="missing",
                title="Hosting, Domain & Maintenance Ownership",
                description="Unspecified who owns cloud/domain setup and post-launch maintenance.",
                is_ai_suggestion=True,
            )
        )

    content_match = CONTENT_MENTION_RE.search(raw_request)
    if content_match and resp_match:
        add_req(
            RawExtractedRequirement(
                category="content",
                status="confirmed",
                title="Client-Supplied Content & Assets",
                description="Client confirmed they will supply written copy/brand assets.",
                evidence_quote=_find_positive_clause(segments, CONTENT_MENTION_RE) or content_match.group(0),
            )
        )
    elif content_match:
        phrase = raw_request[content_match.start() : content_match.end()]
        add_req(
            RawExtractedRequirement(
                category="content",
                status="unclear",
                title="Content & Brand Asset Ownership",
                description=f"'{phrase}' is mentioned, but ownership for creating final copy/assets is unclear.",
                evidence_quote=phrase,
            )
        )
    else:
        add_req(
            RawExtractedRequirement(
                category="content",
                status="missing",
                title="Copywriting, Media & Brand Assets",
                description="Unclear who provides final copy, product data, photography, and brand guidelines.",
                is_ai_suggestion=True,
            )
        )

    # 7. Definition of Done
    dod_match = DOD_RE.search(raw_request)
    if dod_match:
        clause = _find_positive_clause(segments, DOD_RE) or dod_match.group(0)
        add_req(
            RawExtractedRequirement(
                category="definition_of_done",
                status="confirmed",
                title="Acceptance / Revision Criteria",
                description="Client stated launch QA, revision, or SLA expectations.",
                evidence_quote=clause,
            )
        )
    else:
        add_req(
            RawExtractedRequirement(
                category="definition_of_done",
                status="missing",
                title="Definition of Done & Revision Policy",
                description="Acceptance testing, sign-off criteria, and revision rounds are undefined.",
                is_ai_suggestion=True,
            )
        )

    # 8. Vague wording & conflicts
    vague_flags = detect_vague_terms(raw_request)
    conflicts = detect_conflicts(raw_request)
    project_type = _infer_project_type(segments, deliverable_titles)

    for v in vague_flags:
        if "timeline" in v.reason.lower():
            if not any(q.category == "timeline" for q in questions):
                add_question(
                    RawClarificationQuestion(
                        priority="high",
                        category="timeline",
                        question=v.suggested_question,
                        rationale=f"Vague term '{v.quote}': {v.reason}",
                        related_quote=v.quote,
                        suggested_answers=["Target launch in 4 weeks", "Phased MVP in 3 weeks"],
                    )
                )
        else:
            add_question(
                RawClarificationQuestion(
                    priority="medium",
                    category="design" if "aesthetic" in v.term.lower() or v.quote.lower() == "modern" else "scope",
                    question=v.suggested_question,
                    rationale=f"Vague term '{v.quote}': {v.reason}",
                    related_quote=v.quote,
                )
            )

    missing_titles = {r.title for r in requirements if r.status == "missing"}
    if "Exact Page Count & Screen Breakdown" in missing_titles:
        add_question(
            RawClarificationQuestion(
                priority="high",
                category="deliverables",
                question=f"For this {project_type}, how many core pages or screens are required for initial launch?",
                rationale="Page/screen count is missing.",
                suggested_answers=["5 core pages/views for Phase 1 MVP", "Landing page + Dashboard + Admin (3 views)"],
            )
        )
    if "Target Deadline & Milestones" in missing_titles:
        add_question(
            RawClarificationQuestion(
                priority="high",
                category="timeline",
                question=f"What is your target launch date or milestone schedule for {project_type}?",
                rationale="No target deadline is stated.",
                suggested_answers=["Beta in 3 weeks, launch in 6 weeks", "Flexible within 4–6 weeks"],
            )
        )
    if "Copywriting, Media & Brand Assets" in missing_titles:
        add_question(
            RawClarificationQuestion(
                priority="high",
                category="content",
                question="Will you provide all copy, images, and brand assets, or should content creation be scoped separately?",
                rationale="Content ownership is missing.",
                suggested_answers=["Client provides all copy, logo, and assets", "Builder uses placeholder content for Phase 1"],
            )
        )
    if "Budget Range & Billing Terms" in missing_titles:
        add_question(
            RawClarificationQuestion(
                priority="medium",
                category="budget",
                question="What target budget range or engagement model (fixed-scope vs. milestone-based) are you planning for?",
                rationale="Budget range is missing.",
                suggested_answers=["Fixed-scope MVP ($3,000–$5,000)", "Milestone-based time & materials"],
            )
        )
    if "Hosting, Domain & Maintenance Ownership" in missing_titles:
        add_question(
            RawClarificationQuestion(
                priority="low",
                category="responsibility",
                question="Who will manage domain/cloud hosting accounts and post-launch maintenance?",
                rationale="Operational ownership is unspecified.",
                suggested_answers=["Client owns cloud/domain; builder deploys", "Builder manages hosting on retainer"],
            )
        )
    if "Definition of Done & Revision Policy" in missing_titles:
        add_question(
            RawClarificationQuestion(
                priority="low",
                category="definition_of_done",
                question="What criteria define final sign-off (e.g., staging QA, mobile responsiveness, included revision rounds)?",
                rationale="Definition of done is missing.",
                suggested_answers=["Staging sign-off + responsive QA + 2 revision rounds"],
            )
        )

    priority_rank = {"high": 0, "medium": 1, "low": 2}
    questions.sort(key=lambda q: priority_rank.get(q.priority, 3))

    confirmed_items = [r for r in requirements if r.status == "confirmed" and r.category != "exclusion"]
    unclear_count = sum(1 for r in requirements if r.status == "unclear")
    missing_count = sum(1 for r in requirements if r.status == "missing")

    if confirmed_items:
        confirmed_names = ", ".join(r.title for r in confirmed_items[:5])
        summary = (
            f"Detected {project_type}. Confirmed scope includes: {confirmed_names}. "
            f"{unclear_count} item(s) need clarification and {missing_count} item(s) remain To be confirmed."
        )
    else:
        summary = (
            f"Detected {project_type} without concrete specifications yet. "
            f"{unclear_count} item(s) are unclear and {missing_count} decision(s) remain To be confirmed."
        )

    return RawExtractionPayload(
        project_type=project_type,
        summary=summary,
        requirements=requirements,
        questions=questions[:10],
        conflicts=conflicts,
    )
