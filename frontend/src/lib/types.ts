export type RequirementCategory =
  | "deliverable"
  | "feature"
  | "constraint"
  | "date"
  | "responsibility"
  | "content"
  | "definition_of_done"
  | "goal"
  | "budget"
  | "exclusion";

export type RequirementStatus = "confirmed" | "unclear" | "missing";
export type QuestionPriority = "high" | "medium" | "low";
export type VersionStatus = "draft" | "approved";
export type ProviderMode = "auto" | "ollama" | "openai_compat" | "deterministic";

export interface VagueTermFlag {
  term: string;
  quote: string;
  start_char: number | null;
  end_char: number | null;
  reason: string;
  suggested_question: string;
}

export interface ConflictFlag {
  title: string;
  description: string;
  quotes: string[];
}

export interface RequirementItem {
  id: string;
  category: RequirementCategory;
  status: RequirementStatus;
  title: string;
  description: string;
  evidence_quote: string | null;
  evidence_start: number | null;
  evidence_end: number | null;
  evidence_verified: boolean;
  downgraded_reason: string | null;
  is_ai_suggestion: boolean;
  user_edited: boolean;
  resolved_answer: string | null;
  order_index: number;
}

export interface ClarificationQuestion {
  id: string;
  priority: QuestionPriority;
  category: string;
  question: string;
  rationale: string;
  related_quote: string | null;
  related_requirement_id: string | null;
  suggested_answers: string[];
  client_answer: string | null;
  is_resolved: boolean;
  order_index: number;
}

export interface ChecklistItem {
  id: string;
  title: string;
  category: string;
  status: "confirmed" | "to_be_confirmed";
  evidence_quote: string | null;
  checked: boolean;
  source_requirement_id: string | null;
}

export interface BriefSectionData {
  project_title: string;
  client_name: string;
  summary: string;
  confirmed_scope: string[];
  deliverables: string[];
  features: string[];
  constraints: string[];
  out_of_scope: string[];
  timeline_and_deadlines: string;
  budget_and_pricing: string;
  responsibilities_and_content: string;
  definition_of_done: string;
  open_decisions: string[];
  custom_notes: string;
}

export interface PipelineStageTrace {
  stage: string;
  status: string;
  detail: string;
  duration_ms: number;
}

export interface ReadinessDimension {
  key: string;
  label: string;
  status: RequirementStatus;
}

export interface ReadinessScore {
  score: number;
  label:
    | "High Risk — Do Not Quote Yet"
    | "Needs Clarification"
    | "Ready to Quote & Build";
  confirmed_dimensions: number;
  total_dimensions: number;
  blockers: string[];
  dimensions: ReadinessDimension[];
}

export interface AdvisoryEstimate {
  is_advisory: boolean;
  complexity_tier: "Lightweight" | "Standard" | "Multi-Module";
  estimated_hours_min: number;
  estimated_hours_max: number;
  estimated_weeks_range: string;
  drivers: string[];
  disclaimer: string;
}

export interface PipelineTrace {
  project_type: string;
  readiness: ReadinessScore | null;
  advisory_estimate?: AdvisoryEstimate | null;
  stages: PipelineStageTrace[];
  evidence_lock_checked: number;
  evidence_lock_verified: number;
  evidence_lock_downgraded: number;
  injection_warnings: string[];
  total_duration_ms: number;
}

export interface EngineTestResponse {
  ok: boolean;
  provider: string;
  model: string;
  message: string;
  latency_ms: number;
}

export interface BriefVersion {
  id: string;
  project_id: string;
  version_number: number;
  status: VersionStatus;
  raw_request: string;
  summary: string;
  engine_used: string;
  pipeline_trace: PipelineTrace;
  vague_terms: VagueTermFlag[];
  conflicts: ConflictFlag[];
  brief_data: BriefSectionData;
  checklist: ChecklistItem[];
  requirements: RequirementItem[];
  questions: ClarificationQuestion[];
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectSummary {
  id: string;
  title: string;
  client_name: string | null;
  latest_version_number: number;
  latest_status: VersionStatus;
  created_at: string;
  updated_at: string;
}

export interface ProjectDetail {
  id: string;
  title: string;
  client_name: string | null;
  created_at: string;
  updated_at: string;
  versions: BriefVersion[];
}

export interface SampleRequest {
  id: string;
  label: string;
  project_title: string;
  client_name: string;
  raw_request: string;
}

export interface EngineStatus {
  configured_mode: string;
  ollama_reachable: boolean;
  ollama_base_url: string;
  ollama_models: string[];
  selected_ollama_model: string;
  openai_compat_configured: boolean;
  openai_compat_model: string;
  deterministic_fallback_ready: boolean;
}

export interface DiffItemChange {
  change_type: "added" | "removed" | "modified" | "scope_creep_risk";
  category: string;
  title: string;
  previous_status: string | null;
  new_status: string | null;
  details: string;
  evidence_quote: string | null;
}

export interface ScopeDiff {
  base_version_id: string;
  base_version_number: number;
  compare_version_id: string;
  compare_version_number: number;
  added_count: number;
  removed_count: number;
  modified_count: number;
  scope_creep_risk_count: number;
  impacted_brief_sections: string[];
  changes: DiffItemChange[];
}

export interface AuditEventItem {
  id: string;
  version_id: string | null;
  action: string;
  actor: string;
  details: Record<string, unknown>;
  created_at: string;
}
