"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ClipboardList,
  FileText,
  GitBranch,
  HelpCircle,
  Lock,
  MessageCircleQuestion,
  Minus,
  Plus,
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
      <section className="flex min-h-[430px] flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center">
        <h3 className="text-base font-semibold tracking-tight text-zinc-950">
          How ScopeForge Works
        </h3>

        <div className="mt-5 grid w-full max-w-lg grid-cols-1 gap-3 text-left sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5">
            <div className="font-mono-meta text-xs font-bold text-zinc-950">
              01 / PASTE
            </div>
            <div className="mt-1 text-xs text-zinc-600">
              Drop in any messy client email or chat message.
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5">
            <div className="font-mono-meta text-xs font-bold text-zinc-950">
              02 / CHECK GAPS
            </div>
            <div className="mt-1 text-xs text-zinc-600">
              See what’s confirmed, vague, or missing.
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5">
            <div className="font-mono-meta text-xs font-bold text-zinc-950">
              03 / SEND BRIEF
            </div>
            <div className="mt-1 text-xs text-zinc-600">
              Ask client questions & export a clean brief.
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onRunQuickDemo}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Try 1-Click Live Demo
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
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-700">
          {icon}
          <span>
            {title} ({items.length})
          </span>
        </div>
        <div className="space-y-2">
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
      label: "1. What's Clear vs. Missing",
      icon: <ClipboardList className="h-3.5 w-3.5" />,
      badge: version.requirements.length,
    },
    {
      id: "questions",
      label: "2. Ask Client",
      icon: <MessageCircleQuestion className="h-3.5 w-3.5" />,
      badge: openQuestionsCount,
    },
    {
      id: "brief",
      label: "3. Editable Brief",
      icon: <FileText className="h-3.5 w-3.5" />,
    },
    {
      id: "dna",
      label: "Versions",
      icon: <GitBranch className="h-3.5 w-3.5" />,
      badge: allVersions.length,
    },
  ];

  return (
    <section className="flex flex-col rounded-xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      {/* Tabs */}
      <div className="no-print flex items-center justify-between overflow-x-auto border-b border-zinc-200 bg-zinc-50/70 px-3 pt-1.5">
        <div className="flex">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition ${
                  isActive
                    ? "border-zinc-950 text-zinc-950"
                    : "border-transparent text-zinc-500 hover:text-zinc-900"
                }`}
              >
                {tab.icon}
                {tab.label}
                {typeof tab.badge === "number" && (
                  <span
                    className={`font-mono-meta rounded-full px-1.5 py-0.5 text-[10px] ${
                      isActive
                        ? "bg-zinc-950 text-white"
                        : "bg-zinc-200 text-zinc-700"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {readOnly && (
          <span className="mr-2 inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-zinc-900">
            <Lock className="h-3.5 w-3.5" /> Approved
          </span>
        )}
      </div>

      {/* Tab Content */}
      <div className="p-4">
        {activeTab === "review" && (
          <div className="space-y-4">
            {version.conflicts.length > 0 && (
              <div className="space-y-1 rounded-xl border border-zinc-900 bg-zinc-950 p-3.5 text-white">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5 text-white" />
                  Conflicts Detected
                </div>
                {version.conflicts.map((c, idx) => (
                  <div key={idx} className="text-xs text-zinc-300">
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
                        ? "bg-zinc-950 text-white"
                        : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 hover:text-zinc-950"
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
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 hover:border-zinc-400"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              )}
            </div>

            {showAddForm && !readOnly && (
              <form
                onSubmit={handleAddSubmit}
                className="space-y-2 rounded-xl border border-zinc-300 bg-zinc-50 p-3"
              >
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newStatus}
                    onChange={(e) =>
                      setNewStatus(e.target.value as RequirementStatus)
                    }
                    className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs"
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
                    className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs"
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
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Details (optional)"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={newQuote}
                  onChange={(e) => setNewQuote(e.target.value)}
                  placeholder="Quote from request (optional)"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="rounded-lg border border-zinc-200 bg-white px-3 py-1 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-zinc-950 px-3 py-1 text-xs font-semibold text-white"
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

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
              <span className="text-xs text-zinc-500">
                Click any quote above to highlight it in the client message.
              </span>
              <div className="flex items-center gap-2">
                {openQuestionsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onChangeTab("questions")}
                    className="inline-flex items-center gap-1 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800"
                  >
                    Next: Ask Client ({openQuestionsCount}){" "}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onChangeTab("brief")}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 transition hover:border-zinc-400"
                >
                  Open Brief <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "questions" && (
          <QuestionsPane
            questions={version.questions}
            projectTitle={version.brief_data.project_title}
            confirmedItemsSummary={confirmedItems.map((r) => r.title)}
            readOnly={readOnly}
            onAnswerQuestion={onAnswerQuestion}
            onApplyClientReply={onApplyClientReply}
            onOpenBrief={() => onChangeTab("brief")}
          />
        )}

        {activeTab === "brief" && (
          <EditableBriefPane
            version={version}
            readOnly={readOnly}
            onSaveBrief={onSaveBrief}
          />
        )}

        {activeTab === "dna" && (
          <ProjectDnaPane
            projectId={version.project_id}
            versions={allVersions}
            activeVersionId={version.id}
            onSelectVersion={onSelectVersion}
          />
        )}
      </div>
    </section>
  );
}
