"use client";

import React, { useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { api, EvaluationRun } from "@/lib/api";
import { Panel, ProvenanceBadge, ScoreBadge } from "./Badges";

interface Props {
  runs: EvaluationRun[];
}

export function ReportsTab({ runs }: Props) {
  const [selectedRunId, setSelectedRunId] = useState<string>(runs[0]?.id || "");
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof api.getReportPreview>> | null>(
    null
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedRunId && runs[0]?.id) {
      setSelectedRunId(runs[0].id);
    }
  }, [runs, selectedRunId]);

  useEffect(() => {
    if (!selectedRunId) return;
    setLoading(true);
    api
      .getReportPreview(selectedRunId)
      .then(setPreview)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [selectedRunId]);

  return (
    <div className="space-y-6">
      <Panel className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-500" />
            Research Report & Export Center
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Generate reproducible CSV datasets and structured scientific PDF reports with methodology, stats, limitations, and recommendations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedRunId}
            onChange={(e) => setSelectedRunId(e.target.value)}
            className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-1.5 text-xs max-w-xs"
          >
            {runs.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title} ({r.total_cases} cases)
              </option>
            ))}
          </select>

          {selectedRunId && (
            <>
              <a
                href={api.csvExportUrl(selectedRunId)}
                download
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                Export CSV
              </a>
              <a
                href={api.pdfExportUrl(selectedRunId)}
                download
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-3.5 py-1.5 text-xs font-medium hover:opacity-90"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF Report
              </a>
            </>
          )}
        </div>
      </Panel>

      {loading && <Panel className="p-8 text-center text-xs text-zinc-500">Generating report preview...</Panel>}

      {!loading && preview && (
        <Panel className="p-6 space-y-6 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
            <div>
              <h3 className="text-base font-semibold">{preview.run.title}</h3>
              <p className="text-zinc-500 mt-1">
                Agent: <strong>{preview.run.agent_name}</strong> | Dataset:{" "}
                <span className="font-mono">{preview.run.dataset_name}</span> (n={preview.run.total_cases})
              </p>
            </div>
            <div className="flex items-center gap-2">
              <ProvenanceBadge provenance={preview.run.data_provenance} />
              <ScoreBadge score={preview.run.overall_trust_score} />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900/60 p-3">
              <div className="text-zinc-500">Trust Score (95% CI)</div>
              <div className="font-mono font-semibold mt-0.5">
                {(preview.run.overall_trust_score * 100).toFixed(1)}% [
                {(preview.run.confidence_interval_low * 100).toFixed(1)}%,{" "}
                {(preview.run.confidence_interval_high * 100).toFixed(1)}%]
              </div>
            </div>
            <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900/60 p-3">
              <div className="text-zinc-500">Reliability</div>
              <div className="font-mono font-semibold mt-0.5">
                {(preview.run.reliability_score * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900/60 p-3">
              <div className="text-zinc-500">Hallucination Rate</div>
              <div className="font-mono font-semibold mt-0.5">
                {(preview.run.hallucination_rate * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900/60 p-3">
              <div className="text-zinc-500">HITL Ratings Linked</div>
              <div className="font-mono font-semibold mt-0.5">
                {preview.hitl_alignment.total_ratings} (r={preview.hitl_alignment.pearson_r ?? "N/A"})
              </div>
            </div>
          </div>

          {/* Statistical Table */}
          <div>
            <h4 className="font-semibold text-sm mb-2">Experimental Dimension Statistics</h4>
            <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-left">
                <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="px-3 py-2">Dimension</th>
                    <th className="px-3 py-2">Mean</th>
                    <th className="px-3 py-2">Median</th>
                    <th className="px-3 py-2">Std Dev</th>
                    <th className="px-3 py-2">Min / Max</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {Object.entries(preview.run.summary_stats?.metric_stats || {}).map(
                    ([metric, st]) => (
                      <tr key={metric}>
                        <td className="px-3 py-2 font-medium capitalize">
                          {metric.replace(/_/g, " ")}
                        </td>
                        <td className="px-3 py-2 font-mono">{(st.mean * 100).toFixed(1)}%</td>
                        <td className="px-3 py-2 font-mono">{(st.median * 100).toFixed(1)}%</td>
                        <td className="px-3 py-2 font-mono">{st.std.toFixed(3)}</td>
                        <td className="px-3 py-2 font-mono">
                          {(st.min * 100).toFixed(0)}% / {(st.max * 100).toFixed(0)}%
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
              <h4 className="font-semibold text-sm">Recommendations</h4>
              <ul className="list-disc pl-4 space-y-1.5 text-zinc-600 dark:text-zinc-300">
                {preview.recommendations.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
              <h4 className="font-semibold text-sm">Limitations & Attribution</h4>
              <ul className="list-disc pl-4 space-y-1.5 text-zinc-600 dark:text-zinc-400">
                {preview.limitations.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
              <p className="pt-2 text-[11px] text-zinc-500 border-t border-zinc-200 dark:border-zinc-800">
                Attribution: {preview.attribution.note} ({preview.attribution.reference_repo})
              </p>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
