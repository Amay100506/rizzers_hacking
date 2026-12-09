"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Briefcase,
  Eraser,
  Eye,
  FileEdit,
  FileText,
  Play,
  ShieldAlert,
  Upload,
  User,
} from "lucide-react";
import { api } from "@/lib/api";
import type { BriefVersion, SampleRequest, VagueTermFlag } from "@/lib/types";

interface RequestPaneProps {
  rawRequest: string;
  onChangeRawRequest: (val: string) => void;
  projectTitle: string;
  onChangeProjectTitle: (val: string) => void;
  clientName: string;
  onChangeClientName: (val: string) => void;
  samples: SampleRequest[];
  activeVersion: BriefVersion | null;
  activeProjectId: string | null;
  highlightedSpan: { start: number; end: number; label: string } | null;
  analyzing: boolean;
  onAnalyze: () => void;
  onLoadSample: (sample: SampleRequest) => void;
  onError?: (msg: string) => void;
}

interface TextSegment {
  text: string;
  kind: "normal" | "vague" | "evidence";
  tooltip?: string;
}

function buildAnnotatedSegments(
  text: string,
  vagueTerms: VagueTermFlag[],
  highlightedSpan: { start: number; end: number; label: string } | null
): TextSegment[] {
  if (!text) return [];
  const len = text.length;
  const charKind: Array<"normal" | "vague" | "evidence"> = new Array(len).fill("normal");
  const charTooltip: Array<string | undefined> = new Array(len).fill(undefined);

  for (const v of vagueTerms) {
    if (v.start_char !== null && v.end_char !== null) {
      const s = Math.max(0, v.start_char);
      const e = Math.min(len, v.end_char);
      for (let i = s; i < e; i++) {
        charKind[i] = "vague";
        charTooltip[i] = v.reason;
      }
    }
  }

  if (highlightedSpan) {
    const s = Math.max(0, highlightedSpan.start);
    const e = Math.min(len, highlightedSpan.end);
    for (let i = s; i < e; i++) {
      charKind[i] = "evidence";
      charTooltip[i] = highlightedSpan.label;
    }
  }

  const segments: TextSegment[] = [];
  let start = 0;
  for (let i = 1; i <= len; i++) {
    if (
      i === len ||
      charKind[i] !== charKind[start] ||
      charTooltip[i] !== charTooltip[start]
    ) {
      segments.push({
        text: text.slice(start, i),
        kind: charKind[start],
        tooltip: charTooltip[start],
      });
      start = i;
    }
  }
  return segments;
}

const SAMPLE_SHORT_LABELS: Record<string, string> = {
  "vague-ecommerce": "E-commerce (Vague)",
  "detailed-saas": "Booking Portal",
  "tricky-conflict-injection": "Conflicting Request",
};

export function RequestPane({
  rawRequest,
  onChangeRawRequest,
  projectTitle,
  onChangeProjectTitle,
  clientName,
  onChangeClientName,
  samples,
  activeVersion,
  activeProjectId,
  highlightedSpan,
  analyzing,
  onAnalyze,
  onLoadSample,
  onError,
}: RequestPaneProps) {
  const [viewMode, setViewMode] = useState<"edit" | "annotated">("edit");
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (highlightedSpan && activeVersion && rawRequest === activeVersion.raw_request) {
      setViewMode("annotated");
    }
  }, [highlightedSpan, activeVersion, rawRequest]);

  const effectiveMode =
    activeVersion && rawRequest === activeVersion.raw_request ? viewMode : "edit";

  const annotatedSegments = useMemo(() => {
    if (!activeVersion || rawRequest !== activeVersion.raw_request) return [];
    return buildAnnotatedSegments(
      activeVersion.raw_request,
      activeVersion.vague_terms,
      highlightedSpan
    );
  }, [activeVersion, rawRequest, highlightedSpan]);

  const injectionWarnings = activeVersion?.pipeline_trace?.injection_warnings || [];
  const wordCount = useMemo(
    () => (rawRequest.trim() ? rawRequest.trim().split(/\s+/).length : 0),
    [rawRequest]
  );

  const handleFileLoad = async (file: File) => {
    try {
      const parsed = await api.parseUpload(file);
      setViewMode("edit");
      onChangeRawRequest(parsed.raw_request);
      if (parsed.project_title && !projectTitle) {
        onChangeProjectTitle(parsed.project_title);
      }
      if (parsed.client_name && !clientName) {
        onChangeClientName(parsed.client_name);
      }
    } catch (err) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".pdf") || lower.endsWith(".docx")) {
        onError?.(
          err instanceof Error
            ? err.message
            : `Could not extract text from ${file.name}.`
        );
        return;
      }
      const text = await file.text();
      setViewMode("edit");
      onChangeRawRequest(text);
    }
  };

  return (
    <section
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleFileLoad(file);
      }}
      className={`no-print sf-card relative flex flex-col overflow-hidden rounded-2xl transition ${
        dragging ? "ring-2 ring-zinc-950" : ""
      }`}
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/90 backdrop-blur-xs">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-950 text-white shadow-md">
            <Upload className="h-5 w-5" />
          </div>
          <p className="mt-2.5 text-xs font-semibold text-zinc-950">
            Drop .pdf, .docx, .eml, .txt, or .md file
          </p>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 bg-zinc-50/40 px-3.5 py-2.5">
        <div className="flex shrink-0 items-center gap-1.5">
          <FileText className="h-3.5 w-3.5 shrink-0 text-zinc-700" />
          <h2 className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-zinc-900">
            Client Request
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.eml,.csv,.pdf,.docx,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileLoad(file);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Upload .pdf, .docx, .eml, .txt, or .md file"
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 shadow-2xs transition hover:border-zinc-950 hover:text-zinc-950"
          >
            <Upload className="h-3 w-3" />
            Upload
          </button>

          {activeVersion && rawRequest === activeVersion.raw_request && (
            <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-100/90 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode("edit")}
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium transition ${
                  effectiveMode === "edit"
                    ? "bg-white text-zinc-950 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                <FileEdit className="h-3 w-3" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => setViewMode("annotated")}
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium transition ${
                  effectiveMode === "annotated"
                    ? "bg-white text-zinc-950 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                <Eye className="h-3 w-3" />
                Highlights
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Quick Samples */}
      {samples.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-100 bg-zinc-50/50 px-4 py-2.5">
          <span className="mr-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Samples
          </span>
          {samples.map((s) => {
            const isSelected = rawRequest.trim() === s.raw_request.trim();
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setViewMode("edit");
                  onLoadSample(s);
                }}
                className={`rounded-md border px-2.5 py-0.5 text-[11px] font-medium transition ${
                  isSelected
                    ? "border-zinc-950 bg-zinc-950 text-white shadow-2xs"
                    : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-950 hover:text-zinc-950"
                }`}
              >
                {SAMPLE_SHORT_LABELS[s.id] || s.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Compact Project & Client Inputs */}
      <div className="grid grid-cols-1 gap-2.5 border-b border-zinc-100 px-4 py-3 sm:grid-cols-2">
        <div className="relative">
          <Briefcase className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-zinc-400" />
          <input
            type="text"
            value={projectTitle}
            onChange={(e) => onChangeProjectTitle(e.target.value)}
            placeholder="Project title (optional)"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50/60 py-1.5 pr-2.5 pl-8 text-xs font-medium text-zinc-950 placeholder-zinc-400 outline-none transition focus:border-zinc-950 focus:bg-white focus:ring-2 focus:ring-zinc-950/5"
          />
        </div>
        <div className="relative">
          <User className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-zinc-400" />
          <input
            type="text"
            value={clientName}
            onChange={(e) => onChangeClientName(e.target.value)}
            placeholder="Client name (optional)"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50/60 py-1.5 pr-2.5 pl-8 text-xs font-medium text-zinc-950 placeholder-zinc-400 outline-none transition focus:border-zinc-950 focus:bg-white focus:ring-2 focus:ring-zinc-950/5"
          />
        </div>
      </div>

      {/* Textarea or Highlighted Source */}
      <div className="flex-1 p-4">
        {injectionWarnings.length > 0 && (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-zinc-900 bg-zinc-950 px-3 py-2 text-xs font-medium text-white shadow-xs">
            <ShieldAlert className="h-4 w-4 shrink-0 text-white" />
            Prompt injection attempt isolated ({injectionWarnings.length}).
          </div>
        )}

        {effectiveMode === "annotated" && annotatedSegments.length > 0 ? (
          <div className="min-h-[270px] whitespace-pre-wrap rounded-xl border border-zinc-200 bg-zinc-50/60 p-4 text-[13px] leading-relaxed text-zinc-900 shadow-inner">
            {annotatedSegments.map((seg, idx) => {
              if (seg.kind === "evidence") {
                return (
                  <mark
                    key={idx}
                    title={seg.tooltip}
                    className="evidence-pulse rounded bg-zinc-950 px-1.5 py-0.5 font-medium text-white"
                  >
                    {seg.text}
                  </mark>
                );
              }
              if (seg.kind === "vague") {
                return (
                  <span
                    key={idx}
                    title={seg.tooltip}
                    className="cursor-help rounded bg-zinc-200/80 px-1 py-0.5 font-medium text-zinc-950 underline decoration-zinc-950 decoration-wavy underline-offset-4"
                  >
                    {seg.text}
                  </span>
                );
              }
              return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
            })}
          </div>
        ) : (
          <textarea
            value={rawRequest}
            onChange={(e) => onChangeRawRequest(e.target.value)}
            onKeyDown={(e) => {
              if (
                (e.ctrlKey || e.metaKey) &&
                e.key === "Enter" &&
                rawRequest.trim().length >= 5 &&
                !analyzing
              ) {
                e.preventDefault();
                onAnalyze();
              }
            }}
            rows={12}
            placeholder="Paste client email, chat message, or drop a file..."
            className="w-full resize-y rounded-xl border border-zinc-200 bg-zinc-50/40 p-3.5 text-[13px] leading-relaxed text-zinc-950 placeholder-zinc-400 outline-none transition focus:border-zinc-950 focus:bg-white focus:ring-2 focus:ring-zinc-950/5"
          />
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between gap-2 border-t border-zinc-200/80 bg-zinc-50/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="font-mono-meta tabular-nums text-[11px] text-zinc-400">
            {wordCount} {wordCount === 1 ? "word" : "words"}
          </span>
          {rawRequest.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setViewMode("edit");
                onChangeRawRequest("");
              }}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-950"
            >
              <Eraser className="h-3 w-3" /> Clear
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={analyzing || rawRequest.trim().length < 5}
          onClick={onAnalyze}
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-zinc-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          {analyzing
            ? "Analyzing..."
            : activeProjectId
            ? "Analyze as New Version"
            : "Analyze Request"}
        </button>
      </div>
    </section>
  );
}
