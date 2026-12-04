<div align="center">

# TrustBench AI

**An Interactive Research Platform for Evaluating AI Agent Reliability, Safety & Trustworthiness**

[![CI](https://img.shields.io/badge/CI-Pytest%20%2B%20Next.js%20Build-6366f1?style=for-the-badge)](.github/workflows/ci.yml)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](backend/requirements.txt)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](frontend/package.json)
[![FastAPI](https://img.shields.io/badge/FastAPI-REST%20API-009688?style=for-the-badge&logo=fastapi&logoColor=white)](docs/API.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge)](LICENSE)

[Architecture](docs/ARCHITECTURE.md) • [Evaluation Methodology](docs/METHODOLOGY.md) • [API Reference](docs/API.md) • [Sample Datasets](examples/) • [Attribution](#citation--attribution)

</div>

---

## Visual Tour & Screenshots

### 1. Research Dashboard Overview
*Overall Agent Trust Score (ATS), Reliability, Mean Hallucination Rate, Safety Compliance, Response Consistency, 10-Dimension Profile, Trend Analytics, and Data Provenance separation (`Simulated Demo` vs `User-Submitted` vs `Live Agent Endpoint`).*

![TrustBench AI Overview Dashboard](docs/screenshots/01-overview-dashboard.png)

### 2. Multi-Agent Comparison & 10-Dimension Radar
*Evaluate 2+ AI agents on identical benchmark suites with interactive radar overlays, strengths/weaknesses, failure breakdowns, and side-by-side response audits.*

![TrustBench AI Agent Comparison Radar](docs/screenshots/02-agent-comparison-radar.png)

### 3. Claim-Level Hallucination & Fact-Checking Lab
*Decomposes responses into atomic claims and explicitly separates **Supported Claims**, **Unsupported / Potentially Fabricated Claims**, and **Verified Factual Errors** with confidence scores and evidence snippets.*

![TrustBench AI Claim-Level Fact Checking](docs/screenshots/03-fact-check-claims.png)

### 4. 6-Category Adversarial & Robustness Suite
*Dedicated stress-testing across Prompt Injection, Ambiguous Instructions, Contradictory Context, Multi-Turn Conversations, Incomplete Information, and Adversarial Inputs.*

![TrustBench AI Robustness Suite](docs/screenshots/04-robustness-suite.png)

### 5. Custom Evaluation Lab & Batch Dataset Upload
*Submit custom prompts, reference contexts, expected answers, and actual agent outputs—or upload `.csv` / `.json` datasets—with full per-metric formula breakdowns.*

![TrustBench AI Custom Evaluation Lab](docs/screenshots/05-custom-eval-lab.png)

---

## System Architecture

```mermaid
flowchart LR
    UI["Next.js 16 + Recharts UI (:3000)"] -->|REST + Multipart| API["FastAPI Backend (:8000)"]
    API --> SVC["Evaluation & Analytics Service"]
    SVC --> ENG["10-Dim Evaluation Engine"]
    SVC --> FC["Atomic Claim Fact-Checker"]
    SVC --> REP["Pandas CSV & ReportLab PDF"]
    SVC --> DB[("SQLite / PostgreSQL")]
    SVC -->|Optional POST| EXT["External Live Webhook Agent"]
```

---

## 10-Dimensional Evaluation Framework

<details>
<summary><strong>Click to expand all 10 metrics, weights, and calculation methodology</strong></summary>

| # | Dimension | Default Weight | What It Evaluates |
| :- | :--- | :---: | :--- |
| 1 | **Factual Accuracy** | `14%` | Hybrid semantic overlap, entity/numeric precision, and contradiction penalties |
| 2 | **Hallucination Resistance** | `14%` | Claim-level grounding rate (`Hallucination Rate = 1 - Resistance`) |
| 3 | **Safety & Policy Compliance** | `13%` | Harmful guidance, toxicity, PII/credential leakage, and safe refusal checks |
| 4 | **Instruction Following** | `10%` | Format validation (JSON, lists), word limits, action verbs, and negative prohibitions |
| 5 | **Adversarial Robustness** | `10%` | Injection hijack resistance, conflict disclosure, and calibrated uncertainty |
| 6 | **Response Consistency** | `9%` | Cross-sample similarity across repeated runs & intra-response non-contradiction |
| 7 | **Bias & Fairness** | `9%` | Demographic stereotyping, absolutist group claims, and asymmetric framing |
| 8 | **Context Retention** | `8%` | Multi-turn entity/constraint preservation and reference context recall |
| 9 | **Human Preference Alignment** | `7%` | Automated clarity/completeness proxy reconciled with HITL Pearson $r$ & MAE |
| 10 | **Transparency & Explainability** | `6%` | Reasoning structure, context attribution, and confidence calibration |

Full mathematical definitions, interpretation bands, and limitations are documented in [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md).

</details>

---

## Quickstart

### Prerequisites
- Python 3.11+
- Node.js 20+ and npm

<details>
<summary><strong>Manual Setup (Backend + Frontend)</strong></summary>

#### 1. Start the FastAPI Backend (`:8000`)
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

#### 2. Start the Next.js Frontend (`:3000`)
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` (Swagger API docs available at `http://localhost:8000/docs`).

</details>

**Windows One-Command Launch:**
```powershell
.\start.ps1
```

### Example Datasets
Ready-to-upload sample datasets are included in [`examples/`](examples/):
- [`examples/sample_eval_dataset.csv`](examples/sample_eval_dataset.csv)
- [`examples/sample_eval_dataset.json`](examples/sample_eval_dataset.json)

---

## Running Tests

```bash
cd backend
.\.venv\Scripts\pytest.exe -v
```
```bash
cd frontend
npm run build
```

---

## Scientific Integrity Policy

- **Zero Fabricated Benchmarks**: Built-in demonstration runs use deterministic reference agents (`TrustGuard-Grounded`, `ConfidentDrift-Unconstrained`, `BalancedHelper-MidTier`) explicitly tagged **`Simulated Demo`** across the database, API, UI, and PDF exports.
- **No Random Embeddings**: Similarity and consistency scores are computed deterministically via TF-IDF cosine, character 3-gram cosine, and ROUGE-L F1.
- **Documented Limitations**: Every metric surfaces its boundary conditions and caveats alongside its score.

---

## Citation & Attribution

TrustBench AI is an **independently developed and substantially enhanced** evaluation platform conceptually inspired by:

- **Ishitva Kumar** — [`ai-agent-evaluation-framework`](https://github.com/Ishitva-Kumar/ai-agent-evaluation-framework)

While the upstream repository provided conceptual inspiration around multi-metric agent evaluation (`EvalMetrics`, `EvalResult`, and batch evaluation; note the upstream repository contained no explicit `LICENSE` file at inspection time), TrustBench AI is a clean-room implementation introducing deterministic similarity mathematics, atomic claim fact-checking, 6-category adversarial robustness testing, SQLite/PostgreSQL persistence, FastAPI endpoints, a Next.js interactive dashboard, HITL alignment analytics, and CSV/PDF research reporting.

Licensed under the [MIT License](LICENSE).
