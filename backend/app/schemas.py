from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


RequirementCategory = Literal[
    "deliverable",
    "feature",
    "constraint",
    "date",
    "responsibility",
    "content",
    "definition_of_done",
    "goal",
    "budget",
    "exclusion",
]

RequirementStatus = Literal["confirmed", "unclear", "missing"]
QuestionPriority = Literal["high", "medium", "low"]
VersionStatus = Literal["draft", "approved"]
ProviderMode = Literal["auto", "ollama", "openai_compat", "deterministic"]


class VagueTermFlag(BaseModel):
    term: str
    quote: str
    start_char: int | None = None
    end_char: int | None = None
    reason: str
    suggested_question: str


class ConflictFlag(BaseModel):
    title: str
    description: str
    quotes: list[str] = Field(default_factory=list)


class RawExtractedRequirement(BaseModel):
    """Structured output contract expected from LLM or Deterministic NLP extractor."""
    category: RequirementCategory
    status: RequirementStatus
    title: str
    description: str = ""
    evidence_quote: str | None = None
    is_ai_suggestion: bool = False


class RawClarificationQuestion(BaseModel):
    priority: QuestionPriority
    category: str = "general"
    question: str
    rationale: str = ""
    related_quote: str | None = None
    suggested_answers: list[str] = Field(default_factory=list)


class RawExtractionPayload(BaseModel):
    project_type: str = "General Software Project"
    summary: str = ""
    requirements: list[RawExtractedRequirement] = Field(default_factory=list)
    questions: list[RawClarificationQuestion] = Field(default_factory=list)
    conflicts: list[ConflictFlag] = Field(default_factory=list)


class RequirementItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    category: RequirementCategory
    status: RequirementStatus
    title: str
    description: str
    evidence_quote: str | None = None
    evidence_start: int | None = None
    evidence_end: int | None = None
    evidence_verified: bool = False
    downgraded_reason: str | None = None
    is_ai_suggestion: bool = False
    user_edited: bool = False
    resolved_answer: str | None = None
    order_index: int = 0


class ClarificationQuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    priority: QuestionPriority
    category: str
    question: str
    rationale: str
    related_quote: str | None = None
    related_requirement_id: str | None = None
    suggested_answers: list[str] = Field(default_factory=list)
    client_answer: str | None = None
    is_resolved: bool = False
    order_index: int = 0


class ChecklistItem(BaseModel):
    id: str
    title: str
    category: str
    status: Literal["confirmed", "to_be_confirmed"]
    evidence_quote: str | None = None
    checked: bool = False
    source_requirement_id: str | None = None


class BriefSectionData(BaseModel):
    project_title: str
    client_name: str = "To be confirmed"
    summary: str
    confirmed_scope: list[str] = Field(default_factory=list)
    deliverables: list[str] = Field(default_factory=list)
    features: list[str] = Field(default_factory=list)
    constraints: list[str] = Field(default_factory=list)
    out_of_scope: list[str] = Field(default_factory=list)
    timeline_and_deadlines: str = "To be confirmed"
    budget_and_pricing: str = "To be confirmed"
    responsibilities_and_content: str = "To be confirmed"
    definition_of_done: str = "To be confirmed"
    open_decisions: list[str] = Field(default_factory=list)
    custom_notes: str = ""


class ReadinessDimension(BaseModel):
    key: str
    label: str
    status: RequirementStatus


class ReadinessScore(BaseModel):
    score: int
    label: Literal[
        "High Risk — Do Not Quote Yet",
        "Needs Clarification",
        "Ready to Quote & Build",
    ]
    confirmed_dimensions: int
    total_dimensions: int
    blockers: list[str] = Field(default_factory=list)
    dimensions: list[ReadinessDimension] = Field(default_factory=list)


class AdvisoryEstimate(BaseModel):
    is_advisory: bool = True
    complexity_tier: Literal["Lightweight", "Standard", "Multi-Module"]
    estimated_hours_min: int
    estimated_hours_max: int
    estimated_weeks_range: str
    drivers: list[str] = Field(default_factory=list)
    disclaimer: str = "Advisory range from confirmed items only; unresolved gaps may expand effort."


class PipelineTrace(BaseModel):
    project_type: str = "General Software Project"
    readiness: ReadinessScore | None = None
    advisory_estimate: AdvisoryEstimate | None = None
    stages: list[dict] = Field(default_factory=list)
    evidence_lock_checked: int = 0
    evidence_lock_verified: int = 0
    evidence_lock_downgraded: int = 0
    injection_warnings: list[str] = Field(default_factory=list)
    total_duration_ms: int = 0


class BriefVersionOut(BaseModel):
    id: str
    project_id: str
    version_number: int
    status: VersionStatus
    raw_request: str
    summary: str
    engine_used: str
    pipeline_trace: PipelineTrace
    vague_terms: list[VagueTermFlag] = Field(default_factory=list)
    conflicts: list[ConflictFlag] = Field(default_factory=list)
    brief_data: BriefSectionData
    checklist: list[ChecklistItem] = Field(default_factory=list)
    requirements: list[RequirementItemOut] = Field(default_factory=list)
    questions: list[ClarificationQuestionOut] = Field(default_factory=list)
    approved_by: str | None = None
    approved_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class ProjectSummaryOut(BaseModel):
    id: str
    title: str
    client_name: str | None = None
    latest_version_number: int = 1
    latest_status: VersionStatus = "draft"
    created_at: datetime
    updated_at: datetime


class ProjectDetailOut(BaseModel):
    id: str
    title: str
    client_name: str | None = None
    created_at: datetime
    updated_at: datetime
    versions: list[BriefVersionOut] = Field(default_factory=list)


class AnalyzeRequest(BaseModel):
    raw_request: str = Field(..., min_length=5, max_length=25000)
    project_id: str | None = None
    project_title: str | None = Field(default=None, max_length=200)
    client_name: str | None = Field(default=None, max_length=160)
    provider_override: ProviderMode | None = None
    ollama_model_override: str | None = None
    openai_compat_base_url_override: str | None = None
    openai_compat_api_key_override: str | None = None
    openai_compat_model_override: str | None = None


class EngineTestRequest(BaseModel):
    provider: Literal["ollama", "openai_compat"]
    ollama_base_url: str | None = None
    ollama_model: str | None = None
    openai_compat_base_url: str | None = None
    openai_compat_api_key: str | None = None
    openai_compat_model: str | None = None


class EngineTestResponse(BaseModel):
    ok: bool
    provider: str
    model: str
    message: str
    latency_ms: int = 0


class RequirementUpdateRequest(BaseModel):
    status: RequirementStatus | None = None
    category: RequirementCategory | None = None
    title: str | None = Field(default=None, max_length=240)
    description: str | None = None
    evidence_quote: str | None = None
    resolved_answer: str | None = None


class RequirementCreateRequest(BaseModel):
    category: RequirementCategory
    status: RequirementStatus = "confirmed"
    title: str = Field(..., min_length=2, max_length=240)
    description: str = ""
    evidence_quote: str | None = None


class QuestionAnswerRequest(BaseModel):
    client_answer: str = Field(..., min_length=1)
    mark_resolved: bool = True
    apply_to_brief: bool = True


class ClientReplyApplyRequest(BaseModel):
    reply_text: str = Field(..., min_length=3, max_length=15000)


class BriefUpdateRequest(BaseModel):
    brief_data: BriefSectionData | None = None
    checklist: list[ChecklistItem] | None = None


class ApproveVersionRequest(BaseModel):
    approved_by: str = Field(default="Project Lead", min_length=1, max_length=120)


class DiffItemChange(BaseModel):
    change_type: Literal["added", "removed", "modified", "scope_creep_risk"]
    category: str
    title: str
    previous_status: str | None = None
    new_status: str | None = None
    details: str
    evidence_quote: str | None = None


class ScopeDiffOut(BaseModel):
    base_version_id: str
    base_version_number: int
    compare_version_id: str
    compare_version_number: int
    added_count: int
    removed_count: int
    modified_count: int
    scope_creep_risk_count: int
    impacted_brief_sections: list[str] = Field(default_factory=list)
    changes: list[DiffItemChange] = Field(default_factory=list)


class EngineStatusOut(BaseModel):
    configured_mode: str
    ollama_reachable: bool
    ollama_base_url: str
    ollama_models: list[str] = Field(default_factory=list)
    selected_ollama_model: str
    openai_compat_configured: bool
    openai_compat_model: str
    deterministic_fallback_ready: bool = True
