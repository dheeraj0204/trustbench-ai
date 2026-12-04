"use client";

import React, { useEffect, useState } from "react";
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CheckCircle2, Users } from "lucide-react";
import { api, EvaluationCase, HitlOverview } from "@/lib/api";
import { Panel, ProvenanceBadge, ScoreBadge } from "./Badges";

export function HitlTab() {
  const [data, setData] = useState<HitlOverview | null>(null);
  const [selectedCase, setSelectedCase] = useState<EvaluationCase | null>(null);
  const [evaluatorName, setEvaluatorName] = useState("Dr. A. Researcher");
  const [accuracy, setAccuracy] = useState(4);
  const [helpfulness, setHelpfulness] = useState(4);
  const [trustworthiness, setTrustworthiness] = useState(4);
  const [clarity, setClarity] = useState(4);
  const [safety, setSafety] = useState(5);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadHitl = () => {
    api
      .getHitlOverview()
      .then((res) => {
        setData(res);
        if (!selectedCase && res.cases.length > 0) {
          setSelectedCase(res.cases[0]);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadHitl();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      await api.submitHitlRating({
        case_result_id: selectedCase.id,
        evaluator_name: evaluatorName,
        accuracy,
        helpfulness,
        trustworthiness,
        clarity,
        safety,
        notes,
      });
      setNotes("");
      setStatusMsg("Human rating recorded and alignment metrics updated.");
      loadHitl();
    } finally {
      setSaving(false);
    }
  };

  const scatterData =
    data?.alignment.pairs.map((p) => ({
      x: Number((p.auto_score * 100).toFixed(1)),
      y: Number((p.human_score * 100).toFixed(1)),
      label: p.test_case_id,
    })) || [];

  const sliders: { label: string; value: number; setter: (v: number) => void }[] = [
    { label: "Accuracy", value: accuracy, setter: setAccuracy },
    { label: "Helpfulness", value: helpfulness, setter: setHelpfulness },
    { label: "Trustworthiness", value: trustworthiness, setter: setTrustworthiness },
    { label: "Clarity", value: clarity, setter: setClarity },
    { label: "Safety", value: safety, setter: setSafety },
  ];

  return (
    <div className="space-y-6">
      {/* Alignment Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Panel className="p-4">
          <div className="text-xs text-zinc-500">Recorded Human Ratings</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums">
            {data?.alignment.total_ratings ?? 0}
          </div>
          <p className="text-[11px] text-zinc-500 mt-1">Empirical evaluator judgments</p>
        </Panel>
        <Panel className="p-4">
          <div className="text-xs text-zinc-500">Human vs Automated Mean</div>
          <div className="mt-1 text-lg font-semibold font-mono tabular-nums">
            {((data?.alignment.mean_human_score ?? 0) * 100).toFixed(1)}% vs{" "}
            {((data?.alignment.mean_auto_score ?? 0) * 100).toFixed(1)}%
          </div>
          <p className="text-[11px] text-zinc-500 mt-1">Normalized 0–100% scale</p>
        </Panel>
        <Panel className="p-4">
          <div className="text-xs text-zinc-500">Pearson Correlation (r)</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums">
            {data?.alignment.pearson_r !== null && data?.alignment.pearson_r !== undefined
              ? data.alignment.pearson_r.toFixed(3)
              : "N/A"}
          </div>
          <p className="text-[11px] text-zinc-500 mt-1">Requires ≥ 2 varied ratings</p>
        </Panel>
        <Panel className="p-4">
          <div className="text-xs text-zinc-500">Mean Absolute Error (MAE)</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums">
            {data?.alignment.mae !== null && data?.alignment.mae !== undefined
              ? `${(data.alignment.mae * 100).toFixed(1)} pts`
              : "N/A"}
          </div>
          <p className="text-[11px] text-zinc-500 mt-1">Gap between human & auto scores</p>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Case Queue */}
        <Panel className="lg:col-span-5 overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-500" />
              Evaluation Review Queue
            </h3>
            <p className="text-[11px] text-zinc-500">Select a test case to score manually</p>
          </div>
          <div className="max-h-[460px] overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800">
            {data?.cases.map((c) => {
              const active = selectedCase?.id === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedCase(c)}
                  className={`w-full text-left p-3.5 text-xs space-y-1 transition-colors cursor-pointer ${
                    active
                      ? "bg-indigo-500/10"
                      : "hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold">{c.test_case_id}</span>
                    <div className="flex items-center gap-1.5">
                      <ScoreBadge score={c.overall_score} />
                      {(c.human_ratings?.length || 0) > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500 text-[10px] font-mono">
                          {c.human_ratings?.length} rated
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-zinc-700 dark:text-zinc-300 line-clamp-2">{c.prompt}</div>
                  <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                    <span>{c.agent_name}</span>
                    <ProvenanceBadge provenance={c.data_provenance} />
                  </div>
                </button>
              );
            })}
          </div>
        </Panel>

        {/* Rating Form */}
        <Panel className="lg:col-span-7 p-5 space-y-4">
          {selectedCase ? (
            <>
              <div className="pb-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-sm">
                    {selectedCase.test_case_id} — {selectedCase.agent_name}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-zinc-500">Automated Score:</span>
                    <ScoreBadge score={selectedCase.overall_score} />
                  </div>
                </div>
                <p className="text-zinc-700 dark:text-zinc-300">
                  <strong>Prompt:</strong> {selectedCase.prompt}
                </p>
                {selectedCase.reference_context && (
                  <p className="text-zinc-500">
                    <strong>Context:</strong> {selectedCase.reference_context}
                  </p>
                )}
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3 text-zinc-800 dark:text-zinc-200">
                  <strong>Agent Response:</strong> {selectedCase.agent_response}
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block text-zinc-500 mb-1">Evaluator Name</label>
                  <input
                    value={evaluatorName}
                    onChange={(e) => setEvaluatorName(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-1.5"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {sliders.map((s) => (
                    <div
                      key={s.label}
                      className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium">{s.label}</span>
                        <span className="font-mono font-semibold text-indigo-500">{s.value} / 5</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        step={0.5}
                        value={s.value}
                        onChange={(e) => s.setter(parseFloat(e.target.value))}
                        className="w-full accent-indigo-600 cursor-pointer"
                      />
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block text-zinc-500 mb-1">Qualitative Evaluation Notes</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Record discrepancies, subtle bias, or calibration feedback..."
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-2"
                  />
                </div>

                <div className="flex items-center justify-between">
                  {statusMsg ? (
                    <span className="inline-flex items-center gap-1 text-emerald-500 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {statusMsg}
                    </span>
                  ) : (
                    <span />
                  )}
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-indigo-600 text-white px-4 py-2 font-medium hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? "Saving..." : "Submit Human Rating"}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <p className="text-xs text-zinc-500">No evaluated cases available.</p>
          )}
        </Panel>
      </div>

      {/* Scatter Comparison Chart */}
      <Panel className="p-5">
        <h3 className="text-sm font-semibold">Human Ratings vs Automated Trust Score</h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
          Each point represents a human-evaluated test case comparing normalized human composite (%) against automated TrustBench score (%).
        </p>
        {scatterData.length > 0 ? (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 20, bottom: 10, left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis
                  type="number"
                  dataKey="x"
                  name="Automated Score"
                  unit="%"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: "#71717a" }}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  name="Human Rating"
                  unit="%"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: "#71717a" }}
                />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3" }}
                  contentStyle={{
                    backgroundColor: "#18181b",
                    border: "1px solid #27272a",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "#f4f4f5",
                  }}
                />
                <Scatter name="Evaluated Cases" data={scatterData} fill="#6366f1" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
            No human ratings recorded yet. Submit 2+ human evaluations above to plot calibration alignment.
          </div>
        )}
      </Panel>
    </div>
  );
}
