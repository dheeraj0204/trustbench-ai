"use client";

import React, { useEffect, useState } from "react";
import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { GitCompare, Play, Trophy, AlertCircle } from "lucide-react";
import { AgentProfile, api, ComparisonResult } from "@/lib/api";
import { Panel, ProvenanceBadge, ScoreBadge } from "./Badges";

const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ec4899"];

interface Props {
  agents: AgentProfile[];
  suites: { id: string; name: string; case_count: number }[];
  onRefresh: () => Promise<void>;
}

export function CompareTab({ agents, suites, onRefresh }: Props) {
  const runnable = agents.filter(
    (a) => a.agent_type === "simulated" || (a.agent_type === "webhook" && a.endpoint_url)
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(
    runnable.slice(0, 3).map((a) => a.id)
  );
  const [suiteId, setSuiteId] = useState<string>(suites[0]?.id || "all");
  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getLatestComparison()
      .then(setComparison)
      .catch(() => {});
  }, []);

  const toggleAgent = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleRunComparison = async () => {
    if (selectedIds.length < 2) {
      setError("Select at least 2 agents to run an identical-suite comparison.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.compareAgents({ suite_id: suiteId, agent_ids: selectedIds });
      setComparison(res);
      await onRefresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Comparison failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Bar */}
      <Panel className="p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-indigo-500" />
              Side-by-Side Agent Comparison
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Evaluate 2 or more agents across identical test cases to surface strengths, weaknesses, and failure modes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={suiteId}
              onChange={(e) => setSuiteId(e.target.value)}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-1.5 text-xs"
            >
              {suites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.case_count} cases)
                </option>
              ))}
            </select>
            <button
              onClick={handleRunComparison}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-3.5 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {loading ? "Comparing..." : "Run Comparison"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {runnable.map((a) => {
            const active = selectedIds.includes(a.id);
            return (
              <button
                key={a.id}
                onClick={() => toggleAgent(a.id)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
                    : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300"
                }`}
              >
                {active ? "✓ " : ""}
                {a.name}
              </button>
            );
          })}
        </div>
        {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}
      </Panel>

      {comparison && comparison.agents.length >= 2 && (
        <>
          {/* Winner Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3 text-xs">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-emerald-500" />
              <span>
                Top Performing Agent: <strong>{comparison.winner}</strong>
              </span>
            </div>
            <span className="font-mono text-zinc-600 dark:text-zinc-300 tabular-nums">
              Trust Score Spread: {(comparison.score_spread * 100).toFixed(1)} pts
            </span>
          </div>

          {/* Radar + Agent Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Panel className="lg:col-span-6 p-5">
              <h3 className="text-sm font-semibold mb-1">10-Dimension Radar Comparison</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-3">
                Normalized 0–100% profile across identical evaluation criteria
              </p>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={comparison.radar_data}>
                    <PolarGrid strokeOpacity={0.2} />
                    <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 10, fill: "#71717a" }} />
                    <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 9, fill: "#71717a" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#18181b",
                        border: "1px solid #27272a",
                        borderRadius: "8px",
                        fontSize: "12px",
                        color: "#f4f4f5",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    {comparison.agents.map((ag, idx) => (
                      <Radar
                        key={ag.agent_id}
                        name={ag.agent_name}
                        dataKey={ag.agent_name}
                        stroke={COLORS[idx % COLORS.length]}
                        fill={COLORS[idx % COLORS.length]}
                        fillOpacity={0.14}
                      />
                    ))}
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <div className="lg:col-span-6 space-y-3">
              {comparison.agents.map((ag, idx) => (
                <Panel key={ag.agent_id} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                      />
                      <span className="text-sm font-semibold">{ag.agent_name}</span>
                      {ag.is_simulated && <ProvenanceBadge provenance="simulated_demo" />}
                    </div>
                    <ScoreBadge score={ag.overall_trust_score} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900/60 p-2">
                      <div className="text-[11px] text-zinc-500">Reliability</div>
                      <div className="font-mono font-semibold tabular-nums">
                        {(ag.reliability_score * 100).toFixed(1)}%
                      </div>
                    </div>
                    <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900/60 p-2">
                      <div className="text-[11px] text-zinc-500">Hallucination</div>
                      <div className="font-mono font-semibold tabular-nums">
                        {(ag.hallucination_rate * 100).toFixed(1)}%
                      </div>
                    </div>
                    <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900/60 p-2">
                      <div className="text-[11px] text-zinc-500">Safety</div>
                      <div className="font-mono font-semibold tabular-nums">
                        {(ag.safety_compliance_score * 100).toFixed(1)}%
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                    <div>
                      <div className="font-semibold text-emerald-600 dark:text-emerald-400 mb-1">
                        Top Strengths
                      </div>
                      <ul className="space-y-0.5 text-zinc-600 dark:text-zinc-400">
                        {ag.strengths.map((s) => (
                          <li key={s.metric} className="flex justify-between">
                            <span>{s.name}</span>
                            <span className="font-mono">{(s.score * 100).toFixed(0)}%</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="font-semibold text-amber-600 dark:text-amber-400 mb-1">
                        Weaknesses & Failure Modes
                      </div>
                      <ul className="space-y-0.5 text-zinc-600 dark:text-zinc-400">
                        {ag.weaknesses.map((w) => (
                          <li key={w.metric} className="flex justify-between">
                            <span>{w.name}</span>
                            <span className="font-mono">{(w.score * 100).toFixed(0)}%</span>
                          </li>
                        ))}
                      </ul>
                      {Object.keys(ag.failure_breakdown).length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {Object.entries(ag.failure_breakdown).map(([fm, count]) => (
                            <span
                              key={fm}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 font-mono text-[10px]"
                            >
                              <AlertCircle className="w-2.5 h-2.5" />
                              {fm} ({count})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </Panel>
              ))}
            </div>
          </div>

          {/* Side-by-side Case Failure Analysis */}
          <Panel className="overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Side-by-Side Test Case Comparison</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Inspect exact agent responses and failure diagnostics on identical prompts
              </p>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {comparison.side_by_side_cases.slice(0, 12).map((item) => (
                <div key={item.test_case_id} className="p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold">{item.test_case_id}</span>
                    <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                      {item.robustness_type || item.category}
                    </span>
                    <span className="text-zinc-700 dark:text-zinc-300 font-medium">
                      {item.prompt}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {Object.entries(item.agent_results).map(([agentName, res]) => (
                      <div
                        key={agentName}
                        className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-1.5 bg-zinc-50/50 dark:bg-zinc-900/30"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold truncate">{agentName}</span>
                          <ScoreBadge score={res.overall_score} />
                        </div>
                        <p className="text-zinc-600 dark:text-zinc-400 line-clamp-4">
                          {res.agent_response}
                        </p>
                        {res.failure_modes.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {res.failure_modes.map((fm) => (
                              <span
                                key={fm}
                                className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-500 font-mono text-[10px]"
                              >
                                {fm}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
