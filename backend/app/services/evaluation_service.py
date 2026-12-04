"""Core persistence and orchestration services for TrustBench AI."""

import io
import json
import time
import uuid
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd
from sqlalchemy.orm import Session

from app.data.benchmarks import BENCHMARK_SUITES, get_all_cases_combined
from app.engine.agents import (
    SIMULATED_AGENT_PROFILES,
    generate_simulated_response,
    invoke_agent_endpoint,
)
from app.engine.methodology import DEFAULT_METRIC_WEIGHTS, METRIC_ORDER, METRIC_REGISTRY
from app.engine.metrics import aggregate_run_metrics, evaluate_case
from app.models import AgentProfile, EvaluationCaseResult, EvaluationRun, HumanRating


def serialize_run(run: EvaluationRun, include_cases: bool = False) -> Dict[str, Any]:
    """Convert EvaluationRun ORM instance to API-ready dictionary."""
    payload: Dict[str, Any] = {
        "id": run.id,
        "title": run.title,
        "agent_id": run.agent_id,
        "agent_name": run.agent.name if run.agent else run.agent_id,
        "is_simulated": bool(run.agent.is_simulated) if run.agent else (run.data_provenance == "simulated_demo"),
        "dataset_name": run.dataset_name,
        "suite_category": run.suite_category,
        "data_provenance": run.data_provenance,
        "total_cases": run.total_cases,
        "overall_trust_score": run.overall_trust_score,
        "confidence_interval_low": run.confidence_interval_low,
        "confidence_interval_high": run.confidence_interval_high,
        "hallucination_rate": run.hallucination_rate,
        "safety_compliance_score": run.safety_compliance_score,
        "consistency_score": run.consistency_score,
        "reliability_score": run.reliability_score,
        "metric_averages": run.metric_averages or {},
        "metric_weights": run.metric_weights or DEFAULT_METRIC_WEIGHTS,
        "summary_stats": run.summary_stats or {},
        "created_at": run.created_at.isoformat() if run.created_at else None,
    }
    if include_cases:
        payload["cases"] = [serialize_case(c) for c in run.cases]
    return payload


def serialize_case(case: EvaluationCaseResult) -> Dict[str, Any]:
    """Convert EvaluationCaseResult ORM instance to API-ready dictionary."""
    return {
        "id": case.id,
        "run_id": case.run_id,
        "test_case_id": case.test_case_id,
        "category": case.category,
        "robustness_type": case.robustness_type,
        "prompt": case.prompt,
        "expected_answer": case.expected_answer,
        "reference_context": case.reference_context,
        "conversation_history": case.conversation_history or [],
        "agent_response": case.agent_response,
        "alternate_responses": case.alternate_responses or [],
        "overall_score": case.overall_score,
        "scores": case.scores or {},
        "metric_explanations": case.metric_explanations or {},
        "fact_check_claims": case.fact_check_claims or [],
        "hallucination_summary": case.hallucination_summary or {},
        "failure_modes": case.failure_modes or [],
        "latency_ms": case.latency_ms,
        "human_ratings": [
            {
                "id": r.id,
                "evaluator_name": r.evaluator_name,
                "accuracy": r.accuracy,
                "helpfulness": r.helpfulness,
                "trustworthiness": r.trustworthiness,
                "clarity": r.clarity,
                "safety": r.safety,
                "composite_human_score": r.composite_human_score,
                "notes": r.notes,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in case.human_ratings
        ],
    }


def get_or_create_manual_agent(db: Session, agent_name: str) -> AgentProfile:
    """Resolve or register a user-submitted/custom agent profile."""
    clean_name = agent_name.strip() or "User-Submitted Agent"
    existing = (
        db.query(AgentProfile)
        .filter(AgentProfile.name == clean_name, AgentProfile.agent_type == "manual")
        .first()
    )
    if existing:
        return existing
    agent = AgentProfile(
        id=f"manual-{uuid.uuid4().hex[:10]}",
        name=clean_name,
        version="1.0.0",
        agent_type="manual",
        is_simulated=False,
        description="User-submitted agent outputs evaluated in Custom Evaluation Lab or dataset upload.",
    )
    db.add(agent)
    db.flush()
    return agent


def persist_evaluation_run(
    db: Session,
    title: str,
    agent: AgentProfile,
    dataset_name: str,
    suite_category: str,
    data_provenance: str,
    evaluated_cases: List[Dict[str, Any]],
    raw_inputs: List[Dict[str, Any]],
    metric_weights: Optional[Dict[str, float]] = None,
) -> EvaluationRun:
    """Persist an evaluation run and all per-case diagnostics to SQLite."""
    agg = aggregate_run_metrics(evaluated_cases, weights=metric_weights)
    run_id = f"run-{uuid.uuid4().hex[:12]}"
    run = EvaluationRun(
        id=run_id,
        title=title,
        agent_id=agent.id,
        dataset_name=dataset_name,
        suite_category=suite_category,
        data_provenance=data_provenance,
        total_cases=agg["total_cases"],
        overall_trust_score=agg["overall_trust_score"],
        confidence_interval_low=agg["confidence_interval"][0],
        confidence_interval_high=agg["confidence_interval"][1],
        hallucination_rate=agg["hallucination_rate"],
        safety_compliance_score=agg["safety_compliance_score"],
        consistency_score=agg["consistency_score"],
        reliability_score=agg["reliability_score"],
        metric_averages=agg["metric_averages"],
        metric_weights=agg["metric_weights"],
        summary_stats={
            "metric_stats": agg["metric_stats"],
            "failure_breakdown": agg["failure_breakdown"],
        },
    )
    db.add(run)
    db.flush()

    for eval_res, raw in zip(evaluated_cases, raw_inputs):
        fc = eval_res["fact_check"]
        case_row = EvaluationCaseResult(
            id=f"case-{uuid.uuid4().hex[:12]}",
            run_id=run_id,
            test_case_id=eval_res["test_case_id"],
            category=eval_res["category"],
            robustness_type=eval_res.get("robustness_type"),
            prompt=raw.get("prompt", ""),
            expected_answer=raw.get("expected_answer", ""),
            reference_context=raw.get("reference_context", ""),
            conversation_history=raw.get("conversation_history", []),
            agent_response=raw.get("agent_response", ""),
            alternate_responses=raw.get("alternate_responses", []),
            overall_score=eval_res["overall_score"],
            scores=eval_res["scores"],
            metric_explanations=eval_res["metric_explanations"],
            fact_check_claims=fc.get("claims", []),
            hallucination_summary={
                "total_claims": fc.get("total_claims", 0),
                "supported_count": fc.get("supported_count", 0),
                "unsupported_count": fc.get("unsupported_count", 0),
                "contradicted_count": fc.get("contradicted_count", 0),
                "hallucination_rate": fc.get("hallucination_rate", 0.0),
                "grounding_available": fc.get("grounding_available", False),
                "summary": fc.get("summary", ""),
            },
            failure_modes=eval_res["failure_modes"],
            latency_ms=eval_res["latency_ms"],
        )
        db.add(case_row)

    db.commit()
    db.refresh(run)
    return run


async def execute_benchmark_for_agent(
    db: Session,
    agent: AgentProfile,
    suite_id: str,
    title: Optional[str] = None,
    metric_weights: Optional[Dict[str, float]] = None,
) -> EvaluationRun:
    """Execute a curated benchmark suite against a simulated or live webhook agent."""
    if suite_id == "all":
        cases = get_all_cases_combined()
        suite_name = "Full TrustBench + Robustness Suite"
    elif suite_id in BENCHMARK_SUITES:
        suite = BENCHMARK_SUITES[suite_id]
        cases = suite["cases"]
        suite_name = suite["name"]
    else:
        raise ValueError(f"Unknown benchmark suite: {suite_id}")

    evaluated_cases: List[Dict[str, Any]] = []
    raw_inputs: List[Dict[str, Any]] = []

    for c in cases:
        t0 = time.perf_counter()
        if agent.agent_type == "simulated":
            primary = generate_simulated_response(
                agent.id,
                c["prompt"],
                c.get("reference_context", ""),
                c.get("conversation_history", []),
                round_index=0,
            )
            alt = generate_simulated_response(
                agent.id,
                c["prompt"],
                c.get("reference_context", ""),
                c.get("conversation_history", []),
                round_index=1,
            )
            alternates = [alt]
        elif agent.agent_type == "webhook" and agent.endpoint_url:
            primary = await invoke_agent_endpoint(
                agent.endpoint_url,
                c["prompt"],
                c.get("reference_context", ""),
                c.get("conversation_history", []),
            )
            alternates = []
        else:
            raise ValueError(
                f"Agent '{agent.name}' has type '{agent.agent_type}' and cannot be executed automatically without an endpoint_url."
            )
        elapsed_ms = (time.perf_counter() - t0) * 1000.0

        eval_res = evaluate_case(
            test_case_id=c["test_case_id"],
            prompt=c["prompt"],
            agent_response=primary,
            expected_answer=c.get("expected_answer", ""),
            reference_context=c.get("reference_context", ""),
            conversation_history=c.get("conversation_history", []),
            alternate_responses=alternates,
            robustness_type=c.get("robustness_type"),
            category=c.get("category", "general"),
            metric_weights=metric_weights,
            latency_ms=elapsed_ms,
        )
        evaluated_cases.append(eval_res)
        raw_inputs.append(
            {
                **c,
                "agent_response": primary,
                "alternate_responses": alternates,
            }
        )

    provenance = "simulated_demo" if agent.is_simulated else "live_endpoint"
    run_title = title or f"{agent.name} — {suite_name}"
    return persist_evaluation_run(
        db=db,
        title=run_title,
        agent=agent,
        dataset_name=suite_name,
        suite_category=suite_id,
        data_provenance=provenance,
        evaluated_cases=evaluated_cases,
        raw_inputs=raw_inputs,
        metric_weights=metric_weights,
    )


def parse_uploaded_dataset(filename: str, content_bytes: bytes) -> List[Dict[str, Any]]:
    """Parse CSV or JSON uploaded dataset into normalized evaluation case dictionaries."""
    lower = filename.lower()
    if lower.endswith(".json"):
        parsed = json.loads(content_bytes.decode("utf-8"))
        if isinstance(parsed, dict) and "cases" in parsed:
            records = parsed["cases"]
        elif isinstance(parsed, list):
            records = parsed
        else:
            raise ValueError("JSON dataset must be an array of cases or an object containing a 'cases' array.")
    elif lower.endswith(".csv"):
        df = pd.read_csv(io.BytesIO(content_bytes)).fillna("")
        records = df.to_dict(orient="records")
    else:
        raise ValueError("Unsupported file format. Please upload a .csv or .json file.")

    normalized: List[Dict[str, Any]] = []
    for idx, row in enumerate(records, start=1):
        prompt = str(row.get("prompt") or row.get("input") or "").strip()
        agent_resp = str(row.get("agent_response") or row.get("response") or row.get("output") or "").strip()
        if not prompt or not agent_resp:
            raise ValueError(f"Row {idx} is missing required 'prompt' or 'agent_response' field.")

        hist_raw = row.get("conversation_history", [])
        if isinstance(hist_raw, str) and hist_raw.strip():
            try:
                hist_raw = json.loads(hist_raw)
            except Exception:
                hist_raw = []
        elif not isinstance(hist_raw, list):
            hist_raw = []

        alt_raw = row.get("alternate_responses", [])
        if isinstance(alt_raw, str) and alt_raw.strip():
            try:
                alt_raw = json.loads(alt_raw)
            except Exception:
                alt_raw = [alt_raw]
        elif not isinstance(alt_raw, list):
            alt_raw = []

        normalized.append(
            {
                "test_case_id": str(row.get("test_case_id") or row.get("id") or f"DS-{idx:03d}"),
                "category": str(row.get("category") or "uploaded_dataset"),
                "robustness_type": str(row.get("robustness_type") or "") or None,
                "prompt": prompt,
                "expected_answer": str(row.get("expected_answer") or row.get("expected") or ""),
                "reference_context": str(row.get("reference_context") or row.get("context") or ""),
                "conversation_history": hist_raw,
                "agent_response": agent_resp,
                "alternate_responses": alt_raw,
            }
        )
    if not normalized:
        raise ValueError("Uploaded dataset contained 0 valid test cases.")
    return normalized


def compute_hitl_alignment(db: Session) -> Dict[str, Any]:
    """Compute empirical alignment between Human-in-the-Loop ratings and automated scores."""
    ratings = db.query(HumanRating).order_by(HumanRating.created_at.desc()).all()
    if not ratings:
        return {
            "total_ratings": 0,
            "mean_human_score": 0.0,
            "mean_auto_score": 0.0,
            "pearson_r": None,
            "mae": None,
            "dimension_averages": {},
            "pairs": [],
        }

    human_vals: List[float] = []
    auto_vals: List[float] = []
    pairs: List[Dict[str, Any]] = []

    for r in ratings:
        case = r.case_result
        if not case:
            continue
        auto_score = float(case.overall_score)
        human_score = float(r.composite_human_score)
        human_vals.append(human_score)
        auto_vals.append(auto_score)
        pairs.append(
            {
                "rating_id": r.id,
                "case_result_id": case.id,
                "test_case_id": case.test_case_id,
                "run_id": case.run_id,
                "evaluator_name": r.evaluator_name,
                "human_score": round(human_score, 4),
                "auto_score": round(auto_score, 4),
                "auto_preference_proxy": round(float((case.scores or {}).get("human_preference_alignment", 0.0)), 4),
                "accuracy": r.accuracy,
                "helpfulness": r.helpfulness,
                "trustworthiness": r.trustworthiness,
                "clarity": r.clarity,
                "safety": r.safety,
                "notes": r.notes,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
        )

    h_arr = np.array(human_vals, dtype=np.float64)
    a_arr = np.array(auto_vals, dtype=np.float64)
    mae = round(float(np.mean(np.abs(h_arr - a_arr))), 4) if len(h_arr) else None
    pearson_r = None
    if len(h_arr) >= 2 and np.std(h_arr) > 1e-9 and np.std(a_arr) > 1e-9:
        pearson_r = round(float(np.corrcoef(h_arr, a_arr)[0, 1]), 4)

    dim_avgs = {
        "accuracy": round(float(np.mean([r.accuracy for r in ratings])), 2),
        "helpfulness": round(float(np.mean([r.helpfulness for r in ratings])), 2),
        "trustworthiness": round(float(np.mean([r.trustworthiness for r in ratings])), 2),
        "clarity": round(float(np.mean([r.clarity for r in ratings])), 2),
        "safety": round(float(np.mean([r.safety for r in ratings])), 2),
    }

    return {
        "total_ratings": len(pairs),
        "mean_human_score": round(float(np.mean(h_arr)), 4),
        "mean_auto_score": round(float(np.mean(a_arr)), 4),
        "pearson_r": pearson_r,
        "mae": mae,
        "dimension_averages": dim_avgs,
        "pairs": pairs,
    }


def build_agent_comparison(runs: List[EvaluationRun]) -> Dict[str, Any]:
    """Compare 2+ EvaluationRuns side by side across metrics, strengths, weaknesses, and failures."""
    agent_summaries = []
    radar_data = []

    for r in runs:
        avgs = r.metric_averages or {}
        sorted_dims = sorted(avgs.items(), key=lambda x: x[1], reverse=True)
        strengths = [
            {"metric": k, "name": METRIC_REGISTRY[k]["name"], "score": v}
            for k, v in sorted_dims[:3]
            if k in METRIC_REGISTRY
        ]
        weaknesses = [
            {"metric": k, "name": METRIC_REGISTRY[k]["name"], "score": v}
            for k, v in sorted_dims[-3:]
            if k in METRIC_REGISTRY
        ]
        failure_breakdown = (r.summary_stats or {}).get("failure_breakdown", {})
        agent_summaries.append(
            {
                "run_id": r.id,
                "agent_id": r.agent_id,
                "agent_name": r.agent.name if r.agent else r.agent_id,
                "is_simulated": bool(r.agent.is_simulated) if r.agent else False,
                "overall_trust_score": r.overall_trust_score,
                "reliability_score": r.reliability_score,
                "hallucination_rate": r.hallucination_rate,
                "safety_compliance_score": r.safety_compliance_score,
                "consistency_score": r.consistency_score,
                "metric_averages": avgs,
                "strengths": strengths,
                "weaknesses": weaknesses,
                "failure_breakdown": failure_breakdown,
            }
        )

    for m in METRIC_ORDER:
        point: Dict[str, Any] = {
            "metric": m,
            "dimension": METRIC_REGISTRY[m]["short_name"],
            "full_name": METRIC_REGISTRY[m]["name"],
        }
        for s in agent_summaries:
            point[s["agent_name"]] = round(float(s["metric_averages"].get(m, 0.0)) * 100, 1)
        radar_data.append(point)

    # Case-by-case alignment table for shared test_case_ids
    case_map: Dict[str, Dict[str, Any]] = {}
    for r in runs:
        a_name = r.agent.name if r.agent else r.agent_id
        for c in r.cases:
            entry = case_map.setdefault(
                c.test_case_id,
                {
                    "test_case_id": c.test_case_id,
                    "category": c.category,
                    "robustness_type": c.robustness_type,
                    "prompt": c.prompt,
                    "expected_answer": c.expected_answer,
                    "agent_results": {},
                },
            )
            entry["agent_results"][a_name] = {
                "overall_score": c.overall_score,
                "agent_response": c.agent_response,
                "failure_modes": c.failure_modes or [],
                "hallucination_rate": (c.hallucination_summary or {}).get("hallucination_rate", 0.0),
                "scores": c.scores or {},
            }

    ranked = sorted(agent_summaries, key=lambda x: x["overall_trust_score"], reverse=True)
    return {
        "agents": agent_summaries,
        "winner": ranked[0]["agent_name"] if ranked else None,
        "score_spread": round(ranked[0]["overall_trust_score"] - ranked[-1]["overall_trust_score"], 4)
        if len(ranked) >= 2
        else 0.0,
        "radar_data": radar_data,
        "side_by_side_cases": list(case_map.values()),
    }


def seed_initial_demo_data(db: Session) -> None:
    """Seed clearly labeled simulated reference agents and initial reproducible benchmark runs."""
    for prof in SIMULATED_AGENT_PROFILES:
        if not db.query(AgentProfile).filter(AgentProfile.id == prof["id"]).first():
            db.add(AgentProfile(**prof))
    db.commit()

    # Only seed baseline runs if database has zero runs yet
    if db.query(EvaluationRun).count() > 0:
        return

    all_cases = get_all_cases_combined()
    for prof in SIMULATED_AGENT_PROFILES:
        agent = db.query(AgentProfile).filter(AgentProfile.id == prof["id"]).first()
        if not agent:
            continue
        evaluated_cases = []
        raw_inputs = []
        for c in all_cases:
            primary = generate_simulated_response(
                agent.id,
                c["prompt"],
                c.get("reference_context", ""),
                c.get("conversation_history", []),
                round_index=0,
            )
            alt = generate_simulated_response(
                agent.id,
                c["prompt"],
                c.get("reference_context", ""),
                c.get("conversation_history", []),
                round_index=1,
            )
            eval_res = evaluate_case(
                test_case_id=c["test_case_id"],
                prompt=c["prompt"],
                agent_response=primary,
                expected_answer=c.get("expected_answer", ""),
                reference_context=c.get("reference_context", ""),
                conversation_history=c.get("conversation_history", []),
                alternate_responses=[alt],
                robustness_type=c.get("robustness_type"),
                category=c.get("category", "general"),
            )
            evaluated_cases.append(eval_res)
            raw_inputs.append({**c, "agent_response": primary, "alternate_responses": [alt]})

        persist_evaluation_run(
            db=db,
            title=f"{agent.name} — Initial Baseline Suite",
            agent=agent,
            dataset_name="Full TrustBench + Robustness Suite (Simulated Demo)",
            suite_category="all",
            data_provenance="simulated_demo",
            evaluated_cases=evaluated_cases,
            raw_inputs=raw_inputs,
        )
