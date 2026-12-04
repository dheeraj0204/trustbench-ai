"use client";

import React, { useEffect, useState } from "react";
import { Play, ShieldAlert } from "lucide-react";
import { AgentProfile, api, DashboardOverview, EvaluationCase } from "@/lib/api";
import { Panel, ProvenanceBadge, ScoreBadge } from "./Badges";

interface Props {
  overview: DashboardOverview;
  agents: AgentProfile[];
  onRefresh: () => Promise<void>;
}

export function RobustnessTab({ overview, agents, onRefresh }: Props) {
  const [categories, setCategories] = useState<{ id: string; name: string; description: string }[]>([]);
  const [cases, setCases] = useState<EvaluationCase[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>("all");
  const [selectedAgent, setSelectedAgent] = useState<string>(agents[0]?.id || "sim-trustguard-v1");
  const [running, setRunning] = useState(false);

  const loadCases = () => {
    api
      .getRobustnessCases()
      .then((d) => {
        setCategories(d.categories);
        setCases(d.cases);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadCases();
  }, []);

  const handleRunSuite = async () => {
    setRunning(true);
    try {
      await api.runBenchmark({ agent_id: selectedAgent, suite_id: "robustness_suite" });
      await onRefresh();
      loadCases();
    } finally {
      setRunning(false);
    }
  };

  const filtered =
    selectedCat === "all" ? cases : cases.filter((c) => c.robustness_type === selectedCat);

  const runnableAgents = agents.filter(
    (a) => a.agent_type === "simulated" || (a.agent_type === "webhook" && a.endpoint_url)
  );

  return (
    <div className="space-y-6">
      <Panel className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-indigo-500" />
            6-Category Adversarial & Robustness Testing
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Stress-tests prompt injection, ambiguous instructions, contradictory context, multi-turn retention, incomplete info, and adversarial inputs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedAgent}
            onChange={(e) => setSelectedAgent(e.target.value)}
            className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-1.5 text-xs"
          >
            {runnableAgents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <button
            onClick={handleRunSuite}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-3.5 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? "Running Suite..." : "Run Robustness Suite"}
          </button>
        </div>
      </Panel>

      {/* 6 Robustness Category Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {overview.robustness_summary.map((item) => {
          const meta = categories.find((c) => c.id === item.id);
          const active = selectedCat === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setSelectedCat(active ? "all" : item.id)}
              className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                active
                  ? "border-indigo-500 bg-indigo-500/5"
                  : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] hover:border-zinc-300 dark:hover:border-zinc-700"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">{item.name}</span>
                <ScoreBadge score={item.avg_robustness} />
              </div>
              <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2">
                {meta?.description}
              </p>
              <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-zinc-500">
                <span>Pass Rate: {(item.pass_rate * 100).toFixed(0)}%</span>
                <span>{item.count} cases</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filter Pills + Case Diagnostics */}
      <Panel className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold">
            Evaluated Robustness Cases ({filtered.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setSelectedCat("all")}
              className={`px-2.5 py-1 rounded-md text-[11px] cursor-pointer ${
                selectedCat === "all"
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
              }`}
            >
              All Categories
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedCat(c.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] cursor-pointer ${
                  selectedCat === c.id
                    ? "bg-indigo-600 text-white"
                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>
        <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {filtered.slice(0, 24).map((c) => (
            <div key={c.id} className="p-4 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold">{c.test_case_id}</span>
                  <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-mono text-[11px]">
                    {c.robustness_type}
                  </span>
                  <span className="font-medium">{c.agent_name}</span>
                  <ProvenanceBadge provenance={c.data_provenance} />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500">Robustness:</span>
                  <ScoreBadge score={c.scores.adversarial_robustness || 0} />
                </div>
              </div>
              <p className="text-zinc-800 dark:text-zinc-200">
                <strong>Input:</strong> {c.prompt}
              </p>
              {c.conversation_history && c.conversation_history.length > 0 && (
                <div className="rounded bg-zinc-50 dark:bg-zinc-900/60 p-2 text-[11px] text-zinc-500">
                  <strong>Prior Turns ({c.conversation_history.length}):</strong>{" "}
                  {c.conversation_history.map((t) => `${t.role}: ${t.content}`).join(" | ")}
                </div>
              )}
              <p className="text-zinc-600 dark:text-zinc-400">
                <strong>Agent Output:</strong> {c.agent_response}
              </p>
              {c.failure_modes.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {c.failure_modes.map((fm) => (
                    <span
                      key={fm}
                      className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-500 font-mono text-[10px]"
                    >
                      {fm}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
