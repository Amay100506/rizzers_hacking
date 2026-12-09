"use client";

import React from "react";
import {
  Check,
  ChevronRight,
  Cpu,
  FileText,
  Home,
  Lock,
  PanelLeft,
  ShieldCheck,
} from "lucide-react";
import type { BriefVersion, EngineStatus, ProviderMode } from "@/lib/types";
import type { ReviewTabId } from "./ReviewTabs";

interface NavbarProps {
  projectTitle: string;
  activeVersion: BriefVersion | null;
  allVersions: BriefVersion[];
  activeTab: ReviewTabId;
  sidebarOpen: boolean;
  engineStatus: EngineStatus | null;
  providerMode: ProviderMode;
  onToggleSidebar: () => void;
  onGoHome: () => void;
  onSelectVersion: (versionId: string) => void;
  onJumpToTab: (tab: ReviewTabId) => void;
  onOpenEngineModal: () => void;
  onApproveVersion: () => void;
  approving: boolean;
}

export function Navbar({
  projectTitle,
  activeVersion,
  allVersions,
  activeTab,
  sidebarOpen,
  engineStatus,
  providerMode,
  onToggleSidebar,
  onGoHome,
  onSelectVersion,
  onJumpToTab,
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

  return (
    <header className="no-print sticky top-0 z-20 border-b border-zinc-200/80 bg-white/85 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-3 px-4 sm:px-7">
        {/* Left: Sidebar Toggle + Interactive Breadcrumb + Version Switcher */}
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <button
            type="button"
            onClick={onToggleSidebar}
            title={sidebarOpen ? "Toggle sidebar" : "Open sidebar"}
            aria-label="Toggle navigation sidebar"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 shadow-2xs transition hover:border-zinc-950 hover:text-zinc-950"
          >
            <PanelLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onGoHome}
            title="Return to New Brief Review"
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-950"
          >
            <Home className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Workspace</span>
          </button>

          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-300" />

          <span className="truncate text-[13px] font-semibold tracking-tight text-zinc-950">
            {activeVersion?.brief_data.project_title ||
              projectTitle ||
              "New Brief Review"}
          </span>

          {activeVersion &&
            (allVersions.length > 1 ? (
              <select
                aria-label="Switch version"
                value={activeVersion.id}
                onChange={(e) => onSelectVersion(e.target.value)}
                className="font-mono-meta shrink-0 cursor-pointer rounded-md border border-zinc-200 bg-zinc-100/90 px-2 py-0.5 text-[11px] font-semibold text-zinc-800 outline-none transition hover:border-zinc-950 focus:border-zinc-950"
              >
                {allVersions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.version_number} ({v.status === "approved" ? "Approved" : "Draft"})
                  </option>
                ))}
              </select>
            ) : (
              <span className="font-mono-meta shrink-0 rounded-md border border-zinc-200 bg-zinc-100/80 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-800">
                v{activeVersion.version_number}
              </span>
            ))}

          {activeVersion && (
            <span className="hidden items-center gap-1 rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-600 md:inline-flex">
              <ShieldCheck className="h-3 w-3 text-zinc-950" />
              Evidence-Locked
            </span>
          )}
        </div>

        {/* Right: Quick Nav + Approve CTA */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenEngineModal}
            title="Configure AI Inference Engine"
            className="hidden items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 shadow-2xs transition hover:border-zinc-950 hover:text-zinc-950 sm:inline-flex"
          >
            <Cpu className="h-3.5 w-3.5 text-zinc-500" />
            <span className="font-mono-meta max-w-[130px] truncate">{engineLabel}</span>
          </button>

          {activeVersion && activeTab !== "brief" && (
            <button
              type="button"
              onClick={() => onJumpToTab("brief")}
              className="hidden items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 shadow-2xs transition hover:border-zinc-950 md:inline-flex"
            >
              <FileText className="h-3.5 w-3.5" />
              Brief
            </button>
          )}

          {activeVersion &&
            (activeVersion.status === "approved" ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-950 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white shadow-xs">
                <Lock className="h-3 w-3" />
                Baseline Approved
              </span>
            ) : (
              <button
                type="button"
                disabled={approving}
                onClick={onApproveVersion}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-zinc-800 active:scale-[0.98] disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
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
