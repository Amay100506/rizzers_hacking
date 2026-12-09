"""Deterministic Evidence Lock Engine.

Enforces ScopeForge AI's core trust invariant:
1. Every 'confirmed' requirement MUST cite an exact, verifiable substring from raw_request.
2. AI suggestions (is_ai_suggestion=True) can NEVER remain 'confirmed'.
3. Missing items cannot claim verified evidence.
4. Any quote that cannot be traced back to raw_request is rejected; confirmed items without
   valid evidence are deterministically downgraded to 'unclear'.
"""

import re
from dataclasses import dataclass

from app.schemas import RawExtractedRequirement


@dataclass
class VerifiedSpan:
    quote: str
    start_char: int
    end_char: int


def find_verbatim_span(raw_request: str, candidate_quote: str | None) -> VerifiedSpan | None:
    """Locate candidate_quote inside raw_request and return exact character offsets.

    Supports exact match, trimmed quote match, case-insensitive match, and
    whitespace-normalized match that maps back to original raw_request indices.
    """
    if not candidate_quote or not raw_request:
        return None

    cleaned = candidate_quote.strip().strip('"').strip("'").strip("“”‘’").strip()
    if len(cleaned) < 2:
        return None

    # 1. Exact substring match
    idx = raw_request.find(cleaned)
    if idx != -1:
        return VerifiedSpan(
            quote=raw_request[idx : idx + len(cleaned)],
            start_char=idx,
            end_char=idx + len(cleaned),
        )

    # 2. Case-insensitive exact match
    lower_raw = raw_request.lower()
    lower_clean = cleaned.lower()
    idx = lower_raw.find(lower_clean)
    if idx != -1:
        return VerifiedSpan(
            quote=raw_request[idx : idx + len(cleaned)],
            start_char=idx,
            end_char=idx + len(cleaned),
        )

    # 3. Flexible whitespace regex match (handles newlines/multiple spaces in pasted text)
    tokens = re.split(r"\s+", cleaned)
    tokens = [t for t in tokens if t]
    if len(tokens) >= 2:
        pattern_str = r"\s+".join(re.escape(t) for t in tokens)
        match = re.search(pattern_str, raw_request, flags=re.IGNORECASE)
        if match:
            return VerifiedSpan(
                quote=raw_request[match.start() : match.end()],
                start_char=match.start(),
                end_char=match.end(),
            )

    return None


@dataclass
class EvidenceLockedItem:
    category: str
    status: str
    title: str
    description: str
    evidence_quote: str | None
    evidence_start: int | None
    evidence_end: int | None
    evidence_verified: bool
    downgraded_reason: str | None
    is_ai_suggestion: bool


@dataclass
class EvidenceLockStats:
    checked: int = 0
    verified: int = 0
    downgraded: int = 0


def apply_evidence_lock(
    raw_request: str,
    requirements: list[RawExtractedRequirement],
) -> tuple[list[EvidenceLockedItem], EvidenceLockStats]:
    """Deterministically verify every requirement against raw_request."""
    results: list[EvidenceLockedItem] = []
    stats = EvidenceLockStats()

    for req in requirements:
        stats.checked += 1
        span = find_verbatim_span(raw_request, req.evidence_quote)

        status = req.status
        downgraded_reason: str | None = None
        verified = span is not None

        if status == "confirmed":
            if req.is_ai_suggestion:
                status = "unclear"
                downgraded_reason = (
                    "Evidence Lock: AI suggestions cannot be marked Confirmed without explicit client decision."
                )
                stats.downgraded += 1
            elif not verified:
                status = "unclear"
                downgraded_reason = (
                    "Evidence Lock: Claimed phrase could not be verified verbatim in the original request."
                )
                stats.downgraded += 1
            else:
                stats.verified += 1
        elif status == "unclear":
            if verified:
                stats.verified += 1
        elif status == "missing":
            # Missing items should not pretend to have confirmed evidence
            span = None
            verified = False

        results.append(
            EvidenceLockedItem(
                category=req.category,
                status=status,
                title=req.title.strip(),
                description=req.description.strip(),
                evidence_quote=span.quote if span else None,
                evidence_start=span.start_char if span else None,
                evidence_end=span.end_char if span else None,
                evidence_verified=verified,
                downgraded_reason=downgraded_reason,
                is_ai_suggestion=req.is_ai_suggestion or (status == "missing"),
            )
        )

    return results, stats
