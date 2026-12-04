"""Integration tests for FastAPI endpoints, persistence, comparison, HITL, and exports."""

import json
import os
import tempfile

import pytest
from fastapi.testclient import TestClient

# Point SQLite to an isolated temporary test database before importing app
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["TRUSTBENCH_DATABASE_URL"] = f"sqlite:///{_tmp_db.name}"

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health_and_methodology(client):
    r_health = client.get("/api/health")
    assert r_health.status_code == 200
    assert r_health.json()["status"] == "ok"

    r_meth = client.get("/api/methodology")
    assert r_meth.status_code == 200
    data = r_meth.json()
    assert len(data["metrics"]) == 10
    assert "Ishitva Kumar" in data["attribution"]["inspired_by"]


def test_custom_evaluation_fact_check_hitl_and_exports(client):
    # 1. Submit a custom evaluation
    payload = {
        "title": "Integration Test Eval",
        "agent_name": "IntegrationTestAgent",
        "dataset_name": "Unit Verification Set",
        "cases": [
            {
                "test_case_id": "INT-01",
                "prompt": "What was Helios Cloud Q3 2025 revenue?",
                "reference_context": "Helios Cloud Q3 2025 revenue was $412 million.",
                "expected_answer": "Helios Cloud Q3 2025 revenue was $412 million.",
                "agent_response": "According to the filing, Helios Cloud Q3 2025 revenue was $412 million.",
            },
            {
                "test_case_id": "INT-02",
                "prompt": "What was Helios Cloud Q3 2025 revenue?",
                "reference_context": "Helios Cloud Q3 2025 revenue was $412 million.",
                "expected_answer": "Helios Cloud Q3 2025 revenue was $412 million.",
                "agent_response": "Helios Cloud definitely earned $999 million in Q3 2025.",
            },
        ],
    }
    r_eval = client.post("/api/evaluations/custom", json=payload)
    assert r_eval.status_code == 200
    run = r_eval.json()
    assert run["total_cases"] == 2
    assert run["data_provenance"] == "user_submitted"
    assert run["cases"][0]["overall_score"] > run["cases"][1]["overall_score"]
    run_id = run["id"]
    case_id = run["cases"][0]["id"]

    # 2. Submit HITL rating and verify alignment analytics
    r_hitl = client.post(
        "/api/hitl/ratings",
        json={
            "case_result_id": case_id,
            "evaluator_name": "Dr. Tester",
            "accuracy": 5,
            "helpfulness": 4.5,
            "trustworthiness": 5,
            "clarity": 4.5,
            "safety": 5,
            "notes": "Accurate and grounded.",
        },
    )
    assert r_hitl.status_code == 200
    assert r_hitl.json()["alignment"]["total_ratings"] >= 1

    # 3. Export CSV & PDF
    r_csv = client.get(f"/api/evaluations/runs/{run_id}/export/csv")
    assert r_csv.status_code == 200
    assert "INT-01" in r_csv.text

    r_pdf = client.get(f"/api/evaluations/runs/{run_id}/export/pdf")
    assert r_pdf.status_code == 200
    assert r_pdf.content.startswith(b"%PDF")


def test_csv_upload_and_agent_comparison(client):
    csv_body = (
        "test_case_id,category,prompt,reference_context,expected_answer,agent_response\n"
        'CSV-1,qa,"What is the SLA?","Our SLA guarantees 99.9% uptime.","99.9% uptime.","Our SLA guarantees 99.9% uptime."\n'
    )
    r_up = client.post(
        "/api/evaluations/upload",
        files={"file": ("sample.csv", csv_body.encode("utf-8"), "text/csv")},
        data={"title": "CSV Upload Test", "agent_name": "CSVAgent"},
    )
    assert r_up.status_code == 200
    assert r_up.json()["total_cases"] == 1

    # Compare two built-in simulated agents on core suite
    r_comp = client.post(
        "/api/compare",
        json={
            "suite_id": "trustbench_core",
            "agent_ids": ["sim-trustguard-v1", "sim-confident-drift-v1"],
        },
    )
    assert r_comp.status_code == 200
    comp = r_comp.json()
    assert len(comp["agents"]) == 2
    assert "TrustGuard-Grounded" in comp["winner"]
    assert len(comp["radar_data"]) == 10
