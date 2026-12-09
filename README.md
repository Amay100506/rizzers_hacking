# ScopeForge AI — Requirements Intelligence Platform

> **Turn unclear project requests into clear, agreed, evidence-locked plans.**  
> Built by **Team RIZZERS** (Amay Kumar, Suman Saurav, Vishnu Suthar, Nikhil Rana).

ScopeForge AI solves the real-world handoff gap for freelancers, agencies, and product teams: turning messy client emails or chat messages into an **editable, evidence-backed project brief** without ever treating assumptions as confirmed facts.

---

## Key Capabilities & Differentiators

1. **Evidence Lock (Zero-Hallucination Trust Mechanism)**
   - Every `Confirmed` requirement **must** link to an exact, deterministically verified substring (`start_char`–`end_char`) from the original client request.
   - Any AI claim lacking verbatim evidence—or tagged as an AI suggestion—is automatically downgraded to `Unclear` with an explicit audit reason.
   - Missing details remain explicitly marked **`To be confirmed`**.

2. **6-Stage Controlled AI + Deterministic Pipeline**
   1. **Understand & Guard**: Scans pasted text for prompt-injection attempts and isolates client text as untrusted data.
   2. **Extract & Classify**: Separates `Confirmed`, `Unclear`, and `Missing` items across deliverables, features, constraints, dates, budget, responsibilities, content, and definition of done.
   3. **Find Gaps & Conflicts**: Flags subjective/vague wording (`modern`, `simple`, `quickly`, `ASAP`, `etc.`) with character spans and detects timeline/scope contradictions.
   4. **Prioritise Questions**: Generates High / Medium / Low priority client clarification questions tied directly to real gaps.
   5. **Evidence Lock Validation**: Verifies every quote deterministically against `raw_request`.
   6. **Compile Brief & Checklist**: Produces an editable brief and deliverables checklist using confirmed facts only.

3. **Interactive Split-Pane Workspace**
   - **Left Pane**: Original client request preserved verbatim with interactive **Source Evidence View** (wavy amber underlines for vague terms; click any requirement quote to pulse-highlight the exact source span).
   - **Right Pane**:
     - **Requirements Review**: Edit, reclassify, add, or delete items; inspect 6-stage pipeline trace.
     - **Editable Brief & Checklist**: Edit all brief fields inline, check off deliverables, copy as Markdown/Plain Text, or export `.md` / `.json`.
     - **Client Questions**: Copy formatted Email or Slack/Chat questions; record client answers to automatically resolve `"To be confirmed"` fields in the brief.
     - **Project DNA & Scope Guard**: Approve immutable brief snapshots (`v1`, `v2`, ...), inspect the audit trail, and compare follow-up requests to catch **Scope Creep Risks** and impacted brief sections.

---

## Open-Source Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons |
| **Backend** | Python, FastAPI, Pydantic v2, SQLAlchemy 2.0 |
| **Database** | PostgreSQL 16 (Docker/Production) & SQLite (zero-config local dev) |
| **AI Inference** | Open-weight LLMs via **Ollama** (`qwen2.5:7b` / `qwen3`) or **OpenAI-compatible vLLM/Groq/OpenRouter**, plus a built-in **Deterministic NLP Engine** fallback |
| **Deployment** | Docker, Docker Compose, standalone Next.js build |

---

## Quick Start (Local Development)

### 1. Backend (FastAPI)
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
API docs available at `http://localhost:8000/docs`.

### 2. Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

### 3. Optional: Enable Local Open-Weight LLM via Ollama
```bash
ollama pull qwen2.5:7b
ollama serve
```
ScopeForge AI (`AI_PROVIDER=auto`) automatically detects Ollama when running and falls back seamlessly to the Deterministic NLP Engine when no GPU/LLM is active.

---

## Production Deployment (Docker Compose + PostgreSQL)

```bash
cp .env.example .env
docker compose up --build -d
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000`
- PostgreSQL: `localhost:5432`

To include a containerized Ollama service:
```bash
docker compose --profile local-ai up --build -d
```

---

## Running Automated Tests

```bash
cd backend
pytest -v
```
Covers Evidence Lock downgrading, verbatim span matching, prompt-injection detection, 6-stage pipeline behavior across normal/detailed/conflicting inputs, immutable approved snapshots, and Scope Guard version diffing.
