"use client";

import React from "react";
import { ArrowRight, Check, Clock, HelpCircle, Minus } from "lucide-react";
import type { AdvisoryEstimate, ReadinessScore } from "@/lib/types";

interface ReadinessBannerProps {
  projectType: string;
  readiness: ReadinessScore | null;
  advisoryEstimate?: AdvisoryEstimate | null;
  onJumpToQuestions?: () => void;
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
  projectType,
  readiness,
  advisoryEstimate,
  onJumpToQuestions,
}: ReadinessBannerProps) {
  if (!readiness) return null;

  const isReady = readiness.score >= 75 && readiness.confirmed_dimensions >= 5;
  const isMedium = readiness.score >= 45 && !isReady;

  const radius = 15;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (readiness.score / 100) * circumference;

  const missingCount = readiness.dimensions.filter(
    (d) => d.status !== "confirmed"
  ).length;

  return (
    <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex flex-wrap items-center gap-3">
        {/* Monochrome Radial Ring */}
        <div className="flex items-center gap-3">
          <div className="relative flex h-10 w-10 items-center justify-center">
            <svg className="h-10 w-10 -rotate-90" viewBox="0 0 38 38">
              <circle
                cx="19"
                cy="19"
                r={radius}
                fill="none"
                stroke="#e4e4e7"
                strokeWidth="3"
              />
              <circle
                cx="19"
                cy="19"
                r={radius}
                fill="none"
                stroke="#09090b"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={offset}
                className="transition-all duration-500"
              />
            </svg>
            <span className="font-mono-meta tabular-nums absolute text-[11px] font-bold text-zinc-950">
              {readiness.score}%
            </span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  isReady
                    ? "bg-zinc-950 text-white"
                    : isMedium
                    ? "border border-zinc-900 bg-white text-zinc-950"
                    : "border border-zinc-300 bg-zinc-100 text-zinc-900"
                }`}
              >
                {isReady
                  ? "Ready to Quote & Build"
                  : isMedium
                  ? "Almost Ready"
                  : "Clarify Before Quoting"}
              </span>
              <span className="text-xs font-medium text-zinc-600">
                {projectType}
              </span>
            </div>
            {advisoryEstimate && (
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-500">
                <Clock className="h-3 w-3 text-zinc-400" />
                <span className="font-mono-meta tabular-nums">
                  Advisory: {advisoryEstimate.estimated_hours_min}–
                  {advisoryEstimate.estimated_hours_max}h (
                  {advisoryEstimate.estimated_weeks_range})
                </span>
                <span className="text-zinc-300">/</span>
                <span>{advisoryEstimate.complexity_tier}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {readiness.dimensions.map((d) => {
          const isMissingOrUnclear = d.status !== "confirmed";
          const cls =
            d.status === "confirmed"
              ? "border-zinc-900 bg-zinc-950 text-white"
              : d.status === "unclear"
              ? "border-zinc-400 bg-white text-zinc-900 hover:bg-zinc-100"
              : "border-dashed border-zinc-300 bg-zinc-50 text-zinc-500 hover:border-zinc-900 hover:text-zinc-950";

          return (
            <button
              key={d.key}
              type="button"
              disabled={!isMissingOrUnclear || !onJumpToQuestions}
              onClick={() => {
                if (isMissingOrUnclear && onJumpToQuestions) {
                  onJumpToQuestions();
                }
              }}
              title={
                isMissingOrUnclear
                  ? "Click to resolve in Ask Client"
                  : "Confirmed"
              }
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${cls} disabled:cursor-default`}
            >
              {d.status === "confirmed" && <Check className="h-3 w-3" />}
              {d.status === "unclear" && <HelpCircle className="h-3 w-3" />}
              {d.status === "missing" && <Minus className="h-3 w-3" />}
              {SHORT_LABELS[d.key] || d.label}
            </button>
          );
        })}

        {missingCount > 0 && onJumpToQuestions && (
          <button
            type="button"
            onClick={onJumpToQuestions}
            className="ml-1 inline-flex items-center gap-1 rounded-md bg-zinc-950 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-zinc-800"
          >
            Resolve {missingCount} <ArrowRight className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}
