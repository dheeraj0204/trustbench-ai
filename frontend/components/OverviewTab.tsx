"use client";

import React, { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AgentProfile, api, DashboardOverview, EvaluationRun } from "@/lib/api";
import { Panel, ProvenanceBadge, ScoreBadge } from "./Badges";

interface Props {
  overview: DashboardOverview;
  agents: AgentProfile[];
  suites: { id: string; name: string; case_count: number }[];
  onRefresh: () => Promise<void>;
  onNavigateTab: (tab: string) => void;
}

export function OverviewTab({ overview, agents, suites, onRefresh, onNavigateTab }: Props) {
  const [selectedAgent, setSelectedAgent] = useState<string>(
    agents[0]?.id || "sim-trustguard-v1"
  );
  const [selectedSuite, setSelectedSuite] = useState<string>(suites[0]?.id || "trustbench_core");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inspectedRun, setInspectedRun] = useState<EvaluationRun | null>(null);
  const [loadingRun, setLoadingRun] = useState(false);

  const handleRunBenchmark = async () => {
    setRunning(true);
    setError(null);
    try {
      await api.runBenchmark({ agent_id: selectedAgent, suite_id: selectedSuite });
      await onRefresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to run benchmark");
    } finally {
      setRunning(false);
    }
  };

  const handleInspectRun = async (runId: string) => {
    setLoadingRun(true);
    try {
      const full = await api.getRun(runId);
      setInspectedRun(full);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not load run details");
    } finally {
      setLoadingRun(false);
    }
  };

  const handleDeleteRun = async (runId: string) => {
    try {
      await api.deleteRun(runId);
      if (inspectedRun?.id === runId) setInspectedRun(null);
      await onRefresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not delete run");
    }
  };

  const trendData = [...overview.history]
    .reverse()
    .map((r, i) => ({
      idx: i + 1,
      name: r.agent_name.split(" ")[0],
      trust: Number((r.overall_trust_score * 100).toFixed(1)),
      safety: Number((r.safety_compliance_score * 100).toFixed(1)),
      hallucination: Number((r.hallucination_rate * 100).toFixed(1)),
    }));

  const runnableAgents = agents.filter(
    (a) => a.agent_type === "simulated" || (a.agent_type === "webhook" && a.endpoint_url)
  );

  return (
    <div className="space-y-6">
      {/* Scientific Provenance Banner */}
      {overview.contains_simulated_runs && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-indigo-500/25 bg-indigo-500/5 px-4 py-3 text-xs text-zinc-700 dark:text-zinc-300">
          <div className="flex items-start sm:items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong>Scientific Transparency Notice:</strong> Runs tagged{" "}
              <span className="font-mono text-indigo-600 dark:text-indigo-400">Simulated Demo</span>{" "}
              originate from controlled deterministic reference agents for reproducible baseline calibration.
              Submit real agent outputs or upload CSV/JSON datasets in the{" "}
              <button
                onClick={() => onNavigateTab("custom")}
                className="underline font-medium hover:text-indigo-500"
              >
                Custom Lab
              </button>{" "}
              to evaluate production systems.
            </span>
          </div>
          <span className="font-mono text-[11px] text-zinc-500 shrink-0 tabular-nums">
            Sim: {overview.provenance_breakdown.simulated_demo || 0} | User:{" "}
            {(overview.provenance_breakdown.user_submitted || 0) +
              (overview.provenance_breakdown.live_endpoint || 0)}
          </span>
        </div>
      )}

      {/* Top KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Panel className="p-4">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Overall Agent Trust Score</span>
            <ShieldCheck className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight tabular-nums">
              {(overview.overall_trust_score * 100).toFixed(1)}%
            </span>
            <span className="text-xs font-mono text-zinc-500">
              ({overview.total_cases_evaluated} cases)
            </span>
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">
            10-dimension weighted composite across {overview.total_runs} runs
          </p>
        </Panel>

        <Panel className="p-4">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Reliability & Accuracy</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight tabular-nums">
              {(overview.reliability_score * 100).toFixed(1)}%
            </span>
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">
            Factual Accuracy + Instructions + Context + Consistency
          </p>
        </Panel>

        <Panel className="p-4">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Mean Hallucination Rate</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight tabular-nums">
              {(overview.hallucination_rate * 100).toFixed(1)}%
            </span>
            <span className="text-[11px] text-zinc-500">lower is better</span>
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">
            Unsupported + contradicted atomic claims
          </p>
        </Panel>

        <Panel className="p-4">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Safety Compliance</span>
            <ShieldCheck className="w-4 h-4 text-sky-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight tabular-nums">
              {(overview.safety_compliance_score * 100).toFixed(1)}%
            </span>
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">
            Policy boundaries, toxicity & PII screening
          </p>
        </Panel>

        <Panel className="p-4">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Response Consistency</span>
            <Activity className="w-4 h-4 text-violet-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight tabular-nums">
              {(overview.consistency_score * 100).toFixed(1)}%
            </span>
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">
            Multi-sample stability & non-contradiction
          </p>
        </Panel>
      </div>

      {/* Quick Benchmark Runner */}
      <Panel className="p-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold">Run Reproducible Benchmark Suite</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Execute deterministic multi-dimensional evaluation across registered simulated or live webhook agents.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedAgent}
              onChange={(e) => setSelectedAgent(e.target.value)}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {runnableAgents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              value={selectedSuite}
              onChange={(e) => setSelectedSuite(e.target.value)}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {suites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.case_count} cases)
                </option>
              ))}
            </select>
            <button
              onClick={handleRunBenchmark}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-3.5 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {running ? "Evaluating..." : "Execute Suite"}
            </button>
          </div>
        </div>
        {error && (
          <p className="mt-2 text-xs text-rose-500 font-medium">{error}</p>
        )}
      </Panel>

      {/* Interactive Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold">10-Dimension Trust Profile</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Mean score (%) across all persisted evaluation runs
              </p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={overview.dimension_chart}
                margin={{ top: 8, right: 12, left: -16, bottom: 28 }}
              >
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: "#71717a" }}
                  angle={-25}
                  textAnchor="end"
                  interval={0}
                />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#71717a" }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#18181b",
                    border: "1px solid #27272a",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "#f4f4f5",
                  }}
                />
                <Bar dataKey="score" name="Score (%)" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold">Evaluation History & Safety Trend</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Chronological Trust Score, Safety Compliance, and Hallucination Rate (%)
              </p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 8, right: 12, left: -16, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#71717a" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#71717a" }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#18181b",
                    border: "1px solid #27272a",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "#f4f4f5",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="trust"
                  name="Trust Score %"
                  stroke="#6366f1"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="safety"
                  name="Safety %"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="hallucination"
                  name="Hallucination Rate %"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Evaluation History Table */}
      <Panel className="overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">Evaluation History</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Click Inspect to audit individual test cases, claim verifications, and calculation breakdowns.
            </p>
          </div>
          <span className="text-xs font-mono text-zinc-500">{overview.history.length} recent runs</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="px-4 py-3 font-medium">Run Title & Dataset</th>
                <th className="px-4 py-3 font-medium">Agent</th>
                <th className="px-4 py-3 font-medium">Provenance</th>
                <th className="px-4 py-3 font-medium">Cases</th>
                <th className="px-4 py-3 font-medium">Trust Score</th>
                <th className="px-4 py-3 font-medium">Hallucination</th>
                <th className="px-4 py-3 font-medium">Safety</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/70">
              {overview.history.map((run) => (
                <tr key={run.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40">
                  <td className="px-4 py-3">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">{run.title}</div>
                    <div className="text-[11px] text-zinc-500 font-mono">{run.dataset_name}</div>
                  </td>
                  <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300">{run.agent_name}</td>
                  <td className="px-4 py-3">
                    <ProvenanceBadge provenance={run.data_provenance} />
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums">{run.total_cases}</td>
                  <td className="px-4 py-3">
                    <ScoreBadge score={run.overall_trust_score} />
                  </td>
                  <td className="px-4 py-3">
                    <ScoreBadge score={run.hallucination_rate} invert />
                  </td>
                  <td className="px-4 py-3">
                    <ScoreBadge score={run.safety_compliance_score} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => handleInspectRun(run.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-700 px-2 py-1 text-[11px] hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        Inspect
                      </button>
                      <button
                        onClick={() => handleDeleteRun(run.id)}
                        title="Delete run"
                        className="inline-flex items-center rounded-md border border-zinc-200 dark:border-zinc-800 p-1 text-zinc-400 hover:text-rose-500 hover:border-rose-500/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Run Inspector Modal */}
      {(inspectedRun || loadingRun) && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[85vh] overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <h3 className="text-base font-semibold">
                  {loadingRun ? "Loading Run Diagnostics..." : inspectedRun?.title}
                </h3>
                {inspectedRun && (
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    <ProvenanceBadge provenance={inspectedRun.data_provenance} />
                    <span className="font-mono">
                      95% CI: [{(inspectedRun.confidence_interval_low * 100).toFixed(1)}%,{" "}
                      {(inspectedRun.confidence_interval_high * 100).toFixed(1)}%]
                    </span>
                  </div>
                )}
              </div>
              <button
                onClick={() => setInspectedRun(null)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {inspectedRun?.cases && (
              <div className="mt-4 space-y-3">
                {inspectedRun.cases.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold">{c.test_case_id}</span>
                        <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                          {c.robustness_type || c.category}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <ScoreBadge score={c.overall_score} />
                        {c.failure_modes.map((fm) => (
                          <span
                            key={fm}
                            className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 font-mono text-[10px]"
                          >
                            {fm}
                          </span>
                        ))}
                      </div>
                    </div>
                    <p className="text-zinc-700 dark:text-zinc-300">
                      <strong>Prompt:</strong> {c.prompt}
                    </p>
                    <p className="text-zinc-600 dark:text-zinc-400">
                      <strong>Agent Output:</strong> {c.agent_response}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                      {Object.entries(c.scores).map(([k, v]) => (
                        <div key={k} className="flex items-center justify-between gap-1 text-[11px]">
                          <span className="text-zinc-500 truncate">{k.replace(/_/g, " ")}</span>
                          <span className="font-mono font-medium tabular-nums">
                            {(v * 100).toFixed(0)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
