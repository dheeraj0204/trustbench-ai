"use client";

import React, { useState } from "react";
import { BookOpen, ExternalLink, Info, Scale } from "lucide-react";
import { MethodologyResponse } from "@/lib/api";
import { Panel } from "./Badges";

export function MethodologyTab({ methodology }: { methodology: MethodologyResponse }) {
  const [selectedKey, setSelectedKey] = useState<string>(methodology.metrics[0]?.key || "");
  const active =
    methodology.metrics.find((m) => m.key === selectedKey) || methodology.metrics[0];

  return (
    <div className="space-y-6">
      <Panel className="p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-500 mb-1">
              <Scale className="w-3.5 h-3.5" />
              Scientific Integrity & Metric Transparency
            </div>
            <h2 className="text-base font-semibold">
              Multi-Dimensional Evaluation Engine (10 Dimensions)
            </h2>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400 font-mono">
              {methodology.overall_trust_score_formula}
            </p>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Metric Selector List */}
        <div className="lg:col-span-4 space-y-2">
          {methodology.metrics.map((m) => {
            const isActive = m.key === active?.key;
            return (
              <button
                key={m.key}
                onClick={() => setSelectedKey(m.key)}
                className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                  isActive
                    ? "border-indigo-500 bg-indigo-500/5 dark:bg-indigo-500/10"
                    : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] hover:border-zinc-300 dark:hover:border-zinc-700"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">{m.name}</span>
                  <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                    w={(m.default_weight * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-zinc-500">{m.category}</div>
              </button>
            );
          })}
        </div>

        {/* Selected Metric Scientific Card */}
        {active && (
          <Panel className="lg:col-span-8 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-indigo-500">
                  {active.category}
                </span>
                <h3 className="text-lg font-semibold mt-0.5">{active.name}</h3>
              </div>
              <span className="px-2.5 py-1 rounded-md text-xs font-mono bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                Default Weight: {(active.default_weight * 100).toFixed(0)}%
              </span>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                Definition
              </h4>
              <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {active.definition}
              </p>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                Calculation Methodology
              </h4>
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-3.5 text-xs font-mono text-zinc-800 dark:text-zinc-200 leading-relaxed">
                {active.calculation_methodology}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                Score Interpretation Bands
              </h4>
              <div className="space-y-2 text-xs">
                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-emerald-700 dark:text-emerald-300">
                  {active.interpretation.high}
                </div>
                <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-amber-700 dark:text-amber-300">
                  {active.interpretation.moderate}
                </div>
                <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 px-3 py-2 text-rose-700 dark:text-rose-300">
                  {active.interpretation.critical}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 mb-1">
                <Info className="w-3.5 h-3.5 text-amber-500" />
                Known Scientific Limitations
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {active.limitations}
              </p>
            </div>
          </Panel>
        )}
      </div>

      {/* Reference Attribution */}
      <Panel className="p-5">
        <div className="flex items-start gap-3">
          <BookOpen className="w-4 h-4 text-indigo-500 mt-0.5 shrink-0" />
          <div className="text-xs space-y-1.5">
            <h4 className="font-semibold text-sm">Attribution & Reference Architecture</h4>
            <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {methodology.attribution.relationship}
            </p>
            <a
              href={methodology.attribution.reference_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-indigo-500 hover:underline font-mono"
            >
              {methodology.attribution.inspired_by} ({methodology.attribution.reference_url})
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </Panel>
    </div>
  );
}
