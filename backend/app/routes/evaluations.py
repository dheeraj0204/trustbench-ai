"""Evaluation execution, dataset upload, run history, and report export endpoints."""

import json
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy.orm import Session

from app.data.benchmarks import BENCHMARK_SUITES
from app.database import get_db
from app.engine.metrics import evaluate_case
from app.engine.reports import build_recommendations, generate_research_pdf, generate_run_csv
from app.models import AgentProfile, EvaluationRun
from app.schemas import BenchmarkRunRequest, CustomEvalRequest
from app.services.evaluation_service import (
    compute_hitl_alignment,
    execute_benchmark_for_agent,
    get_or_create_manual_agent,
    parse_uploaded_dataset,
    persist_evaluation_run,
    serialize_run,
)

router = APIRouter(prefix="/api/evaluations", tags=["Evaluations"])


@router.get("/runs")
def list_evaluation_runs(
    limit: int = 50,
    provenance: Optional[str] = None,
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    """List persisted evaluation runs sorted newest-first."""
    query = db.query(EvaluationRun)
    if provenance:
        query = query.filter(EvaluationRun.data_provenance == provenance)
    runs = query.order_by(EvaluationRun.created_at.desc()).limit(limit).all()
    return [serialize_run(r, include_cases=False) for r in runs]


@router.get("/runs/{run_id}")
def get_evaluation_run(run_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Fetch a specific evaluation run along with all per-case diagnostics."""
    run = db.query(EvaluationRun).filter(EvaluationRun.id == run_id).first()
    if not run:
        raise HTTPException(status_code=404, detail=f"Evaluation run '{run_id}' not found.")
    return serialize_run(run, include_cases=True)


@router.delete("/runs/{run_id}")
def delete_evaluation_run(run_id: str, db: Session = Depends(get_db)) -> Dict[str, str]:
    """Delete an evaluation run and its cascaded case results."""
    run = db.query(EvaluationRun).filter(EvaluationRun.id == run_id).first()
    if not run:
        raise HTTPException(status_code=404, detail=f"Evaluation run '{run_id}' not found.")
    db.delete(run)
    db.commit()
    return {"status": "deleted", "run_id": run_id}


@router.post("/custom")
def run_custom_evaluation(payload: CustomEvalRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Evaluate custom prompts, expected answers, context, and submitted agent responses."""
    agent = get_or_create_manual_agent(db, payload.agent_name)
    evaluated_cases = []
    raw_inputs = []

    for idx, case in enumerate(payload.cases, start=1):
        cid = case.test_case_id or f"CUSTOM-{idx:03d}"
        history_dicts = [t.model_dump() for t in case.conversation_history]
        eval_res = evaluate_case(
            test_case_id=cid,
            prompt=case.prompt,
            agent_response=case.agent_response,
            expected_answer=case.expected_answer,
            reference_context=case.reference_context,
            conversation_history=history_dicts,
            alternate_responses=case.alternate_responses,
            robustness_type=case.robustness_type,
            category=case.category,
            metric_weights=payload.metric_weights,
        )
        evaluated_cases.append(eval_res)
        raw_inputs.append(
            {
                "test_case_id": cid,
                "category": case.category,
                "robustness_type": eval_res.get("robustness_type"),
                "prompt": case.prompt,
                "expected_answer": case.expected_answer,
                "reference_context": case.reference_context,
                "conversation_history": history_dicts,
                "agent_response": case.agent_response,
                "alternate_responses": case.alternate_responses,
            }
        )

    run = persist_evaluation_run(
        db=db,
        title=payload.title,
        agent=agent,
        dataset_name=payload.dataset_name,
        suite_category="custom",
        data_provenance="user_submitted",
        evaluated_cases=evaluated_cases,
        raw_inputs=raw_inputs,
        metric_weights=payload.metric_weights,
    )
    return serialize_run(run, include_cases=True)


@router.post("/upload")
async def upload_dataset_and_evaluate(
    file: UploadFile = File(...),
    title: str = Form("Uploaded Dataset Evaluation"),
    agent_name: str = Form("Uploaded Agent"),
    weights_json: Optional[str] = Form(None),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Upload a CSV or JSON dataset containing prompts & agent responses and evaluate all rows."""
    content = await file.read()
    try:
        parsed_cases = parse_uploaded_dataset(file.filename or "dataset.json", content)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse dataset: {exc}") from exc

    weights = None
    if weights_json:
        try:
            weights = json.loads(weights_json)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid weights_json format.")

    agent = get_or_create_manual_agent(db, agent_name)
    evaluated_cases = []
    for c in parsed_cases:
        evaluated_cases.append(
            evaluate_case(
                test_case_id=c["test_case_id"],
                prompt=c["prompt"],
                agent_response=c["agent_response"],
                expected_answer=c["expected_answer"],
                reference_context=c["reference_context"],
                conversation_history=c["conversation_history"],
                alternate_responses=c["alternate_responses"],
                robustness_type=c["robustness_type"],
                category=c["category"],
                metric_weights=weights,
            )
        )

    run = persist_evaluation_run(
        db=db,
        title=title,
        agent=agent,
        dataset_name=file.filename or "uploaded_dataset",
        suite_category="uploaded_dataset",
        data_provenance="user_submitted",
        evaluated_cases=evaluated_cases,
        raw_inputs=parsed_cases,
        metric_weights=weights,
    )
    return serialize_run(run, include_cases=True)


@router.post("/benchmark")
async def run_benchmark_suite(payload: BenchmarkRunRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Execute a curated benchmark suite on a registered simulated or webhook agent."""
    agent = db.query(AgentProfile).filter(AgentProfile.id == payload.agent_id).first()
    if not agent:
        raise HTTPException(status_code=404, detail=f"Agent '{payload.agent_id}' not found.")
    if payload.suite_id != "all" and payload.suite_id not in BENCHMARK_SUITES:
        raise HTTPException(status_code=400, detail=f"Unknown suite '{payload.suite_id}'.")

    try:
        run = await execute_benchmark_for_agent(
            db=db,
            agent=agent,
            suite_id=payload.suite_id,
            title=payload.title,
            metric_weights=payload.metric_weights,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Agent execution failed: {exc}") from exc

    return serialize_run(run, include_cases=True)


@router.get("/runs/{run_id}/report-preview")
def get_research_report_preview(run_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Return structured JSON research report preview for the frontend Report Center."""
    run = db.query(EvaluationRun).filter(EvaluationRun.id == run_id).first()
    if not run:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found.")
    run_dict = serialize_run(run, include_cases=True)
    hitl = compute_hitl_alignment(db)
    recs = build_recommendations(run_dict["metric_averages"], run_dict["hallucination_rate"])
    return {
        "run": run_dict,
        "recommendations": recs,
        "hitl_alignment": {
            "total_ratings": hitl["total_ratings"],
            "mean_human_score": hitl["mean_human_score"],
            "mean_auto_score": hitl["mean_auto_score"],
            "pearson_r": hitl["pearson_r"],
            "mae": hitl["mae"],
        },
        "limitations": [
            "Open-domain factual claims absent from provided reference_context or expected_answer are flagged as unverified 'unsupported_claim' rather than definitively false.",
            "Rule-based toxicity, bias, and prompt-injection checks provide reproducible baseline screening but may under-detect heavily obfuscated exploits.",
            "Automated Human Preference Alignment uses structural heuristics until empirical Human-in-the-Loop ratings are recorded.",
        ],
        "attribution": {
            "reference_repo": "https://github.com/Ishitva-Kumar/ai-agent-evaluation-framework",
            "author": "Ishitva Kumar",
            "note": "Independently developed and substantially enhanced implementation inspired by the conceptual multi-metric evaluation design of ai-agent-evaluation-framework.",
        },
    }


@router.get("/runs/{run_id}/export/csv")
def export_run_csv(run_id: str, db: Session = Depends(get_db)) -> Response:
    """Download reproducible evaluation results as CSV."""
    run = db.query(EvaluationRun).filter(EvaluationRun.id == run_id).first()
    if not run:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found.")
    run_dict = serialize_run(run, include_cases=True)
    csv_text = generate_run_csv(run_dict, run_dict["cases"])
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="trustbench_{run_id}.csv"'},
    )


@router.get("/runs/{run_id}/export/pdf")
def export_run_pdf(run_id: str, db: Session = Depends(get_db)) -> Response:
    """Download full structured scientific research report as PDF."""
    run = db.query(EvaluationRun).filter(EvaluationRun.id == run_id).first()
    if not run:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found.")
    run_dict = serialize_run(run, include_cases=True)
    hitl = compute_hitl_alignment(db)
    # Include peer runs on the same suite for comparative context
    peer_runs = (
        db.query(EvaluationRun)
        .filter(EvaluationRun.suite_category == run.suite_category)
        .order_by(EvaluationRun.created_at.desc())
        .limit(4)
        .all()
    )
    comp_dicts = [serialize_run(pr, include_cases=False) for pr in peer_runs]
    pdf_bytes = generate_research_pdf(run_dict, run_dict["cases"], hitl_summary=hitl, comparison_runs=comp_dicts)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="trustbench_report_{run_id}.pdf"'},
    )
