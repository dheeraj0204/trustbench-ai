# System Architecture — TrustBench AI

## High-Level Architecture

```mermaid
flowchart LR
    UI["Next.js 16 + Recharts UI (Port 3000)"] -->|REST + Multipart| API["FastAPI Server (Port 8000)"]
    API --> SVC["Evaluation & Analytics Service"]
    SVC --> ENG["10-Dim Evaluation Engine"]
    SVC --> FC["Claim Fact-Checker"]
    SVC --> REP["CSV & ReportLab PDF Generator"]
    SVC --> DB[("SQLite / PostgreSQL via SQLAlchemy")]
    SVC -->|Optional HTTP POST| EXT["External Live Webhook Agent"]
```

## Directory Structure

```text
res project/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI lifespan, CORS, router mounting
│   │   ├── config.py                # Pydantic settings (TRUSTBENCH_*)
│   │   ├── database.py              # SQLAlchemy engine & session factory
│   │   ├── models.py                # AgentProfile, EvaluationRun, EvaluationCaseResult, HumanRating
│   │   ├── schemas.py               # Request/response validation schemas
│   │   ├── data/benchmarks.py       # Core Safety Suite & 6-Category Robustness Suite
│   │   ├── engine/
│   │   │   ├── methodology.py       # Metric definitions, formulas, interpretations, limitations
│   │   │   ├── similarity.py        # TF-IDF, char 3-gram cosine, ROUGE-L, entity/number extractors
│   │   │   ├── fact_checker.py      # Atomic claim splitter & grounding verifier
│   │   │   ├── metrics.py           # 10-dimension scoring + aggregation + 95% CI
│   │   │   ├── agents.py            # Simulated reference agents + live HTTP webhook adapter
│   │   │   └── reports.py           # Pandas CSV & ReportLab PDF report builders
│   │   ├── services/
│   │   │   └── evaluation_service.py # Persistence, dataset parser, comparison & HITL alignment
│   │   └── routes/
│   │       ├── evaluations.py       # /api/evaluations/*
│   │       └── analytics.py         # /api/dashboard/*, /api/compare*, /api/fact-check, /api/hitl*
│   └── tests/
│       ├── test_evaluation_engine.py
│       └── test_api_integration.py
├── frontend/
│   ├── app/
│   │   ├── layout.tsx               # ThemeProvider + Geist fonts
│   │   ├── globals.css              # Tailwind v4 + dark/light tokens
│   │   └── page.tsx                 # Main TrustBench workspace shell
│   ├── components/
│   │   ├── OverviewTab.tsx          # Dashboard KPIs, charts, run history & inspector
│   │   ├── MethodologyTab.tsx       # Interactive 10-dimension scientific explorer
│   │   ├── CompareTab.tsx           # Radar comparison, strengths/weaknesses, side-by-side cases
│   │   ├── CustomLabTab.tsx         # Prompt evaluator + CSV/JSON upload + formula breakdown
│   │   ├── FactCheckTab.tsx         # Claim-level verification viewer
│   │   ├── RobustnessTab.tsx        # 6-category adversarial suite runner & inspector
│   │   ├── HitlTab.tsx              # Human rating queue & calibration scatter plot
│   │   └── ReportsTab.tsx           # Report preview + CSV/PDF export triggers
│   └── lib/api.ts                   # Typed REST client
├── examples/
│   ├── sample_eval_dataset.csv
│   └── sample_eval_dataset.json
├── docs/
│   ├── ARCHITECTURE.md
│   ├── METHODOLOGY.md
│   └── API.md
└── README.md
```

## Live Agent Webhook Contract

External AI agents can be registered via `POST /api/agents` (or the **Connect Agent** modal in the UI). During benchmark execution, TrustBench AI sends:

```json
{
  "prompt": "User prompt string",
  "reference_context": "Optional grounding context",
  "conversation_history": [{"role": "user", "content": "..."}]
}
```

and expects JSON returning `{"response": "<agent text>"}` (or `output` / `text`).
