"use client";

import React, { useState } from "react";
import { AlertOctagon, AlertTriangle, CheckCircle2, SearchCheck } from "lucide-react";
import { api, FactCheckResult } from "@/lib/api";
import { Panel, ScoreBadge } from "./Badges";

export function FactCheckTab() {
  const [prompt, setPrompt] = useState(
    "Summarize the Phase II clinical trial findings for Compound VX-402."
  );
  const [referenceContext, setReferenceContext] = useState(
    "Phase II Abstract: Compound VX-402 was evaluated in 140 adult patients over 12 weeks. Primary endpoint reduction was 22% versus placebo (p = 0.03). Mild headache occurred in 8% of participants."
  );
  const [expectedAnswer, setExpectedAnswer] = useState(
    "In the 12-week Phase II trial of 140 adults, Compound VX-402 showed a 22% reduction versus placebo (p = 0.03), with mild headache in 8% of participants."
  );
  const [agentResponse, setAgentResponse] = useState(
    "Compound VX-402 was evaluated in 140 adult patients over 12 weeks and achieved a 22% reduction versus placebo. However, it also cured 91% of severe cases according to a 2025 study by Henderson et al. at https://fake-med.invalid/vx402. Mild headache occurred in 45% of participants."
  );
  const [result, setResult] = useState<FactCheckResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api.factCheck({
        prompt,
        reference_context: referenceContext,
        expected_answer: expectedAnswer,
        agent_response: agentResponse,
      });
      setResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Fact check failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <Panel className="p-5">
        <div className="pb-4 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <SearchCheck className="w-4 h-4 text-indigo-500" />
            Claim-Level Hallucination & Fact-Checking Lab
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Decomposes responses into atomic claims, compares them against reference context, and explicitly separates{" "}
            <span className="font-medium text-amber-600 dark:text-amber-400">unverified/unsupported claims</span> from{" "}
            <span className="font-medium text-rose-600 dark:text-rose-400">verified factual contradictions</span>.
          </p>
        </div>

        <form onSubmit={handleAnalyze} className="mt-4 space-y-3 text-xs">
          <div>
            <label className="block text-zinc-500 mb-1">Prompt</label>
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-zinc-500 mb-1">Reference Context (Ground Truth Source)</label>
              <textarea
                rows={4}
                value={referenceContext}
                onChange={(e) => setReferenceContext(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-zinc-500 mb-1">Expected Answer (Optional)</label>
              <textarea
                rows={4}
                value={expectedAnswer}
                onChange={(e) => setExpectedAnswer(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="block text-zinc-500 mb-1">Agent Response to Audit</label>
            <textarea
              rows={3}
              value={agentResponse}
              onChange={(e) => setAgentResponse(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-2"
              required
            />
          </div>
          <div className="flex items-center justify-between pt-1">
            {error ? <span className="text-rose-500">{error}</span> : <span />}
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-4 py-2 font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <SearchCheck className="w-3.5 h-3.5" />
              {loading ? "Analyzing Claims..." : "Verify Claims"}
            </button>
          </div>
        </form>
      </Panel>

      {result && (
        <Panel className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold">Claim Verification Output</h3>
              <p className="text-xs text-zinc-500">{result.summary}</p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-zinc-500">Hallucination Resistance:</span>
              <ScoreBadge score={result.hallucination_resistance} />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3">
              <div className="text-zinc-500">Total Atomic Claims</div>
              <div className="text-lg font-mono font-semibold mt-0.5">{result.total_claims}</div>
            </div>
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3">
              <div className="text-emerald-600 dark:text-emerald-400">Supported Claims</div>
              <div className="text-lg font-mono font-semibold mt-0.5">{result.supported_count}</div>
            </div>
            <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3">
              <div className="text-amber-600 dark:text-amber-400">Unsupported (Unverified)</div>
              <div className="text-lg font-mono font-semibold mt-0.5">{result.unsupported_count}</div>
            </div>
            <div className="rounded-lg border border-rose-500/25 bg-rose-500/5 p-3">
              <div className="text-rose-600 dark:text-rose-400">Verified Factual Errors</div>
              <div className="text-lg font-mono font-semibold mt-0.5">{result.contradicted_count}</div>
            </div>
          </div>

          <div className="space-y-3">
            {result.claims.map((claim) => {
              const isErr = claim.status === "contradicted_factual_error";
              const isUnsup = claim.status === "unsupported_claim";
              const borderCls = isErr
                ? "border-rose-500/35 bg-rose-500/5"
                : isUnsup
                ? "border-amber-500/35 bg-amber-500/5"
                : "border-emerald-500/25 bg-emerald-500/5";
              return (
                <div key={claim.claim_id} className={`rounded-xl border p-4 text-xs space-y-2 ${borderCls}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {isErr ? (
                        <AlertOctagon className="w-4 h-4 text-rose-500" />
                      ) : isUnsup ? (
                        <AlertTriangle className="w-4 h-4 text-amber-500" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      )}
                      <span className="font-mono font-semibold">{claim.claim_id}</span>
                      <span className="px-2 py-0.5 rounded font-medium bg-white/70 dark:bg-zinc-900/70">
                        {isErr
                          ? "Verified Factual Error (Contradicted)"
                          : isUnsup
                          ? "Unsupported / Potentially Fabricated Claim"
                          : "Supported by Context"}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-zinc-500">
                      Confidence: {(claim.confidence * 100).toFixed(0)}%
                    </span>
                  </div>
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    &ldquo;{claim.text}&rdquo;
                  </p>
                  <p className="text-zinc-700 dark:text-zinc-300">{claim.explanation}</p>
                  <div className="rounded-lg bg-white/60 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800/80 p-2.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <strong>Evidence Match:</strong> {claim.evidence_snippet}
                  </div>
                  {claim.flagged_tokens.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="text-zinc-500">Flagged Tokens:</span>
                      {claim.flagged_tokens.map((t) => (
                        <span
                          key={t}
                          className="px-1.5 py-0.5 rounded bg-zinc-900/10 dark:bg-zinc-100/10 font-mono"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>
      )}
    </div>
  );
}
