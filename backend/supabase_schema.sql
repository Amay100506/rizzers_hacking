-- ScopeForge AI — PostgreSQL / Supabase Schema
-- Note: FastAPI automatically creates these tables on startup via SQLAlchemy.
-- You can also run this script directly in the Supabase SQL Editor if preferred.

CREATE TABLE IF NOT EXISTS projects (
    id VARCHAR(36) PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    client_name VARCHAR(160),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS brief_versions (
    id VARCHAR(36) PRIMARY KEY,
    project_id VARCHAR(36) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(32) NOT NULL DEFAULT 'draft',
    raw_request TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    engine_used VARCHAR(120) NOT NULL DEFAULT 'deterministic',
    pipeline_trace_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    vague_terms_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    conflicts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    brief_data_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    checklist_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    approved_by VARCHAR(120),
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_brief_versions_project_id ON brief_versions(project_id);

CREATE TABLE IF NOT EXISTS requirement_items (
    id VARCHAR(36) PRIMARY KEY,
    version_id VARCHAR(36) NOT NULL REFERENCES brief_versions(id) ON DELETE CASCADE,
    category VARCHAR(40) NOT NULL,
    status VARCHAR(24) NOT NULL,
    title VARCHAR(240) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    evidence_quote TEXT,
    evidence_start INTEGER,
    evidence_end INTEGER,
    evidence_verified BOOLEAN NOT NULL DEFAULT FALSE,
    downgraded_reason TEXT,
    is_ai_suggestion BOOLEAN NOT NULL DEFAULT FALSE,
    user_edited BOOLEAN NOT NULL DEFAULT FALSE,
    resolved_answer TEXT,
    order_index INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS ix_requirement_items_version_id ON requirement_items(version_id);

CREATE TABLE IF NOT EXISTS clarification_questions (
    id VARCHAR(36) PRIMARY KEY,
    version_id VARCHAR(36) NOT NULL REFERENCES brief_versions(id) ON DELETE CASCADE,
    priority VARCHAR(20) NOT NULL DEFAULT 'medium',
    category VARCHAR(40) NOT NULL DEFAULT 'general',
    question TEXT NOT NULL,
    rationale TEXT NOT NULL DEFAULT '',
    related_quote TEXT,
    related_requirement_id VARCHAR(36),
    suggested_answers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    client_answer TEXT,
    is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
    order_index INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS ix_clarification_questions_version_id ON clarification_questions(version_id);

CREATE TABLE IF NOT EXISTS audit_events (
    id VARCHAR(36) PRIMARY KEY,
    project_id VARCHAR(36) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    version_id VARCHAR(36),
    action VARCHAR(64) NOT NULL,
    actor VARCHAR(40) NOT NULL DEFAULT 'human',
    details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_audit_events_project_id ON audit_events(project_id);
