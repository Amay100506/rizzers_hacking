"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  CheckSquare,
  Copy,
  Download,
  ListChecks,
  Printer,
  Save,
  Square,
} from "lucide-react";
import { api } from "@/lib/api";
import type { BriefSectionData, BriefVersion, ChecklistItem } from "@/lib/types";

interface EditableBriefPaneProps {
  version: BriefVersion;
  readOnly: boolean;
  onSaveBrief: (
    briefData: BriefSectionData,
    checklist: ChecklistItem[]
  ) => Promise<void>;
}

function TbcBadge({ value }: { value: string }) {
  if (value.trim().toLowerCase() === "to be confirmed") {
    return (
      <span className="ml-2 inline-block rounded-md border border-dashed border-zinc-400 bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-zinc-800">
        To be confirmed
      </span>
    );
  }
  return null;
}

function fieldTone(value: string): string {
  return value.trim().toLowerCase() === "to be confirmed"
    ? "border-zinc-400 border-dashed bg-zinc-50 text-zinc-700 font-medium"
    : "border-zinc-200 bg-zinc-50/40 text-zinc-900 focus:bg-white";
}

export function EditableBriefPane({
  version,
  readOnly,
  onSaveBrief,
}: EditableBriefPaneProps) {
  const [brief, setBrief] = useState<BriefSectionData>(version.brief_data);
  const [checklist, setChecklist] = useState<ChecklistItem[]>(version.checklist);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedMode, setCopiedMode] = useState<string | null>(null);

  useEffect(() => {
    setBrief(version.brief_data);
    setChecklist(version.checklist);
    setDirty(false);
  }, [version]);

  const updateField = <K extends keyof BriefSectionData>(
    key: K,
    val: BriefSectionData[K]
  ) => {
    setBrief((prev) => ({ ...prev, [key]: val }));
    setDirty(true);
  };

  const updateListField = (
    key: "deliverables" | "features" | "constraints" | "out_of_scope",
    raw: string,
    allowEmpty = false
  ) => {
    const items = raw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    updateField(key, items.length > 0 ? items : allowEmpty ? [] : ["To be confirmed"]);
  };

  const toggleChecklistItem = async (id: string) => {
    if (readOnly) return;
    const next = checklist.map((c) =>
      c.id === id ? { ...c, checked: !c.checked } : c
    );
    setChecklist(next);
    await onSaveBrief(brief, next);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveBrief(brief, checklist);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  const exportFromBackend = async (
    format: "markdown" | "plain" | "qa_checklist",
    download = false
  ) => {
    if (dirty && !readOnly) {
      await onSaveBrief(brief, checklist);
      setDirty(false);
    }
    const res = await api.exportArtifact(version.id, format);
    if (download) {
      const blob = new Blob([res.content], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    await navigator.clipboard.writeText(res.content);
    setCopiedMode(format);
    setTimeout(() => setCopiedMode(null), 2000);
  };

  const estimate = version.pipeline_trace?.advisory_estimate;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/75 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => exportFromBackend("markdown")}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 shadow-2xs transition hover:border-zinc-950"
          >
            {copiedMode === "markdown" ? (
              <Check className="h-3.5 w-3.5 text-zinc-950" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedMode === "markdown" ? "Copied" : "Copy MD"}
          </button>
          <button
            type="button"
            onClick={() => exportFromBackend("plain")}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 shadow-2xs transition hover:border-zinc-950"
          >
            {copiedMode === "plain" ? (
              <Check className="h-3.5 w-3.5 text-zinc-950" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedMode === "plain" ? "Copied" : "Copy Text"}
          </button>
          <button
            type="button"
            onClick={() => exportFromBackend("qa_checklist")}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 shadow-2xs transition hover:border-zinc-950"
          >
            {copiedMode === "qa_checklist" ? (
              <Check className="h-3.5 w-3.5 text-zinc-950" />
            ) : (
              <ListChecks className="h-3.5 w-3.5" />
            )}
            {copiedMode === "qa_checklist" ? "Copied QA" : "Copy QA"}
          </button>
          <button
            type="button"
            onClick={() => exportFromBackend("markdown", true)}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 shadow-2xs transition hover:border-zinc-950"
          >
            <Download className="h-3.5 w-3.5" /> .md
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-950 bg-zinc-950 px-2.5 py-1 text-xs font-medium text-white shadow-2xs transition hover:bg-zinc-800"
          >
            <Printer className="h-3.5 w-3.5" /> PDF
          </button>
        </div>

        {!readOnly && (
          <button
            type="button"
            disabled={!dirty || saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-1 text-xs font-semibold text-white shadow-2xs transition hover:bg-zinc-800 disabled:opacity-35"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : dirty ? "Save Changes" : "Saved"}
          </button>
        )}
      </div>

      {/* Editable Brief Form */}
      <div className="no-print space-y-3.5 rounded-xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(9,9,11,0.02)]">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="flex min-h-[22px] items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Project Title
            </label>
            <input
              type="text"
              disabled={readOnly}
              value={brief.project_title}
              onChange={(e) => updateField("project_title", e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-200 bg-zinc-50/40 px-3 py-1.5 text-xs font-semibold text-zinc-950 outline-none transition focus:border-zinc-950 focus:bg-white disabled:bg-zinc-50"
            />
          </div>
          <div>
            <label className="flex min-h-[22px] items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Client
              <TbcBadge value={brief.client_name} />
            </label>
            <input
              type="text"
              disabled={readOnly}
              value={brief.client_name}
              onChange={(e) => updateField("client_name", e.target.value)}
              className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-xs outline-none transition focus:border-zinc-950 disabled:bg-zinc-50 ${fieldTone(
                brief.client_name
              )}`}
            />
          </div>
        </div>

        <div>
          <label className="flex min-h-[22px] items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
            Summary
          </label>
          <textarea
            rows={2}
            disabled={readOnly}
            value={brief.summary}
            onChange={(e) => updateField("summary", e.target.value)}
            className="mt-1 w-full rounded-lg border border-zinc-200 bg-zinc-50/40 px-3 py-1.5 text-xs leading-relaxed text-zinc-800 outline-none transition focus:border-zinc-950 focus:bg-white disabled:bg-zinc-50"
          />
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <div>
            <label className="flex min-h-[22px] items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Deliverables
              <TbcBadge value={brief.deliverables.join(", ")} />
            </label>
            <textarea
              rows={3}
              disabled={readOnly}
              value={brief.deliverables.join("\n")}
              onChange={(e) => updateListField("deliverables", e.target.value)}
              className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-xs leading-relaxed outline-none transition focus:border-zinc-950 disabled:bg-zinc-50 ${fieldTone(
                brief.deliverables.join(", ")
              )}`}
            />
          </div>
          <div>
            <label className="flex min-h-[22px] items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Features
              <TbcBadge value={brief.features.join(", ")} />
            </label>
            <textarea
              rows={3}
              disabled={readOnly}
              value={brief.features.join("\n")}
              onChange={(e) => updateListField("features", e.target.value)}
              className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-xs leading-relaxed outline-none transition focus:border-zinc-950 disabled:bg-zinc-50 ${fieldTone(
                brief.features.join(", ")
              )}`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <div>
            <label className="flex min-h-[22px] items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Timeline
              <TbcBadge value={brief.timeline_and_deadlines} />
            </label>
            <input
              type="text"
              disabled={readOnly}
              value={brief.timeline_and_deadlines}
              onChange={(e) =>
                updateField("timeline_and_deadlines", e.target.value)
              }
              className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-xs outline-none transition focus:border-zinc-950 disabled:bg-zinc-50 ${fieldTone(
                brief.timeline_and_deadlines
              )}`}
            />
          </div>
          <div>
            <label className="flex min-h-[22px] items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Budget
              <TbcBadge value={brief.budget_and_pricing} />
            </label>
            <input
              type="text"
              disabled={readOnly}
              value={brief.budget_and_pricing}
              onChange={(e) => updateField("budget_and_pricing", e.target.value)}
              className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-xs outline-none transition focus:border-zinc-950 disabled:bg-zinc-50 ${fieldTone(
                brief.budget_and_pricing
              )}`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <div>
            <label className="flex min-h-[22px] items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Ownership & Content
              <TbcBadge value={brief.responsibilities_and_content} />
            </label>
            <input
              type="text"
              disabled={readOnly}
              value={brief.responsibilities_and_content}
              onChange={(e) =>
                updateField("responsibilities_and_content", e.target.value)
              }
              className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-xs outline-none transition focus:border-zinc-950 disabled:bg-zinc-50 ${fieldTone(
                brief.responsibilities_and_content
              )}`}
            />
          </div>
          <div>
            <label className="flex min-h-[22px] items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Definition of Done
              <TbcBadge value={brief.definition_of_done} />
            </label>
            <input
              type="text"
              disabled={readOnly}
              value={brief.definition_of_done}
              onChange={(e) => updateField("definition_of_done", e.target.value)}
              className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-xs outline-none transition focus:border-zinc-950 disabled:bg-zinc-50 ${fieldTone(
                brief.definition_of_done
              )}`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <div>
            <label className="flex min-h-[22px] items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Tech & Constraints
              <TbcBadge value={brief.constraints.join(", ")} />
            </label>
            <textarea
              rows={2}
              disabled={readOnly}
              value={brief.constraints.join("\n")}
              onChange={(e) => updateListField("constraints", e.target.value)}
              className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-xs outline-none transition focus:border-zinc-950 disabled:bg-zinc-50 ${fieldTone(
                brief.constraints.join(", ")
              )}`}
            />
          </div>
          <div>
            <label className="flex min-h-[22px] items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Out of Scope
            </label>
            <textarea
              rows={2}
              disabled={readOnly}
              value={(brief.out_of_scope || []).join("\n")}
              onChange={(e) =>
                updateListField("out_of_scope", e.target.value, true)
              }
              placeholder="None stated"
              className="mt-1 w-full rounded-lg border border-zinc-200 bg-zinc-50/40 px-3 py-1.5 text-xs text-zinc-800 outline-none transition focus:border-zinc-950 focus:bg-white disabled:bg-zinc-50"
            />
          </div>
        </div>

        <div>
          <label className="flex min-h-[22px] items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
            Notes
          </label>
          <textarea
            rows={2}
            disabled={readOnly}
            value={brief.custom_notes}
            onChange={(e) => updateField("custom_notes", e.target.value)}
            placeholder="Optional notes..."
            className="mt-1 w-full rounded-lg border border-zinc-200 bg-zinc-50/40 px-3 py-1.5 text-xs text-zinc-800 outline-none transition focus:border-zinc-950 focus:bg-white disabled:bg-zinc-50"
          />
        </div>
      </div>

      {/* Advisory Effort Estimate */}
      {estimate && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-950 bg-gradient-to-r from-zinc-950 to-zinc-900 px-4 py-3.5 text-white shadow-sm">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono-meta text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-300">
                Advisory Effort Range
              </span>
              <span className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white">
                {estimate.complexity_tier}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-zinc-400">
              {estimate.disclaimer}
            </p>
          </div>
          <div className="text-right">
            <div className="font-mono-meta tabular-nums text-base font-bold text-white">
              {estimate.estimated_hours_min}–{estimate.estimated_hours_max} hrs
            </div>
            <div className="text-[11px] font-medium text-zinc-400">
              {estimate.estimated_weeks_range}
            </div>
          </div>
        </div>
      )}

      {/* Deliverables Checklist */}
      <div className="no-print rounded-xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(9,9,11,0.02)]">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-700">
          Checklist ({checklist.length})
        </h3>
        <div className="mt-3 space-y-2">
          {checklist.map((item) => (
            <div
              key={item.id}
              onClick={() => toggleChecklistItem(item.id)}
              className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-xs transition ${
                readOnly ? "cursor-default" : "cursor-pointer hover:border-zinc-950"
              } ${
                item.status === "confirmed"
                  ? "border-zinc-200 bg-white"
                  : "border-dashed border-zinc-300 bg-zinc-50/70"
              }`}
            >
              <div className="flex items-center gap-2.5">
                {item.checked ? (
                  <CheckSquare className="h-4 w-4 shrink-0 text-zinc-950" />
                ) : (
                  <Square className="h-4 w-4 shrink-0 text-zinc-400" />
                )}
                <span
                  className={
                    item.checked
                      ? "text-zinc-400 line-through"
                      : "font-medium text-zinc-950"
                  }
                >
                  {item.title}
                </span>
              </div>
              <span
                className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                  item.status === "confirmed"
                    ? "bg-zinc-950 text-white"
                    : "border border-dashed border-zinc-400 bg-white text-zinc-700"
                }`}
              >
                {item.status === "confirmed" ? "Confirmed" : "To be confirmed"}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Print-only executive brief layout */}
      <div className="print-only hidden space-y-4 p-4 text-black">
        <div className="border-b-2 border-black pb-3">
          <div className="font-mono-meta text-xs font-semibold uppercase tracking-wider text-zinc-600">
            ScopeForge AI — Project Brief (v{version.version_number})
          </div>
          <h1 className="mt-1 text-2xl font-bold">{brief.project_title}</h1>
          <p className="text-sm text-zinc-700">Client: {brief.client_name}</p>
        </div>
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
            Summary
          </h2>
          <p className="mt-1 text-sm">{brief.summary}</p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
              Deliverables
            </h2>
            <ul className="mt-1 list-disc pl-5 text-sm">
              {brief.deliverables.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
              Features
            </h2>
            <ul className="mt-1 list-disc pl-5 text-sm">
              {brief.features.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 border-t border-zinc-300 pt-3 text-sm">
          <div>
            <strong>Timeline:</strong> {brief.timeline_and_deadlines}
          </div>
          <div>
            <strong>Budget:</strong> {brief.budget_and_pricing}
          </div>
          <div>
            <strong>Ownership & Content:</strong>{" "}
            {brief.responsibilities_and_content}
          </div>
          <div>
            <strong>Definition of Done:</strong> {brief.definition_of_done}
          </div>
        </div>
        {brief.out_of_scope && brief.out_of_scope.length > 0 && (
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
              Out of Scope
            </h2>
            <ul className="mt-1 list-disc pl-5 text-sm">
              {brief.out_of_scope.map((o, i) => (
                <li key={i}>{o}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
