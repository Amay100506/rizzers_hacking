"use client";

import React from "react";
import { ArrowRight, Check, Clock, HelpCircle, Minus } from "lucide-react";
import type { AdvisoryEstimate, BriefVersion, ReadinessScore } from "@/lib/types";

interface ReadinessBannerProps {
  version: BriefVersion;
  projectType: string;
  readiness: ReadinessScore | null;
  advisoryEstimate?: AdvisoryEstimate | null;
  onJumpToQuestions?: () => void;
  onSelectDimension?: (status: "confirmed" | "unclear" | "missing") => void;
}

const SHORT_LABELS: Record<string, string> = {
  deliverable: "Deliverables",
  feature: "Features",
  date: "Timeline",
  budget: "Budget",
  content: "Content",
  responsibility: "Ownership",
  definition_of_done: "Done Criteria",
};

export function ReadinessBanner({
  version,
  projectType,
  readiness,
  advisoryEstimate,
  onJumpToQuestions,
  onSelectDimension,
}: ReadinessBannerProps) {
  if (!readiness) return null;

  const isReady = readiness.score >= 75 && readiness.confirmed_dimensions >= 5;
  const isMedium = readiness.score >= 45 && !isReady;

  const confirmedCount = version.requirements.filter(
    (r) => r.status === "confirmed" && r.category !== "exclusion"
  ).length;
  const unclearCount = version.requirements.filter((r) => r.status === "unclear").length;
  const missingCount = version.requirements.filter((r) => r.status === "missing").length;
  const totalReqCount = Math.max(1, confirmedCount + unclearCount + missingCount);
  const openQuestions = version.questions.filter((q) => !q.is_resolved).length;
  const unresolvedDims = readiness.dimensions.filter((d) => d.status !== "confirmed").length;

  const radius = 17;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (Math.min(100, Math.max(0, readiness.score)) / 100) * circumference;

  return (
    <div className="no-print sf-card mb-6 overflow-hidden rounded-2xl">
      {/* 4-Column Executive Telemetry Strip */}
      <div className="grid grid-cols-2 divide-y divide-zinc-200/80 md:grid-cols-4 md:divide-x md:divide-y-0">
        {/* Column 1: Radial Clarity Gauge */}
        <div className="flex items-center gap-3.5 p-4">
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
            <svg className="h-11 w-11 -rotate-90" viewBox="0 0 42 42">
              <circle
                cx="21"
                cy="21"
                r={radius}
                fill="none"
                stroke="#e4e4e7"
                strokeWidth="3.5"
              />
              <circle
                cx="21"
                cy="21"
                r={radius}
                fill="none"
                stroke="#09090b"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-500 ease-out"
              />
            </svg>
            <span className="font-mono-meta tabular-nums absolute text-[11px] font-bold text-zinc-950">
              {readiness.score}
            </span>
          </div>

          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
              Scope Clarity
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  isReady
                    ? "bg-zinc-950 text-white"
                    : isMedium
                    ? "border border-zinc-900 bg-white text-zinc-950"
                    : "border border-zinc-200 bg-zinc-100 text-zinc-800"
                }`}
              >
                {isReady
                  ? "Ready to Quote"
                  : isMedium
                  ? "Almost Ready"
                  : "Clarify First"}
              </span>
            </div>
          </div>
        </div>

        {/* Column 2: Evidence Coverage Bar */}
        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
              Evidence Coverage
            </span>
          </div>
          <div className="mt-2.5 flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
            <div
              className="bg-zinc-950 transition-all duration-300"
              style={{ width: `${(confirmedCount / totalReqCount) * 100}%` }}
            />
            <div
              className="bg-zinc-400 transition-all duration-300"
              style={{ width: `${(unclearCount / totalReqCount) * 100}%` }}
            />
          </div>
          <div className="font-mono-meta tabular-nums mt-2 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[10px] font-semibold text-zinc-900">
            <span className="whitespace-nowrap">{confirmedCount} Confirmed</span>
            <span className="text-zinc-300">·</span>
            <span className="whitespace-nowrap text-zinc-600">{unclearCount} Unclear</span>
            <span className="text-zinc-300">·</span>
            <span className="whitespace-nowrap text-zinc-400">{missingCount} Missing</span>
          </div>
          <div className="mt-1 truncate text-[10.5px] font-medium text-zinc-500" title={projectType}>
            {projectType}
          </div>
        </div>

        {/* Column 3: Client Blockers */}
        <div className="flex flex-col justify-between p-4">
          <div className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
            Client Blockers
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="font-mono-meta tabular-nums text-lg font-bold tracking-tight text-zinc-950">
                {openQuestions}
              </span>
              <span className="text-[11px] font-medium text-zinc-500">
                Open Question{openQuestions === 1 ? "" : "s"}
              </span>
            </div>
            {unresolvedDims > 0 && onJumpToQuestions && (
              <button
                type="button"
                onClick={onJumpToQuestions}
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-zinc-950 px-2.5 py-1 text-[11px] font-semibold text-white shadow-2xs transition hover:bg-zinc-800 active:scale-[0.98]"
              >
                Resolve <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* Column 4: Advisory Effort */}
        <div className="flex flex-col justify-between p-4">
          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
            Advisory Effort
          </div>
          {advisoryEstimate ? (
            <div className="mt-1">
              <div className="font-mono-meta tabular-nums text-base font-bold tracking-tight text-zinc-950">
                {advisoryEstimate.estimated_hours_min}–
                {advisoryEstimate.estimated_hours_max} hrs
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-500">
                <Clock className="h-3 w-3 text-zinc-400" />
                <span>
                  {advisoryEstimate.estimated_weeks_range} ·{" "}
                  {advisoryEstimate.complexity_tier}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-1 text-xs text-zinc-400">—</div>
          )}
        </div>
      </div>

      {/* 7-Dimension Clarity Matrix */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-200/80 bg-zinc-50/75 px-4 py-2.5">
        <span className="mr-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
          Dimensions
        </span>
        {readiness.dimensions.map((d) => {
          const isMissingOrUnclear = d.status !== "confirmed";
          const cls =
            d.status === "confirmed"
              ? "border-zinc-950 bg-zinc-950 text-white hover:bg-zinc-800 shadow-2xs"
              : d.status === "unclear"
              ? "border-zinc-900 bg-white text-zinc-950 hover:bg-zinc-100"
              : "border-dashed border-zinc-300 bg-white text-zinc-500 hover:border-zinc-950 hover:text-zinc-950";

          return (
            <button
              key={d.key}
              type="button"
              title={
                isMissingOrUnclear
                  ? `Resolve ${SHORT_LABELS[d.key] || d.label} in Questions`
                  : `Inspect confirmed ${SHORT_LABELS[d.key] || d.label} in Review`
              }
              onClick={() => {
                if (onSelectDimension) {
                  onSelectDimension(d.status);
                } else if (isMissingOrUnclear && onJumpToQuestions) {
                  onJumpToQuestions();
                }
              }}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-0.5 text-[11px] font-medium transition ${cls}`}
            >
              {d.status === "confirmed" && <Check className="h-3 w-3" />}
              {d.status === "unclear" && <HelpCircle className="h-3 w-3" />}
              {d.status === "missing" && <Minus className="h-3 w-3" />}
              {SHORT_LABELS[d.key] || d.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
