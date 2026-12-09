"use client";

import React, { useState } from "react";
import {
  ArrowUpRight,
  Check,
  Edit3,
  HelpCircle,
  Minus,
  Quote,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import type {
  RequirementCategory,
  RequirementItem,
  RequirementStatus,
} from "@/lib/types";

interface RequirementCardProps {
  item: RequirementItem;
  readOnly: boolean;
  onHighlightEvidence: (start: number, end: number, label: string) => void;
  onUpdate: (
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
  onDelete: (reqId: string) => Promise<void>;
}

const STATUS_STYLES: Record<
  RequirementStatus,
  { badge: string; border: string; label: string }
> = {
  confirmed: {
    badge: "bg-zinc-950 text-white border-zinc-950",
    border: "border-l-[3px] border-l-zinc-950",
    label: "Confirmed",
  },
  unclear: {
    badge: "bg-white text-zinc-950 border-zinc-900",
    border: "border-l-[3px] border-l-zinc-400",
    label: "Unclear",
  },
  missing: {
    badge: "bg-zinc-100 text-zinc-600 border-zinc-300 border-dashed",
    border: "border-l-[3px] border-l-zinc-200",
    label: "Missing",
  },
};

const CATEGORIES: RequirementCategory[] = [
  "deliverable",
  "feature",
  "constraint",
  "date",
  "budget",
  "responsibility",
  "content",
  "definition_of_done",
  "exclusion",
  "goal",
];

export function RequirementCard({
  item,
  readOnly,
  onHighlightEvidence,
  onUpdate,
  onDelete,
}: RequirementCardProps) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [description, setDescription] = useState(item.description);
  const [status, setStatus] = useState<RequirementStatus>(item.status);
  const [category, setCategory] = useState<RequirementCategory>(item.category);
  const [evidenceQuote, setEvidenceQuote] = useState(item.evidence_quote || "");
  const [resolvedAnswer, setResolvedAnswer] = useState(item.resolved_answer || "");
  const [saving, setSaving] = useState(false);

  const style = STATUS_STYLES[item.status];

  const openEditor = () => {
    setTitle(item.title);
    setDescription(item.description);
    setStatus(item.status);
    setCategory(item.category);
    setEvidenceQuote(item.evidence_quote || "");
    setResolvedAnswer(item.resolved_answer || "");
    setEditing(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onUpdate(item.id, {
        title,
        description,
        status,
        category,
        evidence_quote: evidenceQuote.trim() || null,
        resolved_answer: resolvedAnswer.trim() || null,
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`group rounded-xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(9,9,11,0.02)] transition duration-150 hover:border-zinc-300 hover:shadow-[0_4px_14px_-6px_rgba(9,9,11,0.09)] ${style.border}`}
    >
      {editing ? (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as RequirementStatus)}
              className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs outline-none focus:border-zinc-950"
            >
              <option value="confirmed">Confirmed</option>
              <option value="unclear">Unclear</option>
              <option value="missing">Missing</option>
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as RequirementCategory)}
              className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs outline-none focus:border-zinc-950"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-zinc-950"
          />
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs outline-none focus:border-zinc-950"
          />
          <input
            type="text"
            value={evidenceQuote}
            onChange={(e) => setEvidenceQuote(e.target.value)}
            placeholder="Exact quote from request"
            className="w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs outline-none focus:border-zinc-950"
          />
          <input
            type="text"
            value={resolvedAnswer}
            onChange={(e) => setResolvedAnswer(e.target.value)}
            placeholder="Confirmed answer (optional)"
            className="w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs outline-none focus:border-zinc-950"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs text-zinc-600 hover:bg-zinc-50"
            >
              <X className="h-3.5 w-3.5" /> Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-950 px-3 py-1 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              <Save className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${style.badge}`}
              >
                {item.status === "confirmed" && <Check className="h-3 w-3" />}
                {item.status === "unclear" && <HelpCircle className="h-3 w-3" />}
                {item.status === "missing" && <Minus className="h-3 w-3" />}
                {style.label}
              </span>
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium capitalize ${
                  item.category === "exclusion"
                    ? "bg-zinc-200 text-zinc-900"
                    : "bg-zinc-100 text-zinc-600"
                }`}
              >
                {item.category === "exclusion"
                  ? "Out of Scope"
                  : item.category.replace(/_/g, " ")}
              </span>
              {item.evidence_verified && (
                <span
                  title="Verified verbatim in original request"
                  className="inline-flex items-center gap-1 rounded-md bg-zinc-50 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 ring-1 ring-zinc-200/80"
                >
                  <ShieldCheck className="h-3 w-3 text-zinc-950" />
                  Verified
                </span>
              )}
            </div>

            {!readOnly && (
              <div className="flex items-center gap-1 opacity-75 transition group-hover:opacity-100">
                <button
                  type="button"
                  onClick={openEditor}
                  title="Edit"
                  className="rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-950"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  title="Delete"
                  className="rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-950"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <h4 className="mt-2.5 text-[13.5px] font-semibold tracking-tight text-zinc-950">
            {item.title}
          </h4>
          {item.description && (
            <p className="mt-1 text-xs leading-relaxed text-zinc-600">
              {item.description}
            </p>
          )}

          {item.resolved_answer && (
            <div className="mt-2.5 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs text-zinc-900">
              <strong>Answer:</strong> {item.resolved_answer}
            </div>
          )}

          {item.downgraded_reason && (
            <div className="mt-2.5 rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-2 text-[11px] text-zinc-800">
              {item.downgraded_reason}
            </div>
          )}

          {item.evidence_quote && (
            <button
              type="button"
              onClick={() => {
                if (item.evidence_start !== null && item.evidence_end !== null) {
                  onHighlightEvidence(item.evidence_start, item.evidence_end, item.title);
                }
              }}
              className="group/quote mt-2.5 flex w-full items-start justify-between gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 text-left text-[11px] text-zinc-700 transition hover:border-zinc-950 hover:bg-zinc-100/80"
            >
              <span className="flex items-start gap-1.5">
                <Quote className="mt-0.5 h-3 w-3 shrink-0 text-zinc-400 group-hover/quote:text-zinc-950" />
                <span className="line-clamp-2 italic">“{item.evidence_quote}”</span>
              </span>
              <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400 transition group-hover/quote:text-zinc-950" />
            </button>
          )}
        </>
      )}
    </div>
  );
}
