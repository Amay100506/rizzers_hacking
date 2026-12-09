# ScopeForge AI — System Architecture & Trust Model

## 1. High-Level Architecture

```
+-------------------------------------------------------------------+
|                     Next.js 15 / React 19 UI                      |
|  Split-Pane Workspace:                                            |
|  - Left:  Original Client Request + Annotated Evidence Highlight  |
|  - Right: Review & Gaps | Editable Brief | Questions | Project DNA|
+---------------------------------+---------------------------------+
                                  | REST / JSON (OpenAPI)
                                  v
+-------------------------------------------------------------------+
|                      FastAPI Application API                      |
|  Routers: /api/analyze, /api/projects, /api/versions, /api/health |
+----------------+----------------------------------+---------------+
                 |                                  |
                 v                                  v
+---------------------------------+   +-----------------------------+
|     6-Stage Analysis Pipeline   |   |    SQLAlchemy 2.0 + DB      |
|  1. Understand & Injection Guard|   |  - PostgreSQL 16 (Prod)     |
|  2. Extract & Classify          |   |  - SQLite (Zero-config Dev) |
|  3. Find Vague Terms & Conflicts|   |  Tables: projects,          |
|  4. Prioritise Client Questions |   |  brief_versions,            |
|  5. Deterministic Evidence Lock |   |  requirement_items,         |
|  6. Compile Confirmed-Only Brief|   |  clarification_questions,   |
+----------------+----------------+   |  audit_events               |
                 |                    +-----------------------------+
                 v
+-------------------------------------------------------------------+
|           Open-Source Inference Layer (Configurable)              |
|  - Local Ollama (Qwen3 / Qwen2.5 / Llama 3.1)                     |
|  - OpenAI-Compatible Open-Source API (vLLM / Groq / OpenRouter)   |
|  - Deterministic NLP Fallback Engine (zero-dependency baseline)   |
+-------------------------------------------------------------------+
```

## 2. Evidence Lock — Trust Invariant

ScopeForge AI guarantees that an LLM or heuristic extractor can **never** present an assumption as a confirmed client requirement:

1. **Verbatim Span Check**: `evidence_lock.py` locates every `evidence_quote` in the exact `raw_request` string and computes `[evidence_start, evidence_end]` character offsets.
2. **Automatic Downgrade**: If an item is labeled `confirmed` without a verified verbatim span, or has `is_ai_suggestion = true`, Evidence Lock deterministically downgrades it to `unclear` and records `downgraded_reason`.
3. **Confirmed-Only Brief Compiler**: `brief_compiler.py` populates Brief fields and Deliverables Checklist items strictly from `confirmed` items or human-recorded client answers. Any unresolved dimension displays **`To be confirmed`**.

## 3. Responsible Use & Security Controls

- **Prompt Injection Defense (`security.py`)**: Pasted client requests are scanned for instruction-override patterns and wrapped inside explicit untrusted-data boundaries (`<<<CLIENT_REQUEST_START>>> ... <<<CLIENT_REQUEST_END>>>`).
- **Immutable Approved Baselines**: Once a human approves a brief version (`POST /api/versions/{id}/approve`), edits return `409 Conflict`. Follow-up client requests create a new draft version (`v2`, `v3`), enabling **Scope Guard** diffing against the approved baseline.
- **Full Audit Trail**: Every analysis, manual edit, question resolution, and approval writes an `AuditEvent` with `actor` (`system` vs `human`).
