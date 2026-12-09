"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  FileText,
  GitBranch,
  HelpCircle,
  MessageCircleQuestion,
  Minus,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  BriefSectionData,
  BriefVersion,
  ChecklistItem,
  RequirementCategory,
  RequirementItem,
  RequirementStatus,
} from "@/lib/types";
import { EditableBriefPane } from "./EditableBriefPane";
import { ProjectDnaPane } from "./ProjectDnaPane";
import { QuestionsPane } from "./QuestionsPane";
import { RequirementCard } from "./RequirementCard";

export type ReviewTabId = "review" | "brief" | "questions" | "dna";

interface ReviewTabsProps {
  version: BriefVersion | null;
  allVersions: BriefVersion[];
  activeTab: ReviewTabId;
  onChangeTab: (tab: ReviewTabId) => void;
  onRunQuickDemo: () => void;
  onSelectVersion: (versionId: string) => void;
  onHighlightEvidence: (start: number, end: number, label: string) => void;
  onCreateRequirement: (payload: {
    category: RequirementCategory;
    status: RequirementStatus;
    title: string;
    description: string;
    evidence_quote?: string | null;
  }) => Promise<void>;
  onUpdateRequirement: (
    reqId: string,
    payload: Partial<{
      status: RequirementStatus;
      category: RequirementCategory;
      title: string;
      description: string;
      evidence_quote: string | null;
      resolved_answer: string | null;
    }>
  ) => Promise<void>;
  onDeleteRequirement: (reqId: string) => Promise<void>;
  onAnswerQuestion: (questionId: string, answer: string) => Promise<void>;
  onApplyClientReply: (replyText: string) => Promise<void>;
  onSaveBrief: (
    briefData: BriefSectionData,
    checklist: ChecklistItem[]
  ) => Promise<void>;
}

export function ReviewTabs({
  version,
  allVersions,
  activeTab,
  onChangeTab,
  onRunQuickDemo,
  onSelectVersion,
  onHighlightEvidence,
  onCreateRequirement,
  onUpdateRequirement,
  onDeleteRequirement,
  onAnswerQuestion,
  onApplyClientReply,
  onSaveBrief,
}: ReviewTabsProps) {
  const [statusFilter, setStatusFilter] = useState<
    "all" | RequirementStatus | "exclusion"
  >("all");
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCat, setNewCat] = useState<RequirementCategory>("feature");
  const [newStatus, setNewStatus] = useState<RequirementStatus>("confirmed");
  const [newQuote, setNewQuote] = useState("");

  useEffect(() => {
    setStatusFilter("all");
    setShowAddForm(false);
  }, [version?.id]);

  if (!version) {
    return (
      <section className="sf-card sf-grid-hero relative flex min-h-[470px] flex-col items-center justify-center overflow-hidden rounded-2xl p-8 text-center sm:p-10">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-700 shadow-2xs">
          <ShieldCheck className="h-3.5 w-3.5 text-zinc-950" />
          Evidence-Locked Brief Engine
        </div>

        <h3 className="mt-4 max-w-md text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl">
          How ScopeForge Works
        </h3>

        <div className="mt-7 grid w-full max-w-xl grid-cols-1 gap-3.5 text-left sm:grid-cols-3">
          <div className="group rounded-xl border border-zinc-200/90 bg-white/95 p-4 shadow-2xs transition hover:-translate-y-0.5 hover:border-zinc-950 hover:shadow-md">
            <div className="flex items-center justify-between">
              <span className="font-mono-meta text-[11px] font-bold text-zinc-400 group-hover:text-zinc-950">
                01 / PASTE
              </span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-100 text-zinc-900 group-hover:bg-zinc-950 group-hover:text-white">
                <FileText className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="mt-3 text-xs font-medium leading-relaxed text-zinc-600">
              Drop in any messy client email or chat message.
            </div>
          </div>

          <div className="group rounded-xl border border-zinc-200/90 bg-white/95 p-4 shadow-2xs transition hover:-translate-y-0.5 hover:border-zinc-950 hover:shadow-md">
            <div className="flex items-center justify-between">
              <span className="font-mono-meta text-[11px] font-bold text-zinc-400 group-hover:text-zinc-950">
                02 / AUDIT
              </span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-100 text-zinc-900 group-hover:bg-zinc-950 group-hover:text-white">
                <ShieldCheck className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="mt-3 text-xs font-medium leading-relaxed text-zinc-600">
              See what’s confirmed, vague, or missing.
            </div>
          </div>

          <div className="group rounded-xl border border-zinc-200/90 bg-white/95 p-4 shadow-2xs transition hover:-translate-y-0.5 hover:border-zinc-950 hover:shadow-md">
            <div className="flex items-center justify-between">
              <span className="font-mono-meta text-[11px] font-bold text-zinc-400 group-hover:text-zinc-950">
                03 / DELIVER
              </span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-100 text-zinc-900 group-hover:bg-zinc-950 group-hover:text-white">
                <Send className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="mt-3 text-xs font-medium leading-relaxed text-zinc-600">
              Ask client questions & export a clean brief.
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onRunQuickDemo}
          className="mt-8 inline-flex items-center gap-2 rounded-xl bg-zinc-950 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_6px_20px_-4px_rgba(9,9,11,0.4)] transition hover:-translate-y-0.5 hover:bg-zinc-800 active:translate-y-0"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Try 1-Click Live Demo
          <ArrowRight className="h-3.5 w-3.5 opacity-80" />
        </button>
      </section>
    );
  }

  const readOnly = version.status === "approved";
  const confirmedItems = version.requirements.filter(
    (r) => r.status === "confirmed" && r.category !== "exclusion"
  );
  const unclearItems = version.requirements.filter(
    (r) => r.status === "unclear"
  );
  const missingItems = version.requirements.filter(
    (r) => r.status === "missing"
  );
  const exclusionItems = version.requirements.filter(
    (r) => r.category === "exclusion"
  );

  const openQuestionsCount = version.questions.filter(
    (q) => !q.is_resolved
  ).length;

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await onCreateRequirement({
      title: newTitle.trim(),
      description: newDesc.trim(),
      category: newCat,
      status: newStatus,
      evidence_quote: newQuote.trim() || null,
    });
    setNewTitle("");
    setNewDesc("");
    setNewQuote("");
    setShowAddForm(false);
  };

  const renderGroup = (
    title: string,
    items: RequirementItem[],
    icon: React.ReactNode
  ) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-zinc-600">
          {icon}
          <span>
            {title} ({items.length})
          </span>
        </div>
        <div className="space-y-2.5">
          {items.map((req) => (
            <RequirementCard
              key={req.id}
              item={req}
              readOnly={readOnly}
              onHighlightEvidence={onHighlightEvidence}
              onUpdate={onUpdateRequirement}
              onDelete={onDeleteRequirement}
            />
          ))}
        </div>
      </div>
    );
  };

  const tabs: {
    id: ReviewTabId;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: "review",
      label: "1. Review",
      icon: <ClipboardList className="h-3.5 w-3.5" />,
      badge: version.requirements.length,
    },
    {
      id: "questions",
      label: "2. Questions",
      icon: <MessageCircleQuestion className="h-3.5 w-3.5" />,
      badge: openQuestionsCount,
    },
    {
      id: "brief",
      label: "3. Brief",
      icon: <FileText className="h-3.5 w-3.5" />,
    },
    {
      id: "dna",
      label: "4. Versions",
      icon: <GitBranch className="h-3.5 w-3.5" />,
      badge: allVersions.length,
    },
  ];

  return (
    <section className="sf-card flex flex-col overflow-hidden rounded-2xl">
      {/* Tabs */}
      <div className="no-print flex items-center justify-between overflow-x-auto border-b border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2">
        <div className="inline-flex gap-1 rounded-xl bg-zinc-100/90 p-1">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  isActive
                    ? "bg-white text-zinc-950 shadow-xs"
                    : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                {tab.icon}
                {tab.label}
                {typeof tab.badge === "number" && (
                  <span
                    className={`font-mono-meta rounded-full px-1.5 py-0.5 text-[10px] ${
                      isActive
                        ? "bg-zinc-950 text-white"
                        : "bg-zinc-200/80 text-zinc-700"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <div className="p-4 sm:p-5">
        {activeTab === "review" && (
          <div className="space-y-4">
            {version.conflicts.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-zinc-950 bg-zinc-950 p-4 text-white shadow-sm">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider">
                  <AlertTriangle className="h-3.5 w-3.5 text-white" />
                  Conflicts Detected
                </div>
                {version.conflicts.map((c, idx) => (
                  <div key={idx} className="text-xs leading-relaxed text-zinc-300">
                    <strong className="text-white">{c.title}:</strong>{" "}
                    {c.description}
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "confirmed", label: `Confirmed (${confirmedItems.length})` },
                    { id: "unclear", label: `Unclear (${unclearItems.length})` },
                    { id: "missing", label: `Missing (${missingItems.length})` },
                    ...(exclusionItems.length > 0
                      ? [
                          {
                            id: "exclusion" as const,
                            label: `Out of Scope (${exclusionItems.length})`,
                          },
                        ]
                      : []),
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      statusFilter === f.id
                        ? "bg-zinc-950 text-white shadow-2xs"
                        : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200/80 hover:text-zinc-950"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setShowAddForm(!showAddForm)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 shadow-2xs transition hover:border-zinc-950"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              )}
            </div>

            {showAddForm && !readOnly && (
              <form
                onSubmit={handleAddSubmit}
                className="space-y-2.5 rounded-xl border border-zinc-300 bg-zinc-50/80 p-3.5"
              >
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newStatus}
                    onChange={(e) =>
                      setNewStatus(e.target.value as RequirementStatus)
                    }
                    className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-zinc-950"
                  >
                    <option value="confirmed">Confirmed</option>
                    <option value="unclear">Unclear</option>
                    <option value="missing">Missing</option>
                  </select>
                  <select
                    value={newCat}
                    onChange={(e) =>
                      setNewCat(e.target.value as RequirementCategory)
                    }
                    className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-zinc-950"
                  >
                    <option value="deliverable">deliverable</option>
                    <option value="feature">feature</option>
                    <option value="constraint">constraint</option>
                    <option value="date">date</option>
                    <option value="budget">budget</option>
                    <option value="responsibility">responsibility</option>
                    <option value="content">content</option>
                    <option value="definition_of_done">definition of done</option>
                    <option value="exclusion">out of scope</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Title"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-zinc-950"
                />
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Details (optional)"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-zinc-950"
                />
                <input
                  type="text"
                  value={newQuote}
                  onChange={(e) => setNewQuote(e.target.value)}
                  placeholder="Quote from request (optional)"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-zinc-950"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="rounded-lg border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-zinc-950 px-3 py-1 text-xs font-semibold text-white hover:bg-zinc-800"
                  >
                    Add
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-5">
              {(statusFilter === "all" || statusFilter === "confirmed") &&
                renderGroup(
                  "Confirmed from Request",
                  confirmedItems,
                  <Check className="h-3.5 w-3.5 text-zinc-950" />
                )}
              {(statusFilter === "all" || statusFilter === "unclear") &&
                renderGroup(
                  "Unclear — Needs Clarification",
                  unclearItems,
                  <HelpCircle className="h-3.5 w-3.5 text-zinc-700" />
                )}
              {(statusFilter === "all" || statusFilter === "missing") &&
                renderGroup(
                  "Missing — Not Stated Yet",
                  missingItems,
                  <Minus className="h-3.5 w-3.5 text-zinc-400" />
                )}
              {(statusFilter === "all" || statusFilter === "exclusion") &&
                renderGroup(
                  "Confirmed Out of Scope",
                  exclusionItems,
                  <Check className="h-3.5 w-3.5 text-zinc-700" />
                )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3.5">
              <span className="text-xs text-zinc-400">
                Click any quote above to highlight it in the client message.
              </span>
              <div className="flex items-center gap-2">
                {openQuestionsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onChangeTab("questions")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-zinc-800"
                  >
                    Next: Ask Client ({openQuestionsCount})
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onChangeTab("brief")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-800 shadow-2xs transition hover:border-zinc-950"
                >
                  Open Brief <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "questions" && (
          <div className="space-y-4">
            <QuestionsPane
              versionId={version.id}
              questions={version.questions}
              readOnly={readOnly}
              onAnswerQuestion={onAnswerQuestion}
              onApplyClientReply={onApplyClientReply}
              onOpenBrief={() => onChangeTab("brief")}
            />
            <div className="flex items-center justify-between border-t border-zinc-100 pt-3.5">
              <button
                type="button"
                onClick={() => onChangeTab("review")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-2xs transition hover:border-zinc-950 hover:text-zinc-950"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Review
              </button>
              <button
                type="button"
                onClick={() => onChangeTab("brief")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-zinc-800"
              >
                Next: Edit Brief <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {activeTab === "brief" && (
          <div className="space-y-4">
            <EditableBriefPane
              version={version}
              readOnly={readOnly}
              onSaveBrief={onSaveBrief}
            />
            <div className="no-print flex items-center justify-between border-t border-zinc-100 pt-3.5">
              <button
                type="button"
                onClick={() => onChangeTab("questions")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-2xs transition hover:border-zinc-950 hover:text-zinc-950"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Questions
              </button>
              <button
                type="button"
                onClick={() => onChangeTab("dna")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-800 shadow-2xs transition hover:border-zinc-950"
              >
                Next: Compare Versions ({allVersions.length}){" "}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {activeTab === "dna" && (
          <div className="space-y-4">
            <ProjectDnaPane
              projectId={version.project_id}
              versions={allVersions}
              activeVersionId={version.id}
              onSelectVersion={onSelectVersion}
            />
            <div className="flex items-center justify-between border-t border-zinc-100 pt-3.5">
              <button
                type="button"
                onClick={() => onChangeTab("brief")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-2xs transition hover:border-zinc-950 hover:text-zinc-950"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Brief
              </button>
              <button
                type="button"
                onClick={() => onChangeTab("review")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-800 shadow-2xs transition hover:border-zinc-950"
              >
                Back to Review <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
