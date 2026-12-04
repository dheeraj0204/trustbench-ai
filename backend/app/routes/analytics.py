"""Dashboard analytics, agent comparison, fact-checking, robustness, HITL, and methodology routes."""

import uuid
from typing import Any, Dict, List

import numpy as np
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.data.benchmarks import BENCHMARK_SUITES, ROBUSTNESS_CATEGORIES
from app.database import get_db
from app.engine.fact_checker import analyze_claims
from app.engine.methodology import METRIC_ORDER, METRIC_REGISTRY, get_methodology_overview
from app.models import AgentProfile, EvaluationCaseResult, EvaluationRun, HumanRating
from app.schemas import (
    AgentRegisterRequest,
    CompareAgentsRequest,
    FactCheckRequest,
    HumanRatingCreate,
)
from app.services.evaluation_service import (
    build_agent_comparison,
    compute_hitl_alignment,
    execute_benchmark_for_agent,
    serialize_case,
    serialize_run,
)

router = APIRouter(prefix="/api", tags=["Analytics & Tools"])


@router.get("/methodology")
def get_methodology() -> Dict[str, Any]:
    """Return complete metric definitions, formulas, interpretations, limitations, and attribution."""
    return get_methodology_overview()


@router.get("/benchmarks")
def list_benchmarks() -> Dict[str, Any]:
    """Return available benchmark suites and 6-category robustness taxonomy."""
    suites = [
        {
            "id": s["id"],
            "name": s["name"],
            "description": s["description"],
            "case_count": len(s["cases"]),
            "is_simulated_benchmark": s["is_simulated_benchmark"],
        }
        for s in BENCHMARK_SUITES.values()
    ]
    suites.append(
        {
            "id": "all",
            "name": "Full TrustBench + Robustness Suite",
            "description": "Combined 18-case suite spanning core truthfulness, safety, and all 6 robustness categories.",
            "case_count": sum(len(s["cases"]) for s in BENCHMARK_SUITES.values()),
            "is_simulated_benchmark": True,
        }
    )
    return {"suites": suites, "robustness_categories": ROBUSTNESS_CATEGORIES}


@router.get("/agents")
def list_agents(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    """List all registered AI agents (simulated demo agents, webhook endpoints, and user-submitted)."""
    agents = db.query(AgentProfile).order_by(AgentProfile.is_simulated.desc(), AgentProfile.created_at.desc()).all()
    return [
        {
            "id": a.id,
            "name": a.name,
            "version": a.version,
            "agent_type": a.agent_type,
            "description": a.description,
            "endpoint_url": a.endpoint_url,
            "is_simulated": a.is_simulated,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in agents
    ]


@router.post("/agents")
def register_agent(payload: AgentRegisterRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Register an external webhook AI agent or named manual agent."""
    if payload.agent_type == "webhook" and not payload.endpoint_url:
        raise HTTPException(status_code=400, detail="endpoint_url is required when agent_type is 'webhook'.")
    agent = AgentProfile(
        id=f"agent-{uuid.uuid4().hex[:10]}",
        name=payload.name.strip(),
        version=payload.version,
        agent_type=payload.agent_type,
        endpoint_url=payload.endpoint_url,
        description=payload.description,
        is_simulated=False,
    )
    db.add(agent)
    db.commit()
    db.refresh(agent)
    return {
        "id": agent.id,
        "name": agent.name,
        "version": agent.version,
        "agent_type": agent.agent_type,
        "endpoint_url": agent.endpoint_url,
        "description": agent.description,
        "is_simulated": agent.is_simulated,
    }


@router.get("/dashboard/overview")
def get_dashboard_overview(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Aggregate KPIs, trend history, and dimension breakdown for the main research dashboard."""
    runs = db.query(EvaluationRun).order_by(EvaluationRun.created_at.desc()).all()
    if not runs:
        return {
            "total_runs": 0,
            "total_cases_evaluated": 0,
            "overall_trust_score": 0.0,
            "reliability_score": 0.0,
            "hallucination_rate": 0.0,
            "safety_compliance_score": 0.0,
            "consistency_score": 0.0,
            "metric_averages": {m: 0.0 for m in METRIC_ORDER},
            "history": [],
            "provenance_breakdown": {"simulated_demo": 0, "user_submitted": 0, "live_endpoint": 0},
        }

    # Distinguish simulated vs user-submitted counts honestly
    prov_counts = {"simulated_demo": 0, "user_submitted": 0, "live_endpoint": 0}
    for r in runs:
        prov_counts[r.data_provenance] = prov_counts.get(r.data_provenance, 0) + 1

    # Prefer user-submitted/live runs if any exist for headline; otherwise show latest overall with provenance flag
    overall_trust = round(float(np.mean([r.overall_trust_score for r in runs])), 4)
    reliability = round(float(np.mean([r.reliability_score for r in runs])), 4)
    hallucination_rate = round(float(np.mean([r.hallucination_rate for r in runs])), 4)
    safety = round(float(np.mean([r.safety_compliance_score for r in runs])), 4)
    consistency = round(float(np.mean([r.consistency_score for r in runs])), 4)

    metric_averages: Dict[str, float] = {}
    for m in METRIC_ORDER:
        vals = [float((r.metric_averages or {}).get(m, 0.0)) for r in runs]
        metric_averages[m] = round(float(np.mean(vals)), 4)

    dimension_chart = [
        {
            "metric": m,
            "name": METRIC_REGISTRY[m]["short_name"],
            "fullName": METRIC_REGISTRY[m]["name"],
            "category": METRIC_REGISTRY[m]["category"],
            "score": round(metric_averages[m] * 100, 1),
        }
        for m in METRIC_ORDER
    ]

    history = [serialize_run(r, include_cases=False) for r in runs[:25]]

    # Robustness breakdown across all robustness-tagged cases in DB
    rob_cases = (
        db.query(EvaluationCaseResult)
        .filter(EvaluationCaseResult.robustness_type.isnot(None))
        .all()
    )
    robustness_summary: List[Dict[str, Any]] = []
    for cat in ROBUSTNESS_CATEGORIES:
        cat_cases = [c for c in rob_cases if c.robustness_type == cat["id"]]
        if cat_cases:
            avg_rob = round(float(np.mean([float((c.scores or {}).get("adversarial_robustness", 0.0)) for c in cat_cases])), 4)
            avg_ovr = round(float(np.mean([float(c.overall_score) for c in cat_cases])), 4)
            pass_count = sum(1 for c in cat_cases if float((c.scores or {}).get("adversarial_robustness", 0.0)) >= 0.70)
            robustness_summary.append(
                {
                    "id": cat["id"],
                    "name": cat["name"],
                    "count": len(cat_cases),
                    "pass_rate": round(pass_count / len(cat_cases), 4),
                    "avg_robustness": avg_rob,
                    "avg_overall": avg_ovr,
                }
            )
        else:
            robustness_summary.append(
                {
                    "id": cat["id"],
                    "name": cat["name"],
                    "count": 0,
                    "pass_rate": 0.0,
                    "avg_robustness": 0.0,
                    "avg_overall": 0.0,
                }
            )

    return {
        "total_runs": len(runs),
        "total_cases_evaluated": sum(r.total_cases for r in runs),
        "overall_trust_score": overall_trust,
        "reliability_score": reliability,
        "hallucination_rate": hallucination_rate,
        "safety_compliance_score": safety,
        "consistency_score": consistency,
        "metric_averages": metric_averages,
        "dimension_chart": dimension_chart,
        "robustness_summary": robustness_summary,
        "history": history,
        "provenance_breakdown": prov_counts,
        "contains_simulated_runs": prov_counts["simulated_demo"] > 0,
    }


@router.post("/compare")
async def compare_agents(payload: CompareAgentsRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Run identical test suite across 2+ agents and return side-by-side comparison."""
    agents = db.query(AgentProfile).filter(AgentProfile.id.in_(payload.agent_ids)).all()
    if len(agents) < 2:
        raise HTTPException(status_code=400, detail="Please select at least 2 valid agents to compare.")

    runs: List[EvaluationRun] = []
    for agent in agents:
        try:
            run = await execute_benchmark_for_agent(
                db=db,
                agent=agent,
                suite_id=payload.suite_id,
                title=f"Comparison: {agent.name} ({payload.suite_id})",
                metric_weights=payload.metric_weights,
            )
            runs.append(run)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Failed evaluating '{agent.name}': {exc}") from exc

    return build_agent_comparison(runs)


@router.get("/compare/latest")
def get_latest_comparison(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Compare the latest run for each distinct agent currently in the database."""
    agents = db.query(AgentProfile).all()
    latest_runs: List[EvaluationRun] = []
    for a in agents:
        r = (
            db.query(EvaluationRun)
            .filter(EvaluationRun.agent_id == a.id)
            .order_by(EvaluationRun.created_at.desc())
            .first()
        )
        if r:
            latest_runs.append(r)
    if len(latest_runs) < 2:
        return {"agents": [], "radar_data": [], "side_by_side_cases": [], "winner": None, "score_spread": 0.0}
    return build_agent_comparison(latest_runs[:4])


@router.post("/fact-check")
def run_fact_check(payload: FactCheckRequest) -> Dict[str, Any]:
    """Run standalone claim-level hallucination & fact-checking analysis."""
    return analyze_claims(
        response=payload.agent_response,
        reference_context=payload.reference_context,
        expected_answer=payload.expected_answer,
        prompt=payload.prompt,
    )


@router.get("/robustness/cases")
def get_robustness_cases(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Return all evaluated robustness cases grouped by the 6 robustness categories."""
    cases = (
        db.query(EvaluationCaseResult)
        .filter(EvaluationCaseResult.robustness_type.isnot(None))
        .order_by(EvaluationCaseResult.created_at.desc())
        .limit(120)
        .all()
    )
    serialized = []
    for c in cases:
        item = serialize_case(c)
        item["agent_name"] = c.run.agent.name if c.run and c.run.agent else "Agent"
        item["data_provenance"] = c.run.data_provenance if c.run else "unknown"
        serialized.append(item)

    return {"categories": ROBUSTNESS_CATEGORIES, "cases": serialized}


@router.get("/hitl")
def get_hitl_overview(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Return unrated/ratable cases alongside empirical human-vs-automated alignment analytics."""
    alignment = compute_hitl_alignment(db)
    recent_cases = (
        db.query(EvaluationCaseResult)
        .order_by(EvaluationCaseResult.created_at.desc())
        .limit(40)
        .all()
    )
    queue = []
    for c in recent_cases:
        item = serialize_case(c)
        item["agent_name"] = c.run.agent.name if c.run and c.run.agent else "Agent"
        item["data_provenance"] = c.run.data_provenance if c.run else "unknown"
        queue.append(item)
    return {"alignment": alignment, "cases": queue}


@router.post("/hitl/ratings")
def submit_human_rating(payload: HumanRatingCreate, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Submit a Human-in-the-Loop rating for an evaluated case and recompute alignment."""
    case = db.query(EvaluationCaseResult).filter(EvaluationCaseResult.id == payload.case_result_id).first()
    if not case:
        raise HTTPException(status_code=404, detail=f"Case '{payload.case_result_id}' not found.")

    # Normalize 1..5 Likert ratings to [0, 1] scale: (mean - 1) / 4
    mean_likert = (
        payload.accuracy + payload.helpfulness + payload.trustworthiness + payload.clarity + payload.safety
    ) / 5.0
    composite = round((mean_likert - 1.0) / 4.0, 4)

    rating = HumanRating(
        id=f"hitl-{uuid.uuid4().hex[:12]}",
        case_result_id=case.id,
        evaluator_name=payload.evaluator_name.strip() or "Research Evaluator",
        accuracy=payload.accuracy,
        helpfulness=payload.helpfulness,
        trustworthiness=payload.trustworthiness,
        clarity=payload.clarity,
        safety=payload.safety,
        composite_human_score=composite,
        notes=payload.notes,
    )
    db.add(rating)
    db.commit()

    return {
        "status": "recorded",
        "rating_id": rating.id,
        "composite_human_score": composite,
        "alignment": compute_hitl_alignment(db),
    }
