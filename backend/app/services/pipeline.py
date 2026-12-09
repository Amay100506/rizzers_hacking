"""6-Stage ScopeForge AI Orchestration Pipeline.

Stages:
1. Understand & Injection Guard
2. Classify (Hybrid LLM + Deterministic Domain NLP)
3. Find Gaps (Vague Wording + Conflicts)
4. Prioritise Clarification Questions
5. Validate (Deterministic Evidence Lock + Readiness Scoring)
6. Compile (Confirmed-only Brief + Deliverables Checklist)
"""

import time
from dataclasses import dataclass

from app.config import Settings
from app.schemas import (
    BriefSectionData,
    ChecklistItem,
    ConflictFlag,
    PipelineTrace,
    ProviderMode,
    RawClarificationQuestion,
    RawExtractionPayload,
    VagueTermFlag,
)
from app.services.brief_compiler import compile_brief_and_checklist
from app.services.deterministic_nlp import run_deterministic_extraction
from app.services.estimator import compute_advisory_estimate
from app.services.evidence_lock import EvidenceLockedItem, apply_evidence_lock, find_verbatim_span
from app.services.llm_provider import extract_via_ollama, extract_via_openai_compat
from app.services.readiness import compute_readiness_score
from app.services.security import scan_for_prompt_injection
from app.services.vague_detector import detect_conflicts, detect_vague_terms


@dataclass
class PipelineResult:
    engine_used: str
    summary: str
    locked_items: list[EvidenceLockedItem]
    questions: list[RawClarificationQuestion]
    vague_terms: list[VagueTermFlag]
    conflicts: list[ConflictFlag]
    brief_data: BriefSectionData
    checklist: list[ChecklistItem]
    trace: PipelineTrace


def _merge_llm_with_deterministic(
    raw_request: str,
    llm_payload: RawExtractionPayload,
    det_payload: RawExtractionPayload,
) -> RawExtractionPayload:
    """Augment LLM extraction with verified exclusions, deliverables, dates, and missing checks."""
    det_exclusions = [r for r in det_payload.requirements if r.category == "exclusion"]
    excluded_subjects = {
        r.title.replace("Excluded:", "").strip().lower()
        for r in det_exclusions
        if r.title
    }

    # Drop LLM deliverables/features that accidentally list explicitly negated items
    merged_reqs = []
    for r in llm_payload.requirements:
        if r.category in ("deliverable", "feature") and excluded_subjects:
            rt = r.title.lower()
            if any(
                subj and len(subj) >= 3 and (subj in rt or (len(rt) >= 4 and rt in subj))
                for subj in excluded_subjects
            ):
                continue
        merged_reqs.append(r)

    existing_titles = {r.title.lower() for r in merged_reqs}
    existing_exclusion_quotes = {
        (r.evidence_quote or "").strip().lower()
        for r in merged_reqs
        if r.category == "exclusion"
    }
    llm_titles_blob = " ".join(r.title.lower() for r in merged_reqs)

    for dr in det_payload.requirements:
        if dr.category == "exclusion":
            q_norm = (dr.evidence_quote or "").strip().lower()
            if (
                dr.title.lower() not in existing_titles
                and not (q_norm and any(q_norm in eq or eq in q_norm for eq in existing_exclusion_quotes if eq))
            ):
                merged_reqs.append(dr)
                existing_titles.add(dr.title.lower())
        elif dr.status == "missing" and not any(
            r.category == dr.category for r in merged_reqs
        ):
            merged_reqs.append(dr)
        elif dr.category == "date" and not any(r.category == "date" for r in merged_reqs):
            merged_reqs.append(dr)
        elif dr.category == "deliverable" and dr.status == "confirmed":
            if not any(kw in llm_titles_blob for kw in dr.title.lower().split() if len(kw) >= 5):
                merged_reqs.append(dr)
                llm_titles_blob += " " + dr.title.lower()
        elif dr.category == "feature" and dr.status == "confirmed":
            key_words = [
                w
                for w in dr.title.lower().split()
                if len(w) >= 5 and w not in {"processing", "management", "capture", "control", "alerts"}
            ]
            if key_words and not any(kw in llm_titles_blob for kw in key_words):
                merged_reqs.append(dr)
                llm_titles_blob += " " + dr.title.lower()

    # Keep only LLM conflicts backed by at least one verbatim quote in raw_request
    verified_llm_conflicts: list[ConflictFlag] = []
    for c in llm_payload.conflicts:
        valid_quotes = [q for q in c.quotes if find_verbatim_span(raw_request, q) is not None]
        if valid_quotes:
            verified_llm_conflicts.append(
                ConflictFlag(title=c.title, description=c.description, quotes=valid_quotes)
            )

    merged_questions = list(llm_payload.questions)
    seen_q = {q.question.strip().lower() for q in merged_questions}
    for dq in det_payload.questions:
        if dq.question.strip().lower() not in seen_q and len(merged_questions) < 10:
            if not any(q.category == dq.category for q in merged_questions):
                merged_questions.append(dq)
                seen_q.add(dq.question.strip().lower())

    return RawExtractionPayload(
        project_type=det_payload.project_type if det_payload.project_type != "Custom Software Project" else (llm_payload.project_type or det_payload.project_type),
        summary=llm_payload.summary or det_payload.summary,
        requirements=merged_reqs,
        questions=merged_questions,
        conflicts=verified_llm_conflicts or det_payload.conflicts,
    )


async def _run_extraction_with_provider(
    raw_request: str,
    settings: Settings,
    provider_override: ProviderMode | None = None,
    ollama_model_override: str | None = None,
    openai_compat_base_url_override: str | None = None,
    openai_compat_api_key_override: str | None = None,
    openai_compat_model_override: str | None = None,
) -> tuple[RawExtractionPayload, str, str | None]:
    mode = provider_override or settings.ai_provider
    fallback_note: str | None = None
    det_payload = run_deterministic_extraction(raw_request)

    if mode == "ollama":
        try:
            payload, name = await extract_via_ollama(raw_request, settings, ollama_model_override)
            return _merge_llm_with_deterministic(raw_request, payload, det_payload), name, None
        except Exception as exc:
            fallback_note = f"Ollama unavailable ({type(exc).__name__}); used deterministic NLP engine."
            return det_payload, "deterministic-nlp-v2", fallback_note

    if mode == "openai_compat":
        try:
            payload, name = await extract_via_openai_compat(
                raw_request,
                settings,
                base_url_override=openai_compat_base_url_override,
                api_key_override=openai_compat_api_key_override,
                model_override=openai_compat_model_override,
            )
            return _merge_llm_with_deterministic(raw_request, payload, det_payload), name, None
        except Exception as exc:
            fallback_note = f"OpenAI-compatible endpoint unavailable ({type(exc).__name__}); used deterministic NLP engine."
            return det_payload, "deterministic-nlp-v2", fallback_note

    if mode == "auto":
        try:
            payload, name = await extract_via_ollama(raw_request, settings, ollama_model_override)
            return _merge_llm_with_deterministic(raw_request, payload, det_payload), name, None
        except Exception:
            pass
        if openai_compat_base_url_override or settings.openai_compat_base_url:
            try:
                payload, name = await extract_via_openai_compat(
                    raw_request,
                    settings,
                    base_url_override=openai_compat_base_url_override,
                    api_key_override=openai_compat_api_key_override,
                    model_override=openai_compat_model_override,
                )
                return _merge_llm_with_deterministic(raw_request, payload, det_payload), name, None
            except Exception:
                pass
        return det_payload, "deterministic-nlp-v2", None

    return det_payload, "deterministic-nlp-v2", None


async def run_scopeforge_pipeline(
    raw_request: str,
    settings: Settings,
    project_title: str | None = None,
    client_name: str | None = None,
    provider_override: ProviderMode | None = None,
    ollama_model_override: str | None = None,
    openai_compat_base_url_override: str | None = None,
    openai_compat_api_key_override: str | None = None,
    openai_compat_model_override: str | None = None,
) -> PipelineResult:
    """Execute the full 6-stage ScopeForge pipeline and return verified results."""
    t_start = time.perf_counter()
    stages: list[dict] = []

    # Stage 1: Understand & Untrusted Input Security Scan
    s1_start = time.perf_counter()
    injection_warnings = scan_for_prompt_injection(raw_request)
    stages.append(
        {
            "stage": "1. Understand & Guard",
            "status": "warning" if injection_warnings else "ok",
            "detail": f"Scanned {len(raw_request)} chars; {len(injection_warnings)} injection warning(s).",
            "duration_ms": int((time.perf_counter() - s1_start) * 1000),
        }
    )

    # Stage 2: Extract & Classify
    s2_start = time.perf_counter()
    extraction, engine_used, fallback_note = await _run_extraction_with_provider(
        raw_request=raw_request,
        settings=settings,
        provider_override=provider_override,
        ollama_model_override=ollama_model_override,
        openai_compat_base_url_override=openai_compat_base_url_override,
        openai_compat_api_key_override=openai_compat_api_key_override,
        openai_compat_model_override=openai_compat_model_override,
    )
    stages.append(
        {
            "stage": "2. Extract & Classify",
            "status": "ok",
            "detail": f"Engine={engine_used}; archetype={extraction.project_type}; extracted {len(extraction.requirements)} items."
            + (f" ({fallback_note})" if fallback_note else ""),
            "duration_ms": int((time.perf_counter() - s2_start) * 1000),
        }
    )

    # Stage 3: Find Gaps (Deterministic Vague Wording + Conflicts merged with LLM)
    s3_start = time.perf_counter()
    vague_terms = detect_vague_terms(raw_request)
    deterministic_conflicts = detect_conflicts(raw_request)
    merged_conflicts = list(extraction.conflicts)
    existing_conflict_titles = {c.title.lower() for c in merged_conflicts}
    for dc in deterministic_conflicts:
        if dc.title.lower() not in existing_conflict_titles:
            merged_conflicts.append(dc)

    stages.append(
        {
            "stage": "3. Find Gaps & Conflicts",
            "status": "ok",
            "detail": f"Flagged {len(vague_terms)} vague term(s) and {len(merged_conflicts)} conflict(s).",
            "duration_ms": int((time.perf_counter() - s3_start) * 1000),
        }
    )

    # Stage 4: Prioritise Questions
    s4_start = time.perf_counter()
    questions = list(extraction.questions)
    seen_q = {q.question.strip().lower() for q in questions}
    has_timeline_q = any(q.category == "timeline" for q in questions)
    for v in vague_terms:
        is_timeline_vague = "timeline" in v.reason.lower()
        if is_timeline_vague and has_timeline_q:
            continue
        if v.suggested_question.strip().lower() not in seen_q:
            seen_q.add(v.suggested_question.strip().lower())
            if is_timeline_vague:
                has_timeline_q = True
            questions.append(
                RawClarificationQuestion(
                    priority="high" if is_timeline_vague else "medium",
                    category="timeline" if is_timeline_vague else "scope",
                    question=v.suggested_question,
                    rationale=f"Flagged vague wording: '{v.quote}' — {v.reason}",
                    related_quote=v.quote,
                )
            )
    priority_rank = {"high": 0, "medium": 1, "low": 2}
    questions.sort(key=lambda q: priority_rank.get(q.priority, 3))
    questions = questions[:12]

    stages.append(
        {
            "stage": "4. Prioritise Questions",
            "status": "ok",
            "detail": f"Generated {len(questions)} prioritised client question(s).",
            "duration_ms": int((time.perf_counter() - s4_start) * 1000),
        }
    )

    # Stage 5: Validate with Deterministic Evidence Lock & Compute Scope Readiness
    s5_start = time.perf_counter()
    locked_items, lock_stats = apply_evidence_lock(raw_request, extraction.requirements)
    readiness = compute_readiness_score(
        locked_items=locked_items,
        vague_terms=vague_terms,
        conflicts=merged_conflicts,
        downgraded_count=lock_stats.downgraded,
    )
    advisory_estimate = compute_advisory_estimate(locked_items)
    stages.append(
        {
            "stage": "5. Evidence Lock & Readiness",
            "status": "ok",
            "detail": (
                f"Checked {lock_stats.checked}; verified={lock_stats.verified}; "
                f"downgraded={lock_stats.downgraded}; Readiness={readiness.score}% ({readiness.label})."
            ),
            "duration_ms": int((time.perf_counter() - s5_start) * 1000),
        }
    )

    # Stage 6: Compile Confirmed-Only Brief & Deliverables Checklist
    s6_start = time.perf_counter()
    inferred_title = project_title
    if not inferred_title:
        first_confirmed = next((i.title for i in locked_items if i.status == "confirmed" and i.category == "deliverable"), None)
        inferred_title = f"{first_confirmed} Brief" if first_confirmed else f"{extraction.project_type} Brief"

    confirmed_count = sum(1 for i in locked_items if i.status == "confirmed")
    unclear_count = sum(1 for i in locked_items if i.status == "unclear")
    missing_count = sum(1 for i in locked_items if i.status == "missing")
    safe_summary = extraction.summary.strip() or (
        f"Detected {extraction.project_type}. Confirmed {confirmed_count} item(s) with verbatim evidence; "
        f"{unclear_count} unclear and {missing_count} missing item(s) require confirmation."
    )

    brief_data, checklist = compile_brief_and_checklist(
        project_title=inferred_title,
        client_name=client_name,
        summary=safe_summary,
        locked_items=locked_items,
    )
    stages.append(
        {
            "stage": "6. Compile Brief & Checklist",
            "status": "ok",
            "detail": f"Compiled brief with {len(checklist)} checklist items.",
            "duration_ms": int((time.perf_counter() - s6_start) * 1000),
        }
    )

    total_ms = int((time.perf_counter() - t_start) * 1000)
    trace = PipelineTrace(
        project_type=extraction.project_type,
        readiness=readiness,
        advisory_estimate=advisory_estimate,
        stages=stages,
        evidence_lock_checked=lock_stats.checked,
        evidence_lock_verified=lock_stats.verified,
        evidence_lock_downgraded=lock_stats.downgraded,
        injection_warnings=injection_warnings,
        total_duration_ms=total_ms,
    )

    return PipelineResult(
        engine_used=engine_used,
        summary=safe_summary,
        locked_items=locked_items,
        questions=questions,
        vague_terms=vague_terms,
        conflicts=merged_conflicts,
        brief_data=brief_data,
        checklist=checklist,
        trace=trace,
    )
