"use client";

import React, { useEffect, useState } from "react";
import { AlertOctagon, Check, Clock, GitCompare, Layers } from "lucide-react";
import { api } from "@/lib/api";
import type { AuditEventItem, BriefVersion, ScopeDiff } from "@/lib/types";

interface ProjectDnaPaneProps {
  projectId: string;
  versions: BriefVersion[];
  activeVersionId: string;
  onSelectVersion: (versionId: string) => void;
}

export function ProjectDnaPane({
  projectId,
  versions,
  activeVersionId,
  onSelectVersion,
}: ProjectDnaPaneProps) {
  const [baseId, setBaseId] = useState<string>("");
  const [compareId, setCompareId] = useState<string>("");
  const [diff, setDiff] = useState<ScopeDiff | null>(null);
  const [auditEvents, setAuditEvents] = useState<AuditEventItem[]>([]);
  const [showLog, setShowLog] = useState(false);

  useEffect(() => {
    if (versions.length >= 2) {
      setCompareId(versions[0].id);
      setBaseId(versions[1].id);
    }
    api
      .getAuditEvents(projectId)
      .then((res) => setAuditEvents(res.events))
      .catch(() => setAuditEvents([]));
  }, [projectId, versions]);

  useEffect(() => {
    if (!baseId || !compareId || baseId === compareId) {
      setDiff(null);
      return;
    }
    api
      .diffVersions(projectId, baseId, compareId)
      .then((res) => setDiff(res))
      .catch(() => setDiff(null));
  }, [projectId, baseId, compareId]);

  const badgeForChange = (t: string) => {
    switch (t) {
      case "scope_creep_risk":
        return "border-zinc-950 bg-zinc-950 text-white";
      case "added":
        return "border-zinc-900 bg-white text-zinc-950";
      case "modified":
        return "border-zinc-400 bg-zinc-50 text-zinc-900";
      default:
        return "border-dashed border-zinc-300 bg-zinc-50 text-zinc-600";
    }
  };

  return (
    <div className="space-y-4">
      {/* Versions */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-700">
          <Layers className="h-3.5 w-3.5 text-zinc-900" />
          Versions ({versions.length})
        </div>
        <div className="mt-2.5 space-y-1.5">
          {versions.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelectVersion(v.id)}
              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                v.id === activeVersionId
                  ? "border-zinc-950 bg-zinc-50"
                  : "border-zinc-200 hover:border-zinc-400"
              }`}
            >
              <span className="font-mono-meta font-semibold text-zinc-950">
                v{v.version_number}
              </span>
              {v.status === "approved" ? (
                <span className="inline-flex items-center gap-1 rounded bg-zinc-950 px-2 py-0.5 text-[10px] font-semibold text-white">
                  <Check className="h-3 w-3" /> Approved
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-zinc-700">
                  <Clock className="h-3 w-3" /> Draft
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Scope Changes */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-700">
          <GitCompare className="h-3.5 w-3.5 text-zinc-900" />
          Scope Changes
        </div>

        {versions.length < 2 ? (
          <p className="mt-2 text-xs text-zinc-500">
            Edit the request on the left and click “Analyze as New Version” to compare changes.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={baseId}
                onChange={(e) => setBaseId(e.target.value)}
                className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs outline-none focus:border-zinc-950"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    Base: v{v.version_number}
                  </option>
                ))}
              </select>
              <select
                value={compareId}
                onChange={(e) => setCompareId(e.target.value)}
                className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs outline-none focus:border-zinc-950"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    Compare: v{v.version_number}
                  </option>
                ))}
              </select>
            </div>

            {diff && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="rounded-lg border border-zinc-950 bg-zinc-950 p-2 text-white">
                    <div className="font-mono-meta tabular-nums text-sm font-bold">
                      {diff.scope_creep_risk_count}
                    </div>
                    <div className="text-[10px] font-medium text-zinc-300">
                      Creep
                    </div>
                  </div>
                  <div className="rounded-lg border border-zinc-200 bg-white p-2">
                    <div className="font-mono-meta tabular-nums text-sm font-bold text-zinc-950">
                      {diff.added_count}
                    </div>
                    <div className="text-[10px] font-medium text-zinc-600">
                      Added
                    </div>
                  </div>
                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2">
                    <div className="font-mono-meta tabular-nums text-sm font-bold text-zinc-900">
                      {diff.modified_count}
                    </div>
                    <div className="text-[10px] font-medium text-zinc-600">
                      Modified
                    </div>
                  </div>
                  <div className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-2">
                    <div className="font-mono-meta tabular-nums text-sm font-bold text-zinc-600">
                      {diff.removed_count}
                    </div>
                    <div className="text-[10px] font-medium text-zinc-500">
                      Removed
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {diff.changes.map((c, idx) => (
                    <div
                      key={idx}
                      className={`rounded-lg border px-3 py-2 text-xs ${badgeForChange(
                        c.change_type
                      )}`}
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span className="inline-flex items-center gap-1">
                          {c.change_type === "scope_creep_risk" && (
                            <AlertOctagon className="h-3.5 w-3.5" />
                          )}
                          {c.title}
                        </span>
                        <span className="font-mono-meta text-[10px] uppercase">
                          {c.change_type.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="mt-0.5 opacity-85">{c.details}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {auditEvents.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowLog(!showLog)}
            className="text-xs font-medium text-zinc-500 hover:text-zinc-950"
          >
            {showLog ? "Hide Activity Log" : `Activity Log (${auditEvents.length})`}
          </button>
          {showLog && (
            <div className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-3">
              {auditEvents.map((e) => (
                <div
                  key={e.id}
                  className="flex items-center justify-between text-[11px] text-zinc-700"
                >
                  <span>
                    <strong>{e.action.replace(/_/g, " ")}</strong> ({e.actor})
                  </span>
                  <span className="font-mono-meta text-zinc-400">
                    {new Date(e.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
