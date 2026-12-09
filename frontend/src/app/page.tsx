"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { EngineModal } from "@/components/EngineModal";
import { Navbar } from "@/components/Navbar";
import { ReadinessBanner } from "@/components/ReadinessBanner";
import { RequestPane } from "@/components/RequestPane";
import { ReviewTabs, type ReviewTabId } from "@/components/ReviewTabs";
import { Sidebar } from "@/components/Sidebar";
import { api } from "@/lib/api";
import type {
  BriefSectionData,
  BriefVersion,
  ChecklistItem,
  EngineStatus,
  ProjectDetail,
  ProjectSummary,
  ProviderMode,
  RequirementCategory,
  RequirementStatus,
  SampleRequest,
} from "@/lib/types";

export default function HomePage() {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [activeProject, setActiveProject] = useState<ProjectDetail | null>(null);
  const [activeVersionId, setActiveVersionId] = useState<string | null>(null);

  const [rawRequest, setRawRequest] = useState("");
  const [projectTitle, setProjectTitle] = useState("");
  const [clientName, setClientName] = useState("");

  const [samples, setSamples] = useState<SampleRequest[]>([]);
  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null);
  const [providerMode, setProviderMode] = useState<ProviderMode>("auto");
  const [ollamaModelOverride, setOllamaModelOverride] = useState("");
  const [openaiCompatBaseUrl, setOpenaiCompatBaseUrl] = useState("");
  const [openaiCompatApiKey, setOpenaiCompatApiKey] = useState("");
  const [openaiCompatModel, setOpenaiCompatModel] = useState("Qwen/Qwen2.5-72B-Instruct");
  const [engineModalOpen, setEngineModalOpen] = useState(false);

  const [highlightedSpan, setHighlightedSpan] = useState<{
    start: number;
    end: number;
    label: string;
  } | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [approving, setApproving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ReviewTabId>("review");
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const reviewPaneRef = useRef<HTMLDivElement | null>(null);
  const requestPaneRef = useRef<HTMLDivElement | null>(null);

  const activeVersion: BriefVersion | null =
    activeProject?.versions.find((v) => v.id === activeVersionId) ||
    activeProject?.versions[0] ||
    null;

  const refreshProjects = useCallback(async () => {
    try {
      const list = await api.listProjects();
      setProjects(list);
    } catch {
      // backend might still be starting
    }
  }, []);

  useEffect(() => {
    api
      .getSamples()
      .then((res) => setSamples(res.samples))
      .catch(() => {});
    api
      .getEngineStatus()
      .then((res) => {
        setEngineStatus(res);
        setOllamaModelOverride(res.selected_ollama_model);
        if (res.openai_compat_model) {
          setOpenaiCompatModel(res.openai_compat_model);
        }
      })
      .catch(() => {});
    refreshProjects();
  }, [refreshProjects]);

  const loadProject = async (projectId: string, targetVersionId?: string) => {
    setErrorMsg(null);
    setHighlightedSpan(null);
    const detail = await api.getProject(projectId);
    setActiveProject(detail);
    const target =
      detail.versions.find((v) => v.id === targetVersionId) ||
      detail.versions[0] ||
      null;
    if (target) {
      setActiveVersionId(target.id);
      setRawRequest(target.raw_request);
      setProjectTitle(detail.title);
      setClientName(detail.client_name || "");
    }
  };

  const handleNewProject = () => {
    setActiveProject(null);
    setActiveVersionId(null);
    setRawRequest("");
    setProjectTitle("");
    setClientName("");
    setHighlightedSpan(null);
    setErrorMsg(null);
  };

  const handleDeleteProject = async (projectId: string) => {
    setErrorMsg(null);
    try {
      await api.deleteProject(projectId);
      if (activeProject?.id === projectId) {
        handleNewProject();
      }
      await refreshProjects();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const handleLoadSample = (sample: SampleRequest) => {
    setActiveProject(null);
    setActiveVersionId(null);
    setRawRequest(sample.raw_request);
    setProjectTitle(sample.project_title);
    setClientName(sample.client_name);
    setHighlightedSpan(null);
    setErrorMsg(null);
  };

  const handleAnalyze = async (override?: {
    raw_request: string;
    project_title?: string;
    client_name?: string;
  }) => {
    const reqText = override ? override.raw_request : rawRequest;
    setErrorMsg(null);
    setHighlightedSpan(null);
    setAnalyzing(true);
    try {
      const version = await api.analyzeRequest({
        raw_request: reqText,
        project_id: override ? null : activeProject?.id || null,
        project_title: (override?.project_title ?? projectTitle).trim() || null,
        client_name: (override?.client_name ?? clientName).trim() || null,
        provider_override: providerMode,
        ollama_model_override: ollamaModelOverride || null,
        openai_compat_base_url_override: openaiCompatBaseUrl.trim() || null,
        openai_compat_api_key_override: openaiCompatApiKey.trim() || null,
        openai_compat_model_override: openaiCompatModel.trim() || null,
      });
      await loadProject(version.project_id, version.id);
      await refreshProjects();
      setActiveTab("review");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleRunQuickDemo = async () => {
    const demo = samples[0] || {
      id: "demo",
      label: "E-commerce",
      project_title: "E-Commerce Storefront",
      client_name: "Nova Retail",
      raw_request:
        "Hey! We need you to build a modern e-commerce website quickly. It should support payments and user accounts, plus look super clean and user-friendly.",
    };
    setActiveProject(null);
    setActiveVersionId(null);
    setRawRequest(demo.raw_request);
    setProjectTitle(demo.project_title);
    setClientName(demo.client_name);
    await handleAnalyze(demo);
  };

  const handleSelectVersion = (versionId: string) => {
    if (!activeProject) return;
    const found = activeProject.versions.find((v) => v.id === versionId);
    if (found) {
      setActiveVersionId(found.id);
      setRawRequest(found.raw_request);
      setHighlightedSpan(null);
    }
  };

  const syncUpdatedVersion = async (updated: BriefVersion) => {
    await loadProject(updated.project_id, updated.id);
    await refreshProjects();
  };

  const handleApproveVersion = async () => {
    if (!activeVersion) return;
    setApproving(true);
    setErrorMsg(null);
    try {
      const updated = await api.approveVersion(activeVersion.id, "Project Lead");
      await syncUpdatedVersion(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Approval failed.");
    } finally {
      setApproving(false);
    }
  };

  const handleToggleSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      setDesktopSidebarOpen((prev) => !prev);
    } else {
      setMobileSidebarOpen((prev) => !prev);
    }
  };

  return (
    <div className="flex min-h-screen flex-col text-zinc-950 lg:flex-row">
      <Sidebar
        projects={projects}
        activeProjectId={activeProject?.id || null}
        activeVersion={activeVersion}
        engineStatus={engineStatus}
        providerMode={providerMode}
        desktopOpen={desktopSidebarOpen}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectProject={(id) => loadProject(id)}
        onDeleteProject={handleDeleteProject}
        onNewProject={handleNewProject}
        onOpenEngineModal={() => setEngineModalOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          projectTitle={projectTitle}
          activeVersion={activeVersion}
          allVersions={activeProject?.versions || []}
          activeTab={activeTab}
          sidebarOpen={desktopSidebarOpen}
          engineStatus={engineStatus}
          providerMode={providerMode}
          onToggleSidebar={handleToggleSidebar}
          onGoHome={handleNewProject}
          onSelectVersion={handleSelectVersion}
          onJumpToTab={(tab) => {
            setActiveTab(tab);
            reviewPaneRef.current?.scrollIntoView({
              behavior: "smooth",
              block: "nearest",
            });
          }}
          onOpenEngineModal={() => setEngineModalOpen(true)}
          onApproveVersion={handleApproveVersion}
          approving={approving}
        />

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-7">
          {errorMsg && (
            <div className="no-print mb-5 flex items-center justify-between rounded-xl border border-zinc-900 bg-zinc-950 px-4 py-3 text-xs font-medium text-white shadow-lg">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="ml-3 rounded px-1.5 py-0.5 text-[11px] text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeVersion && (
            <ReadinessBanner
              version={activeVersion}
              projectType={
                activeVersion.pipeline_trace.project_type || "Custom Software"
              }
              readiness={activeVersion.pipeline_trace.readiness || null}
              advisoryEstimate={
                activeVersion.pipeline_trace.advisory_estimate || null
              }
              onJumpToQuestions={() => {
                setActiveTab("questions");
                reviewPaneRef.current?.scrollIntoView({
                  behavior: "smooth",
                  block: "nearest",
                });
              }}
              onSelectDimension={(status) => {
                setActiveTab(status === "confirmed" ? "review" : "questions");
                reviewPaneRef.current?.scrollIntoView({
                  behavior: "smooth",
                  block: "nearest",
                });
              }}
            />
          )}

          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
            <div ref={requestPaneRef} className="xl:col-span-5">
              <RequestPane
                rawRequest={rawRequest}
                onChangeRawRequest={(val) => {
                  setRawRequest(val);
                  setHighlightedSpan(null);
                }}
                projectTitle={projectTitle}
                onChangeProjectTitle={setProjectTitle}
                clientName={clientName}
                onChangeClientName={setClientName}
                samples={samples}
                activeVersion={activeVersion}
                activeProjectId={activeProject?.id || null}
                highlightedSpan={highlightedSpan}
                analyzing={analyzing}
                onAnalyze={() => handleAnalyze()}
                onLoadSample={handleLoadSample}
                onError={(msg) => setErrorMsg(msg)}
              />
            </div>

            <div ref={reviewPaneRef} className="xl:col-span-7">
              <ReviewTabs
                version={activeVersion}
                allVersions={activeProject?.versions || []}
                activeTab={activeTab}
                onChangeTab={setActiveTab}
                onRunQuickDemo={handleRunQuickDemo}
                onSelectVersion={handleSelectVersion}
                onHighlightEvidence={(start, end, label) => {
                  setHighlightedSpan({ start, end, label });
                  requestPaneRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "nearest",
                  });
                }}
                onCreateRequirement={async (payload) => {
                  if (!activeVersion) return;
                  const updated = await api.createRequirement(
                    activeVersion.id,
                    payload
                  );
                  await syncUpdatedVersion(updated);
                }}
                onUpdateRequirement={async (reqId, payload) => {
                  if (!activeVersion) return;
                  const updated = await api.updateRequirement(
                    activeVersion.id,
                    reqId,
                    payload
                  );
                  await syncUpdatedVersion(updated);
                }}
                onDeleteRequirement={async (reqId) => {
                  if (!activeVersion) return;
                  const updated = await api.deleteRequirement(
                    activeVersion.id,
                    reqId
                  );
                  await syncUpdatedVersion(updated);
                }}
                onAnswerQuestion={async (questionId, answer) => {
                  if (!activeVersion) return;
                  const updated = await api.answerQuestion(
                    activeVersion.id,
                    questionId,
                    {
                      client_answer: answer,
                      mark_resolved: true,
                      apply_to_brief: true,
                    }
                  );
                  await syncUpdatedVersion(updated);
                }}
                onApplyClientReply={async (replyText) => {
                  if (!activeVersion) return;
                  const updated = await api.applyClientReply(
                    activeVersion.id,
                    replyText
                  );
                  await syncUpdatedVersion(updated);
                }}
                onSaveBrief={async (
                  briefData: BriefSectionData,
                  checklist: ChecklistItem[]
                ) => {
                  if (!activeVersion) return;
                  const updated = await api.updateBrief(activeVersion.id, {
                    brief_data: briefData,
                    checklist,
                  });
                  await syncUpdatedVersion(updated);
                }}
              />
            </div>
          </div>
        </main>
      </div>

      <EngineModal
        open={engineModalOpen}
        onClose={() => setEngineModalOpen(false)}
        engineStatus={engineStatus}
        providerMode={providerMode}
        onChangeProviderMode={setProviderMode}
        ollamaModelOverride={ollamaModelOverride}
        onChangeOllamaModel={setOllamaModelOverride}
        openaiCompatBaseUrl={openaiCompatBaseUrl}
        onChangeOpenaiCompatBaseUrl={setOpenaiCompatBaseUrl}
        openaiCompatApiKey={openaiCompatApiKey}
        onChangeOpenaiCompatApiKey={setOpenaiCompatApiKey}
        openaiCompatModel={openaiCompatModel}
        onChangeOpenaiCompatModel={setOpenaiCompatModel}
      />
    </div>
  );
}
