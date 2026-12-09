"use client";

import React, { useState } from "react";
import {
  Cpu,
  FileText,
  FolderKanban,
  Inbox,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import type {
  BriefVersion,
  EngineStatus,
  ProjectSummary,
  ProviderMode,
} from "@/lib/types";

interface SidebarProps {
  projects: ProjectSummary[];
  activeProjectId: string | null;
  activeVersion: BriefVersion | null;
  engineStatus: EngineStatus | null;
  providerMode: ProviderMode;
  desktopOpen: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onNewProject: () => void;
  onOpenEngineModal: () => void;
}

export function Sidebar({
  projects,
  activeProjectId,
  activeVersion,
  engineStatus,
  providerMode,
  desktopOpen,
  mobileOpen,
  onCloseMobile,
  onSelectProject,
  onDeleteProject,
  onNewProject,
  onOpenEngineModal,
}: SidebarProps) {
  const [search, setSearch] = useState("");

  const filtered = search.trim()
    ? projects.filter(
        (p) =>
          p.title.toLowerCase().includes(search.toLowerCase()) ||
          (p.client_name || "").toLowerCase().includes(search.toLowerCase())
      )
    : projects;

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

  const sidebarContent = (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#09090b] via-[#0b0b0e] to-[#050507] text-zinc-100">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-4">
        <button
          type="button"
          onClick={() => {
            onNewProject();
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left transition hover:opacity-90"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-zinc-950 shadow-[0_0_20px_rgba(255,255,255,0.16)]">
            <ShieldCheck className="h-4.5 w-4.5 stroke-[2.2]" />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[15px] font-semibold tracking-tight text-white">
              ScopeForge
            </span>
            <span className="font-mono-meta rounded border border-white/15 bg-white/[0.07] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-widest text-zinc-200">
              AI
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Action */}
      <div className="p-3.5">
        <button
          type="button"
          onClick={() => {
            onNewProject();
            onCloseMobile();
          }}
          className="group flex w-full items-center justify-center gap-2 rounded-lg bg-white px-3.5 py-2.5 text-xs font-semibold text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.4),0_0_0_1px_rgba(255,255,255,0.2)] transition duration-150 hover:bg-zinc-100 active:scale-[0.99]"
        >
          <Plus className="h-3.5 w-3.5 transition-transform duration-150 group-hover:rotate-90" />
          New Brief Review
        </button>
      </div>

      {/* Project Explorer */}
      <div className="flex flex-1 flex-col overflow-hidden px-3.5">
        <div className="mb-2.5 flex items-center justify-between px-1">
          <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
            <FolderKanban className="h-3 w-3 text-zinc-500" />
            Projects
          </span>
          <span className="font-mono-meta rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
            {projects.length}
          </span>
        </div>

        {projects.length > 0 && (
          <div className="relative mb-2.5">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter projects..."
              className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-1.5 pr-2.5 pl-8 text-xs text-zinc-100 placeholder-zinc-500 outline-none transition focus:border-white/30 focus:bg-white/[0.07]"
            />
          </div>
        )}

        <div className="flex-1 space-y-1 overflow-y-auto pb-3">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-3 py-6 text-center">
              <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-zinc-400">
                <Inbox className="h-4 w-4" />
              </div>
              <p className="text-[11px] font-medium text-zinc-400">
                {projects.length === 0 ? "No saved projects yet" : "No matching projects"}
              </p>
            </div>
          ) : (
            filtered.map((p) => {
              const isActive = p.id === activeProjectId;
              return (
                <div
                  key={p.id}
                  className={`group relative flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                    isActive
                      ? "bg-white/[0.11] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                      : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100"
                  }`}
                >
                  {isActive && (
                    <span className="absolute top-2 bottom-2 left-0 w-0.5 rounded-r bg-white" />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProject(p.id);
                      onCloseMobile();
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <FileText
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isActive ? "text-white" : "text-zinc-500 group-hover:text-zinc-300"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{p.title}</div>
                      <div className="font-mono-meta mt-0.5 flex items-center gap-1.5 truncate text-[10px] text-zinc-500">
                        {p.client_name && (
                          <>
                            <span className="truncate text-zinc-400">{p.client_name}</span>
                            <span className="text-zinc-700">·</span>
                          </>
                        )}
                        <span>v{p.latest_version_number}</span>
                        <span className="text-zinc-700">/</span>
                        <span
                          className={
                            p.latest_status === "approved"
                              ? "text-zinc-300"
                              : "text-zinc-500"
                          }
                        >
                          {p.latest_status === "approved" ? "Approved" : "Draft"}
                        </span>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    title="Delete project"
                    onClick={() => onDeleteProject(p.id)}
                    className="ml-1 rounded-md p-1 text-zinc-500 opacity-0 transition group-hover:opacity-100 hover:bg-white/15 hover:text-white"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom Engine Telemetry */}
      <div className="border-t border-white/[0.08] p-3.5">
        <button
          type="button"
          onClick={() => {
            onOpenEngineModal();
            onCloseMobile();
          }}
          className="group flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-left transition hover:border-white/25 hover:bg-white/[0.08]"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
              <span className="relative flex h-2 w-2">
                {isLlmActive && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-40" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    isLlmActive ? "bg-white" : "bg-zinc-500"
                  }`}
                />
              </span>
              Inference Engine
            </div>
            <div className="font-mono-meta mt-1 flex items-center gap-1.5 truncate text-[11px] font-medium text-zinc-100">
              <Cpu className="h-3 w-3 shrink-0 text-zinc-400" />
              <span className="truncate">{engineLabel}</span>
            </div>
          </div>
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-zinc-500 transition group-hover:text-white" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Rail */}
      {desktopOpen && (
        <aside className="no-print hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:w-68 lg:shrink-0 lg:border-r lg:border-white/10">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-zinc-950/60 backdrop-blur-xs"
          />
          <aside className="relative z-50 h-full w-72 max-w-[85vw] border-r border-white/10 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
