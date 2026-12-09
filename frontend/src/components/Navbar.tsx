"use client";

import React from "react";
import { Check, Cpu, FolderKanban, Plus, ShieldCheck, Trash2 } from "lucide-react";
import type {
  BriefVersion,
  EngineStatus,
  ProjectSummary,
  ProviderMode,
} from "@/lib/types";

interface NavbarProps {
  projects: ProjectSummary[];
  activeProjectId: string | null;
  activeVersion: BriefVersion | null;
  engineStatus: EngineStatus | null;
  providerMode: ProviderMode;
  onSelectProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onNewProject: () => void;
  onOpenEngineModal: () => void;
  onApproveVersion: () => void;
  approving: boolean;
}

export function Navbar({
  projects,
  activeProjectId,
  activeVersion,
  engineStatus,
  providerMode,
  onSelectProject,
  onDeleteProject,
  onNewProject,
  onOpenEngineModal,
  onApproveVersion,
  approving,
}: NavbarProps) {
  const engineLabel =
    activeVersion?.engine_used ||
    (providerMode === "deterministic"
      ? "Local Rules"
      : engineStatus?.ollama_reachable
      ? engineStatus.selected_ollama_model
      : "Auto AI");

  const isLlmActive =
    Boolean(activeVersion?.engine_used?.startsWith("ollama:")) ||
    Boolean(activeVersion?.engine_used?.startsWith("openai_compat:")) ||
    Boolean(engineStatus?.ollama_reachable);

  return (
    <header className="no-print sticky top-0 z-30 border-b border-zinc-200 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-950 text-white">
            <ShieldCheck className="h-4 w-4 text-white" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold tracking-tight text-zinc-950">
              ScopeForge
            </span>
            <span className="font-mono-meta rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
              AI
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {projects.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5">
              <FolderKanban className="h-3.5 w-3.5 text-zinc-500" />
              <select
                aria-label="Saved projects"
                value={activeProjectId || ""}
                onChange={(e) => {
                  if (e.target.value) onSelectProject(e.target.value);
                }}
                className="max-w-[175px] bg-transparent text-xs font-medium text-zinc-900 outline-none"
              >
                <option value="" disabled>
                  Projects ({projects.length})
                </option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} (v{p.latest_version_number})
                  </option>
                ))}
              </select>
              {activeProjectId && (
                <button
                  type="button"
                  title="Delete current project"
                  onClick={() => onDeleteProject(activeProjectId)}
                  className="ml-1 rounded p-0.5 text-zinc-400 transition hover:bg-zinc-200 hover:text-zinc-950"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onNewProject}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 transition hover:border-zinc-400 hover:bg-zinc-50"
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </button>

          <button
            type="button"
            onClick={onOpenEngineModal}
            title="AI Model Settings"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-800 transition hover:border-zinc-400 hover:bg-zinc-100"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isLlmActive ? "bg-zinc-950" : "bg-zinc-400"
              }`}
            />
            <Cpu className="h-3.5 w-3.5 text-zinc-600" />
            <span className="font-mono-meta max-w-[140px] truncate text-[11px]">
              {engineLabel}
            </span>
          </button>

          {activeVersion &&
            (activeVersion.status === "approved" ? (
              <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-950 bg-zinc-950 px-2.5 py-1.5 text-xs font-semibold text-white">
                <Check className="h-3.5 w-3.5" />
                v{activeVersion.version_number} Approved
              </span>
            ) : (
              <button
                type="button"
                disabled={approving}
                onClick={onApproveVersion}
                className="inline-flex items-center gap-1 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50"
              >
                {approving
                  ? "Approving..."
                  : `Approve v${activeVersion.version_number}`}
              </button>
            ))}
        </div>
      </div>
    </header>
  );
}
