"use client";

import React, { useState } from "react";
import { Check, Cpu, Loader2, X, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import type { EngineStatus, EngineTestResponse, ProviderMode } from "@/lib/types";

interface EngineModalProps {
  open: boolean;
  onClose: () => void;
  engineStatus: EngineStatus | null;
  providerMode: ProviderMode;
  onChangeProviderMode: (mode: ProviderMode) => void;
  ollamaModelOverride: string;
  onChangeOllamaModel: (model: string) => void;
  openaiCompatBaseUrl: string;
  onChangeOpenaiCompatBaseUrl: (url: string) => void;
  openaiCompatApiKey: string;
  onChangeOpenaiCompatApiKey: (key: string) => void;
  openaiCompatModel: string;
  onChangeOpenaiCompatModel: (model: string) => void;
}

export function EngineModal({
  open,
  onClose,
  engineStatus,
  providerMode,
  onChangeProviderMode,
  ollamaModelOverride,
  onChangeOllamaModel,
  openaiCompatBaseUrl,
  onChangeOpenaiCompatBaseUrl,
  openaiCompatApiKey,
  onChangeOpenaiCompatApiKey,
  openaiCompatModel,
  onChangeOpenaiCompatModel,
}: EngineModalProps) {
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<EngineTestResponse | null>(null);

  if (!open) return null;

  const modes: { id: ProviderMode; title: string }[] = [
    { id: "auto", title: "Auto (Ollama / Cloud API / Local Rules)" },
    { id: "ollama", title: "Ollama (Local)" },
    { id: "openai_compat", title: "Open-Source Cloud API (Groq / OpenRouter / vLLM)" },
    { id: "deterministic", title: "Local Rules Only (Offline)" },
  ];

  const handleTestConnection = async (provider: "ollama" | "openai_compat") => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.testEngine({
        provider,
        ollama_model: ollamaModelOverride || engineStatus?.selected_ollama_model,
        openai_compat_base_url: openaiCompatBaseUrl,
        openai_compat_api_key: openaiCompatApiKey,
        openai_compat_model: openaiCompatModel,
      });
      setTestResult(res);
    } catch (err) {
      setTestResult({
        ok: false,
        provider,
        model: "",
        message: err instanceof Error ? err.message : "Test failed",
        latency_ms: 0,
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/65 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-[0_24px_60px_-15px_rgba(0,0,0,0.35)]">
        <div className="flex items-center justify-between border-b border-zinc-200/80 bg-zinc-50/50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-950 text-white">
              <Cpu className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-semibold tracking-tight text-zinc-950">
              AI Model Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-200/70 hover:text-zinc-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="space-y-2">
            {modes.map((m) => (
              <label
                key={m.id}
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition ${
                  providerMode === m.id
                    ? "border-zinc-950 bg-zinc-950 text-white shadow-xs"
                    : "border-zinc-200 text-zinc-800 hover:border-zinc-400 hover:bg-zinc-50"
                }`}
              >
                <input
                  type="radio"
                  name="providerMode"
                  checked={providerMode === m.id}
                  onChange={() => onChangeProviderMode(m.id)}
                  className="accent-zinc-950"
                />
                {m.title}
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5">
              <div className="flex items-center justify-between text-xs font-semibold text-zinc-800">
                <span>Ollama</span>
                {engineStatus?.ollama_reachable ? (
                  <Check className="h-3.5 w-3.5 text-zinc-950" />
                ) : (
                  <XCircle className="h-3.5 w-3.5 text-zinc-400" />
                )}
              </div>
              {engineStatus?.ollama_models && engineStatus.ollama_models.length > 0 ? (
                <select
                  value={ollamaModelOverride || engineStatus.selected_ollama_model}
                  onChange={(e) => onChangeOllamaModel(e.target.value)}
                  className="mt-2.5 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-zinc-950"
                >
                  {engineStatus.ollama_models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="mt-2 text-[11px] text-zinc-500">
                  Run <code className="rounded bg-zinc-200 px-1">ollama pull qwen2.5:3b</code>
                </p>
              )}
              <button
                type="button"
                disabled={testing}
                onClick={() => handleTestConnection("ollama")}
                className="mt-2.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-800 transition hover:border-zinc-950"
              >
                Test Ollama
              </button>
            </div>

            <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5">
              <div className="text-xs font-semibold text-zinc-800">
                Cloud API (Groq / OpenRouter)
              </div>
              <input
                type="text"
                value={openaiCompatBaseUrl}
                onChange={(e) => onChangeOpenaiCompatBaseUrl(e.target.value)}
                placeholder="Base URL"
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-[11px] outline-none focus:border-zinc-950"
              />
              <input
                type="password"
                value={openaiCompatApiKey}
                onChange={(e) => onChangeOpenaiCompatApiKey(e.target.value)}
                placeholder="API Key"
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-[11px] outline-none focus:border-zinc-950"
              />
              <input
                type="text"
                value={openaiCompatModel}
                onChange={(e) => onChangeOpenaiCompatModel(e.target.value)}
                placeholder="Model name"
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-[11px] outline-none focus:border-zinc-950"
              />
              <button
                type="button"
                disabled={testing}
                onClick={() => handleTestConnection("openai_compat")}
                className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-800 transition hover:border-zinc-950"
              >
                Test API
              </button>
            </div>
          </div>

          {testing && (
            <div className="flex items-center gap-2 text-xs text-zinc-600">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Testing...
            </div>
          )}

          {testResult && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                testResult.ok
                  ? "border-zinc-950 bg-zinc-950 text-white"
                  : "border-zinc-300 bg-zinc-100 text-zinc-900"
              }`}
            >
              {testResult.message}
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-zinc-200/80 bg-zinc-50/40 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-zinc-950 px-4 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-zinc-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
