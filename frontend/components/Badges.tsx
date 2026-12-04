import React from "react";

export function ScoreBadge({ score, invert = false }: { score: number; invert?: boolean }) {
  const effective = invert ? 1 - score : score;
  const pct = (score * 100).toFixed(1);
  let cls =
    "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
  if (effective < 0.55) {
    cls = "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";
  } else if (effective < 0.8) {
    cls = "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
  }
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-medium border tabular-nums ${cls}`}
    >
      {pct}%
    </span>
  );
}

export function ProvenanceBadge({ provenance }: { provenance?: string }) {
  if (provenance === "simulated_demo") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
        Simulated Demo
      </span>
    );
  }
  if (provenance === "live_endpoint") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
        Live Agent Endpoint
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
      User-Submitted
    </span>
  );
}

export function Panel({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#111113] shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${className}`}
    >
      {children}
    </div>
  );
}
