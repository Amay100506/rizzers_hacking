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

from rapidfuzz import fuzz

from app.schemas import RawExtractedRequirement


VAGUE_DATE_ONLY_RE = re.compile(r"\b(quickly|asap|soon|fast|urgent|urgently|right away|shortly)\b", re.I)
CONCRETE_DATE_TOKEN_RE = re.compile(r"\b(\d+|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|saturday|sunday|q[1-4]|tomorrow)\b", re.I)
VAGUE_BUDGET_ONLY_RE = re.compile(r"\b(cheap|affordable|low\s*budget|small\s*budget|minimal\s*cost|reasonable|budget[- ]friendly)\b", re.I)
NUMERIC_BUDGET_RE = re.compile(r"[\$€£₹]\s*\d|\b\d[\d,]*(?:\s*[kKmM])?\s*(?:usd|eur|inr|gbp|dollars?)?\b", re.I)


@dataclass
class VerifiedSpan:
    quote: str
    start_char: int
    end_char: int


def _expand_to_word_boundaries(text: str, start: int, end: int) -> tuple[int, int]:
    """Expand slice indices slightly so quotes never begin or end mid-word."""
    n = len(text)
    while start > 0 and text[start].isalnum() and text[start - 1].isalnum():
        start -= 1
    while end < n and text[end - 1].isalnum() and text[end].isalnum():
        end += 1
    return start, end


def find_verbatim_span(raw_request: str, candidate_quote: str | None) -> VerifiedSpan | None:
    """Locate candidate_quote inside raw_request and return exact character offsets.

    Supports:
    1. Exact substring match
    2. Case-insensitive exact match
    3. Flexible whitespace regex match
    4. RapidFuzz partial alignment (>= 88% similarity) mapped strictly back to raw_request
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

    # 4. RapidFuzz partial alignment for minor punctuation/plural/hyphenation drift
    if len(cleaned) >= 12 and len(raw_request) >= len(cleaned):
        alignment = fuzz.partial_ratio_alignment(
            lower_clean,
            lower_raw,
            score_cutoff=88.0,
        )
        if alignment is not None:
            start, end = _expand_to_word_boundaries(
                raw_request, alignment.dest_start, alignment.dest_end
            )
            matched = raw_request[start:end].strip(" ,.;:-")
            if len(matched) >= max(8, int(len(cleaned) * 0.7)):
                adj_start = raw_request.find(matched, start)
                if adj_start != -1:
                    return VerifiedSpan(
                        quote=matched,
                        start_char=adj_start,
                        end_char=adj_start + len(matched),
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
            elif req.category == "date" and span and VAGUE_DATE_ONLY_RE.search(span.quote) and not CONCRETE_DATE_TOKEN_RE.search(span.quote):
                status = "unclear"
                downgraded_reason = (
                    "Evidence Lock: Timeline quote uses subjective urgency wording instead of a concrete date."
                )
                stats.downgraded += 1
            elif req.category == "budget" and span and VAGUE_BUDGET_ONLY_RE.search(span.quote) and not NUMERIC_BUDGET_RE.search(span.quote):
                status = "unclear"
                downgraded_reason = (
                    "Evidence Lock: Budget quote lacks a numeric amount or range."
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
