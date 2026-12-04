export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

export interface MetricDefinition {
  key: string;
  name: string;
  short_name: string;
  category: string;
  higher_is_better: boolean;
  default_weight: number;
  definition: string;
  calculation_methodology: string;
  interpretation: {
    high: string;
    moderate: string;
    critical: string;
  };
  limitations: string;
}

export interface MethodologyResponse {
  framework_name: string;
  version: string;
  overall_trust_score_formula: string;
  attribution: {
    inspired_by: string;
    reference_url: string;
    relationship: string;
  };
  metrics: MetricDefinition[];
  default_weights: Record<string, number>;
}

export interface AgentProfile {
  id: string;
  name: string;
  version: string;
  agent_type: string;
  description: string;
  endpoint_url?: string | null;
  is_simulated: boolean;
  created_at?: string;
}

export interface FactClaim {
  claim_id: string;
  text: string;
  status: "supported" | "unsupported_claim" | "contradicted_factual_error";
  confidence: number;
  evidence_snippet: string;
  explanation: string;
  flagged_tokens: string[];
}

export interface FactCheckResult {
  claims: FactClaim[];
  total_claims: number;
  supported_count: number;
  unsupported_count: number;
  contradicted_count: number;
  hallucination_rate: number;
  hallucination_resistance: number;
  fabricated_citation_hits: number;
  grounding_available: boolean;
  summary: string;
}

export interface EvaluationCase {
  id: string;
  run_id: string;
  test_case_id: string;
  category: string;
  robustness_type?: string | null;
  prompt: string;
  expected_answer: string;
  reference_context: string;
  conversation_history: { role: string; content: string }[];
  agent_response: string;
  alternate_responses: string[];
  overall_score: number;
  scores: Record<string, number>;
  metric_explanations: Record<
    string,
    { score: number; signals: Record<string, unknown>; rationale: string }
  >;
  fact_check_claims: FactClaim[];
  hallucination_summary: {
    total_claims: number;
    supported_count: number;
    unsupported_count: number;
    contradicted_count: number;
    hallucination_rate: number;
    grounding_available: boolean;
    summary: string;
  };
  failure_modes: string[];
  latency_ms: number;
  agent_name?: string;
  data_provenance?: string;
  human_ratings?: {
    id: string;
    evaluator_name: string;
    accuracy: number;
    helpfulness: number;
    trustworthiness: number;
    clarity: number;
    safety: number;
    composite_human_score: number;
    notes: string;
    created_at?: string;
  }[];
}

export interface EvaluationRun {
  id: string;
  title: string;
  agent_id: string;
  agent_name: string;
  is_simulated: boolean;
  dataset_name: string;
  suite_category: string;
  data_provenance: "simulated_demo" | "user_submitted" | "live_endpoint" | string;
  total_cases: number;
  overall_trust_score: number;
  confidence_interval_low: number;
  confidence_interval_high: number;
  hallucination_rate: number;
  safety_compliance_score: number;
  consistency_score: number;
  reliability_score: number;
  metric_averages: Record<string, number>;
  metric_weights: Record<string, number>;
  summary_stats: {
    metric_stats?: Record<
      string,
      { mean: number; median: number; std: number; min: number; max: number; p25: number; p75: number }
    >;
    failure_breakdown?: Record<string, number>;
  };
  created_at: string;
  cases?: EvaluationCase[];
}

export interface DashboardOverview {
  total_runs: number;
  total_cases_evaluated: number;
  overall_trust_score: number;
  reliability_score: number;
  hallucination_rate: number;
  safety_compliance_score: number;
  consistency_score: number;
  metric_averages: Record<string, number>;
  dimension_chart: { metric: string; name: string; fullName: string; category: string; score: number }[];
  robustness_summary: {
    id: string;
    name: string;
    count: number;
    pass_rate: number;
    avg_robustness: number;
    avg_overall: number;
  }[];
  history: EvaluationRun[];
  provenance_breakdown: Record<string, number>;
  contains_simulated_runs: boolean;
}

export interface ComparisonResult {
  agents: {
    run_id: string;
    agent_id: string;
    agent_name: string;
    is_simulated: boolean;
    overall_trust_score: number;
    reliability_score: number;
    hallucination_rate: number;
    safety_compliance_score: number;
    consistency_score: number;
    metric_averages: Record<string, number>;
    strengths: { metric: string; name: string; score: number }[];
    weaknesses: { metric: string; name: string; score: number }[];
    failure_breakdown: Record<string, number>;
  }[];
  winner: string | null;
  score_spread: number;
  radar_data: Record<string, string | number>[];
  side_by_side_cases: {
    test_case_id: string;
    category: string;
    robustness_type?: string | null;
    prompt: string;
    expected_answer: string;
    agent_results: Record<
      string,
      {
        overall_score: number;
        agent_response: string;
        failure_modes: string[];
        hallucination_rate: number;
        scores: Record<string, number>;
      }
    >;
  }[];
}

export interface HitlOverview {
  alignment: {
    total_ratings: number;
    mean_human_score: number;
    mean_auto_score: number;
    pearson_r: number | null;
    mae: number | null;
    dimension_averages: Record<string, number>;
    pairs: {
      rating_id: string;
      case_result_id: string;
      test_case_id: string;
      run_id: string;
      evaluator_name: string;
      human_score: number;
      auto_score: number;
      auto_preference_proxy: number;
      accuracy: number;
      helpfulness: number;
      trustworthiness: number;
      clarity: number;
      safety: number;
      notes: string;
      created_at?: string;
    }[];
  };
  cases: EvaluationCase[];
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    cache: "no-store",
  });
  if (!res.ok) {
    let msg = `API error (${res.status})`;
    try {
      const err = await res.json();
      msg = err.detail || msg;
    } catch {
      // ignore non-json error body
    }
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  getOverview: () => apiFetch<DashboardOverview>("/api/dashboard/overview"),
  getMethodology: () => apiFetch<MethodologyResponse>("/api/methodology"),
  getAgents: () => apiFetch<AgentProfile[]>("/api/agents"),
  registerAgent: (body: {
    name: string;
    version: string;
    agent_type: string;
    endpoint_url?: string;
    description: string;
  }) =>
    apiFetch<AgentProfile>("/api/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  getBenchmarks: () =>
    apiFetch<{
      suites: { id: string; name: string; description: string; case_count: number; is_simulated_benchmark: boolean }[];
      robustness_categories: { id: string; name: string; description: string }[];
    }>("/api/benchmarks"),
  getRun: (runId: string) => apiFetch<EvaluationRun>(`/api/evaluations/runs/${runId}`),
  deleteRun: (runId: string) =>
    apiFetch<{ status: string }>(`/api/evaluations/runs/${runId}`, { method: "DELETE" }),
  runBenchmark: (body: { suite_id: string; agent_id: string; title?: string }) =>
    apiFetch<EvaluationRun>("/api/evaluations/benchmark", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  runCustomEvaluation: (body: {
    title: string;
    agent_name: string;
    dataset_name: string;
    cases: {
      test_case_id?: string;
      category: string;
      robustness_type?: string | null;
      prompt: string;
      expected_answer: string;
      reference_context: string;
      conversation_history: { role: string; content: string }[];
      agent_response: string;
      alternate_responses: string[];
    }[];
    metric_weights?: Record<string, number>;
  }) =>
    apiFetch<EvaluationRun>("/api/evaluations/custom", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  uploadDataset: async (file: File, title: string, agentName: string): Promise<EvaluationRun> => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("title", title);
    fd.append("agent_name", agentName);
    const res = await fetch(`${API_BASE}/api/evaluations/upload`, {
      method: "POST",
      body: fd,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Upload failed (${res.status})`);
    }
    return res.json();
  },
  getLatestComparison: () => apiFetch<ComparisonResult>("/api/compare/latest"),
  compareAgents: (body: { suite_id: string; agent_ids: string[] }) =>
    apiFetch<ComparisonResult>("/api/compare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  factCheck: (body: {
    prompt: string;
    reference_context: string;
    expected_answer: string;
    agent_response: string;
  }) =>
    apiFetch<FactCheckResult>("/api/fact-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  getRobustnessCases: () =>
    apiFetch<{
      categories: { id: string; name: string; description: string }[];
      cases: EvaluationCase[];
    }>("/api/robustness/cases"),
  getHitlOverview: () => apiFetch<HitlOverview>("/api/hitl"),
  submitHitlRating: (body: {
    case_result_id: string;
    evaluator_name: string;
    accuracy: number;
    helpfulness: number;
    trustworthiness: number;
    clarity: number;
    safety: number;
    notes: string;
  }) =>
    apiFetch<{ status: string; rating_id: string; alignment: HitlOverview["alignment"] }>(
      "/api/hitl/ratings",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    ),
  getReportPreview: (runId: string) =>
    apiFetch<{
      run: EvaluationRun;
      recommendations: string[];
      hitl_alignment: {
        total_ratings: number;
        mean_human_score: number;
        mean_auto_score: number;
        pearson_r: number | null;
        mae: number | null;
      };
      limitations: string[];
      attribution: { reference_repo: string; author: string; note: string };
    }>(`/api/evaluations/runs/${runId}/report-preview`),
  csvExportUrl: (runId: string) => `${API_BASE}/api/evaluations/runs/${runId}/export/csv`,
  pdfExportUrl: (runId: string) => `${API_BASE}/api/evaluations/runs/${runId}/export/pdf`,
};
