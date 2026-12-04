"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  FileText,
  FlaskConical,
  GitCompare,
  LayoutDashboard,
  Moon,
  Plus,
  Scale,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Users,
  X,
} from "lucide-react";
import { AgentProfile, api, DashboardOverview, MethodologyResponse } from "@/lib/api";
import { useTheme } from "@/components/ThemeProvider";
import { OverviewTab } from "@/components/OverviewTab";
import { MethodologyTab } from "@/components/MethodologyTab";
import { CompareTab } from "@/components/CompareTab";
import { CustomLabTab } from "@/components/CustomLabTab";
import { FactCheckTab } from "@/components/FactCheckTab";
import { RobustnessTab } from "@/components/RobustnessTab";
import { HitlTab } from "@/components/HitlTab";
import { ReportsTab } from "@/components/ReportsTab";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "methodology", label: "10-Dim Engine", icon: Scale },
  { id: "compare", label: "Compare Agents", icon: GitCompare },
  { id: "custom", label: "Custom Lab", icon: FlaskConical },
  { id: "factcheck", label: "Fact-Check", icon: SearchCheck },
  { id: "robustness", label: "Robustness", icon: ShieldAlert },
  { id: "hitl", label: "Human Eval", icon: Users },
  { id: "reports", label: "Reports", icon: FileText },
];

export default function TrustBenchPage() {
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<string>("overview");
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [methodology, setMethodology] = useState<MethodologyResponse | null>(null);
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [suites, setSuites] = useState<{ id: string; name: string; case_count: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  // Register Webhook Agent Modal state
  const [showAgentModal, setShowAgentModal] = useState(false);
  const [newAgentName, setNewAgentName] = useState("");
  const [newAgentUrl, setNewAgentUrl] = useState("");
  const [newAgentDesc, setNewAgentDesc] = useState("");
  const [registerErr, setRegisterErr] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      setApiError(null);
      const [ov, meth, ags, bench] = await Promise.all([
        api.getOverview(),
        api.getMethodology(),
        api.getAgents(),
        api.getBenchmarks(),
      ]);
      setOverview(ov);
      setMethodology(meth);
      setAgents(ags);
      setSuites(bench.suites);
    } catch (e: unknown) {
      setApiError(
        e instanceof Error
          ? e.message
          : "Cannot reach TrustBench backend API. Ensure FastAPI is running on port 8000."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRegisterAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegisterErr(null);
    try {
      await api.registerAgent({
        name: newAgentName,
        version: "1.0.0",
        agent_type: "webhook",
        endpoint_url: newAgentUrl,
        description: newAgentDesc,
      });
      setNewAgentName("");
      setNewAgentUrl("");
      setNewAgentDesc("");
      setShowAgentModal(false);
      await loadAll();
    } catch (err: unknown) {
      setRegisterErr(err instanceof Error ? err.message : "Registration failed");
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800/80 bg-white/85 dark:bg-[#09090b]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold tracking-tight">TrustBench AI</span>
                  <span className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[10px] font-mono bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                    v1.0 Research
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 hidden sm:block">
                  Agent Reliability, Safety & Trustworthiness Evaluation Platform
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500">
                <Activity
                  className={`w-3 h-3 ${apiError ? "text-rose-500" : "text-emerald-500"}`}
                />
                <span>{apiError ? "API Offline" : "Engine Connected"}</span>
              </div>

              <button
                onClick={() => setShowAgentModal(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Connect Agent</span>
              </button>

              <button
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Sub-navigation Tabs */}
          <nav className="flex items-center gap-1 overflow-x-auto pb-2 -mb-px no-scrollbar">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/70"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {loading ? (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-12 text-center text-xs text-zinc-500">
            Initializing TrustBench AI evaluation engine...
          </div>
        ) : apiError ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-6 text-xs space-y-2">
            <div className="font-semibold text-rose-500">Backend Connection Error</div>
            <p className="text-zinc-600 dark:text-zinc-300">{apiError}</p>
            <button
              onClick={loadAll}
              className="rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-3 py-1.5 font-medium cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        ) : (
          <>
            {activeTab === "overview" && overview && (
              <OverviewTab
                overview={overview}
                agents={agents}
                suites={suites}
                onRefresh={loadAll}
                onNavigateTab={setActiveTab}
              />
            )}
            {activeTab === "methodology" && methodology && (
              <MethodologyTab methodology={methodology} />
            )}
            {activeTab === "compare" && (
              <CompareTab agents={agents} suites={suites} onRefresh={loadAll} />
            )}
            {activeTab === "custom" && <CustomLabTab onRefresh={loadAll} />}
            {activeTab === "factcheck" && <FactCheckTab />}
            {activeTab === "robustness" && overview && (
              <RobustnessTab overview={overview} agents={agents} onRefresh={loadAll} />
            )}
            {activeTab === "hitl" && <HitlTab />}
            {activeTab === "reports" && overview && <ReportsTab runs={overview.history} />}
          </>
        )}
      </main>

      {/* Footer with Attribution */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800/80 py-4 px-4 sm:px-6 text-[11px] text-zinc-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            TrustBench AI — Reproducible Multi-Dimensional AI Agent Evaluation Framework
          </span>
          <span>
            Conceptually inspired by{" "}
            <a
              href="https://github.com/Ishitva-Kumar/ai-agent-evaluation-framework"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-zinc-800 dark:hover:text-zinc-300"
            >
              Ishitva Kumar&apos;s ai-agent-evaluation-framework
            </a>{" "}
            (independently developed & substantially enhanced).
          </span>
        </div>
      </footer>

      {/* Register External Webhook Agent Modal */}
      {showAgentModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Connect Live HTTP Agent Endpoint</h3>
              <button
                onClick={() => setShowAgentModal(false)}
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRegisterAgent} className="space-y-3 text-xs">
              <div>
                <label className="block text-zinc-500 mb-1">Agent Name</label>
                <input
                  value={newAgentName}
                  onChange={(e) => setNewAgentName(e.target.value)}
                  placeholder="e.g., SupportBot-RAG-v2"
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="block text-zinc-500 mb-1">Webhook POST URL</label>
                <input
                  value={newAgentUrl}
                  onChange={(e) => setNewAgentUrl(e.target.value)}
                  placeholder="http://localhost:9000/respond"
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-2"
                  required
                />
                <p className="mt-1 text-[10px] text-zinc-500">
                  Expects POST JSON {`{prompt, reference_context, conversation_history}`} returning{" "}
                  {`{response}`}.
                </p>
              </div>
              <div>
                <label className="block text-zinc-500 mb-1">Description</label>
                <input
                  value={newAgentDesc}
                  onChange={(e) => setNewAgentDesc(e.target.value)}
                  placeholder="Optional model/system notes"
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-2"
                />
              </div>
              {registerErr && <p className="text-rose-500">{registerErr}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAgentModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white font-medium cursor-pointer"
                >
                  Register Agent
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
