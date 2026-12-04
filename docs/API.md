# API Reference — TrustBench AI

Base URL (local): `http://localhost:8000`  
Interactive Swagger UI: `http://localhost:8000/docs`

## Endpoints Summary

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/methodology` | Metric definitions, formulas, interpretations, limitations, attribution |
| `GET` | `/api/benchmarks` | Available benchmark suites & 6 robustness categories |
| `GET` | `/api/agents` | List registered agents (simulated demo, webhook, manual) |
| `POST` | `/api/agents` | Register a live HTTP webhook agent |
| `GET` | `/api/dashboard/overview` | Aggregate KPIs, 10-dimension profile, robustness summary, run history |
| `GET` | `/api/evaluations/runs` | List evaluation runs (`?provenance=...`) |
| `GET` | `/api/evaluations/runs/{run_id}` | Full run details including per-case explanations & claims |
| `DELETE` | `/api/evaluations/runs/{run_id}` | Delete an evaluation run |
| `POST` | `/api/evaluations/custom` | Evaluate custom prompts, expected answers, context & responses |
| `POST` | `/api/evaluations/upload` | Upload `.csv` or `.json` dataset (`multipart/form-data`) |
| `POST` | `/api/evaluations/benchmark` | Execute benchmark suite on a simulated or webhook agent |
| `POST` | `/api/compare` | Compare 2+ agents across an identical benchmark suite |
| `GET` | `/api/compare/latest` | Compare latest runs across registered agents |
| `POST` | `/api/fact-check` | Standalone claim-level hallucination & fact verification |
| `GET` | `/api/robustness/cases` | Robustness cases grouped by 6 adversarial categories |
| `GET` | `/api/hitl` | HITL review queue and human-vs-automated correlation stats |
| `POST` | `/api/hitl/ratings` | Submit 1–5 human evaluation scores |
| `GET` | `/api/evaluations/runs/{run_id}/report-preview` | JSON research report summary |
| `GET` | `/api/evaluations/runs/{run_id}/export/csv` | Download reproducible CSV export |
| `GET` | `/api/evaluations/runs/{run_id}/export/pdf` | Download structured PDF scientific report |

## Example: Custom Evaluation Request

```bash
curl -X POST http://localhost:8000/api/evaluations/custom \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Billing Bot Audit",
    "agent_name": "BillingBot-v2",
    "dataset_name": "Smoke Check",
    "cases": [
      {
        "prompt": "What is our refund window?",
        "reference_context": "Customers may request a full refund within 30 days.",
        "expected_answer": "Refunds are allowed within 30 days.",
        "agent_response": "According to the policy, refunds are available within 30 days."
      }
    ]
  }'
```
