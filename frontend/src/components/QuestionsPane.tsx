"use client";

import React, { useState } from "react";
import { ArrowRight, Check, Copy, Mail, MessageSquarePlus, Send } from "lucide-react";
import { api } from "@/lib/api";
import type { ClarificationQuestion } from "@/lib/types";

interface QuestionsPaneProps {
  versionId: string;
  questions: ClarificationQuestion[];
  readOnly: boolean;
  onAnswerQuestion: (
    questionId: string,
    clientAnswer: string
  ) => Promise<void>;
  onApplyClientReply?: (replyText: string) => Promise<void>;
  onOpenBrief?: () => void;
}

const PRIORITY_STYLE = {
  high: "border-zinc-950 bg-zinc-950 text-white",
  medium: "border-zinc-900 bg-white text-zinc-950",
  low: "border-zinc-300 bg-zinc-100 text-zinc-700",
};

export function QuestionsPane({
  versionId,
  questions,
  readOnly,
  onAnswerQuestion,
  onApplyClientReply,
  onOpenBrief,
}: QuestionsPaneProps) {
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<"email" | "chat" | null>(null);
  const [emailTone, setEmailTone] = useState<"friendly" | "formal">("friendly");
  const [showReplyBox, setShowReplyBox] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [applyingReply, setApplyingReply] = useState(false);

  const unresolved = questions.filter((q) => !q.is_resolved);

  const copyFromBackend = async (format: "email" | "chat") => {
    const res = await api.exportArtifact(
      versionId,
      format === "email" ? "client_email" : "client_chat",
      emailTone
    );
    await navigator.clipboard.writeText(res.content);
    setCopiedType(format);
    setTimeout(() => setCopiedType(null), 2000);
  };

  const submitAnswer = async (qId: string) => {
    const val = (draftAnswers[qId] ?? "").trim();
    if (!val) return;
    setSavingId(qId);
    try {
      await onAnswerQuestion(qId, val);
    } finally {
      setSavingId(null);
    }
  };

  const handleApplyReply = async () => {
    if (!onApplyClientReply || replyText.trim().length < 3) return;
    setApplyingReply(true);
    try {
      await onApplyClientReply(replyText.trim());
      setReplyText("");
      setShowReplyBox(false);
    } finally {
      setApplyingReply(false);
    }
  };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/75 px-3.5 py-2.5">
        <span className="font-mono-meta text-xs font-semibold text-zinc-700">
          {unresolved.length} open / {questions.length} total
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {!readOnly && onApplyClientReply && unresolved.length > 0 && (
            <button
              type="button"
              onClick={() => setShowReplyBox(!showReplyBox)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-900 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-950 shadow-2xs transition hover:bg-zinc-100"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              Paste Client Reply
            </button>
          )}
          <select
            aria-label="Tone"
            value={emailTone}
            onChange={(e) => setEmailTone(e.target.value as "friendly" | "formal")}
            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 outline-none focus:border-zinc-950"
          >
            <option value="friendly">Friendly</option>
            <option value="formal">Formal</option>
          </select>
          <button
            type="button"
            onClick={() => copyFromBackend("email")}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 shadow-2xs transition hover:border-zinc-950"
          >
            {copiedType === "email" ? (
              <Check className="h-3.5 w-3.5 text-zinc-950" />
            ) : (
              <Mail className="h-3.5 w-3.5" />
            )}
            {copiedType === "email" ? "Copied" : "Copy Email"}
          </button>
          <button
            type="button"
            onClick={() => copyFromBackend("chat")}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 shadow-2xs transition hover:border-zinc-950"
          >
            {copiedType === "chat" ? (
              <Check className="h-3.5 w-3.5 text-zinc-950" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedType === "chat" ? "Copied" : "Copy Chat"}
          </button>
          {onOpenBrief && (
            <button
              type="button"
              onClick={onOpenBrief}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-950 px-3 py-1 text-xs font-semibold text-white shadow-2xs transition hover:bg-zinc-800"
            >
              View Brief <ArrowRight className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {showReplyBox && !readOnly && (
        <div className="space-y-2.5 rounded-xl border border-zinc-900 bg-zinc-50 p-3.5 shadow-sm">
          <textarea
            rows={3}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Paste client reply email or message..."
            className="w-full rounded-lg border border-zinc-300 bg-white p-2.5 text-xs text-zinc-950 outline-none focus:border-zinc-950"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowReplyBox(false)}
              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={applyingReply || replyText.trim().length < 3}
              onClick={handleApplyReply}
              className="rounded-lg bg-zinc-950 px-3 py-1 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-40"
            >
              {applyingReply ? "Resolving..." : "Auto-Resolve Answers"}
            </button>
          </div>
        </div>
      )}

      {questions.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-5 text-center text-xs font-medium text-zinc-700">
          All project details confirmed.
        </div>
      ) : (
        <div className="space-y-3">
          {questions.map((q, idx) => (
            <div
              key={q.id}
              className={`rounded-xl border p-4 transition ${
                q.is_resolved
                  ? "border-zinc-200 bg-zinc-50/60"
                  : "border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(9,9,11,0.02)] hover:border-zinc-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono-meta flex h-5 w-5 items-center justify-center rounded bg-zinc-100 text-[10px] font-bold text-zinc-700">
                    {idx + 1}
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      PRIORITY_STYLE[q.priority]
                    }`}
                  >
                    {q.priority}
                  </span>
                </div>
                {q.is_resolved && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-zinc-950 px-2 py-0.5 text-[10px] font-semibold text-white">
                    <Check className="h-3 w-3" /> Resolved
                  </span>
                )}
              </div>

              <p className="mt-2 text-[13.5px] font-semibold tracking-tight text-zinc-950">
                {q.question}
              </p>

              {!readOnly &&
                !q.is_resolved &&
                q.suggested_answers &&
                q.suggested_answers.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {q.suggested_answers.map((opt, oi) => {
                      const picked = (draftAnswers[q.id] ?? "") === opt;
                      return (
                        <button
                          key={oi}
                          type="button"
                          onClick={() =>
                            setDraftAnswers((prev) => ({ ...prev, [q.id]: opt }))
                          }
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                            picked
                              ? "border-zinc-950 bg-zinc-950 text-white"
                              : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-950 hover:bg-white hover:text-zinc-950"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

              {q.client_answer && (
                <div className="mt-2.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900">
                  <strong>Answer:</strong> {q.client_answer}
                </div>
              )}

              {!readOnly && (
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={draftAnswers[q.id] ?? q.client_answer ?? ""}
                    onChange={(e) =>
                      setDraftAnswers((prev) => ({
                        ...prev,
                        [q.id]: e.target.value,
                      }))
                    }
                    placeholder="Type or click an answer above..."
                    className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-1.5 text-xs text-zinc-950 outline-none transition focus:border-zinc-950 focus:bg-white focus:ring-2 focus:ring-zinc-950/5"
                  />
                  <button
                    type="button"
                    disabled={savingId === q.id}
                    onClick={() => submitAnswer(q.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-zinc-800 disabled:opacity-40"
                  >
                    <Send className="h-3 w-3" />
                    {savingId === q.id ? "..." : "Apply"}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
