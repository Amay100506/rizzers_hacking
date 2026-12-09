import type {
  AuditEventItem,
  BriefSectionData,
  BriefVersion,
  ChecklistItem,
  EngineStatus,
  EngineTestResponse,
  ProjectDetail,
  ProjectSummary,
  ProviderMode,
  RequirementCategory,
  RequirementStatus,
  SampleRequest,
  ScopeDiff,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let message = `API Error (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail) message = String(err.detail);
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getEngineStatus: () => apiFetch<EngineStatus>("/api/engine/status"),

  testEngine: (payload: {
    provider: "ollama" | "openai_compat";
    ollama_base_url?: string;
    ollama_model?: string;
    openai_compat_base_url?: string;
    openai_compat_api_key?: string;
    openai_compat_model?: string;
  }) =>
    apiFetch<EngineTestResponse>("/api/engine/test", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getSamples: () => apiFetch<{ samples: SampleRequest[] }>("/api/samples"),

  listProjects: () => apiFetch<ProjectSummary[]>("/api/projects"),

  getProject: (projectId: string) => apiFetch<ProjectDetail>(`/api/projects/${projectId}`),

  deleteProject: (projectId: string) =>
    apiFetch<{ deleted: boolean }>(`/api/projects/${projectId}`, { method: "DELETE" }),

  analyzeRequest: (payload: {
    raw_request: string;
    project_id?: string | null;
    project_title?: string | null;
    client_name?: string | null;
    provider_override?: ProviderMode;
    ollama_model_override?: string | null;
    openai_compat_base_url_override?: string | null;
    openai_compat_api_key_override?: string | null;
    openai_compat_model_override?: string | null;
  }) =>
    apiFetch<BriefVersion>("/api/analyze", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createRequirement: (
    versionId: string,
    payload: {
      category: RequirementCategory;
      status: RequirementStatus;
      title: string;
      description: string;
      evidence_quote?: string | null;
    }
  ) =>
    apiFetch<BriefVersion>(`/api/versions/${versionId}/requirements`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateRequirement: (
    versionId: string,
    reqId: string,
    payload: Partial<{
      status: RequirementStatus;
      category: RequirementCategory;
      title: string;
      description: string;
      evidence_quote: string | null;
      resolved_answer: string | null;
    }>
  ) =>
    apiFetch<BriefVersion>(`/api/versions/${versionId}/requirements/${reqId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteRequirement: (versionId: string, reqId: string) =>
    apiFetch<BriefVersion>(`/api/versions/${versionId}/requirements/${reqId}`, {
      method: "DELETE",
    }),

  answerQuestion: (
    versionId: string,
    questionId: string,
    payload: { client_answer: string; mark_resolved?: boolean; apply_to_brief?: boolean }
  ) =>
    apiFetch<BriefVersion>(`/api/versions/${versionId}/questions/${questionId}/answer`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  applyClientReply: (versionId: string, replyText: string) =>
    apiFetch<BriefVersion>(`/api/versions/${versionId}/apply-reply`, {
      method: "POST",
      body: JSON.stringify({ reply_text: replyText }),
    }),

  exportArtifact: (
    versionId: string,
    format: "markdown" | "plain" | "qa_checklist" | "client_email" | "client_chat",
    tone: "friendly" | "formal" = "friendly"
  ) =>
    apiFetch<{ format: string; filename: string; content: string }>(
      `/api/versions/${versionId}/export?format=${format}&tone=${tone}`
    ),

  parseUpload: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${API_BASE}/api/parse-upload`, {
      method: "POST",
      body: form,
    });
    if (!res.ok) {
      throw new Error(`Upload failed (${res.status})`);
    }
    return res.json() as Promise<{
      project_title: string;
      client_name: string | null;
      raw_request: string;
    }>;
  },

  updateBrief: (
    versionId: string,
    payload: { brief_data?: BriefSectionData; checklist?: ChecklistItem[] }
  ) =>
    apiFetch<BriefVersion>(`/api/versions/${versionId}/brief`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  approveVersion: (versionId: string, approvedBy: string) =>
    apiFetch<BriefVersion>(`/api/versions/${versionId}/approve`, {
      method: "POST",
      body: JSON.stringify({ approved_by: approvedBy }),
    }),

  diffVersions: (projectId: string, baseVersionId: string, compareVersionId: string) =>
    apiFetch<ScopeDiff>(
      `/api/projects/${projectId}/diff?base_version_id=${encodeURIComponent(
        baseVersionId
      )}&compare_version_id=${encodeURIComponent(compareVersionId)}`
    ),

  getAuditEvents: (projectId: string) =>
    apiFetch<{ events: AuditEventItem[] }>(`/api/projects/${projectId}/audit`),
};
