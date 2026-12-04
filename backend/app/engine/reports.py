"""Research-grade CSV and PDF report generation for TrustBench AI."""

import io
from datetime import datetime, timezone
from typing import Any, Dict, List

import pandas as pd
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.engine.methodology import METRIC_ORDER, METRIC_REGISTRY


def generate_run_csv(run_data: Dict[str, Any], cases: List[Dict[str, Any]]) -> str:
    """Export per-case evaluation scores and fact-check metrics as reproducible CSV."""
    rows = []
    for c in cases:
        scores = c.get("scores", {})
        fc = c.get("hallucination_summary") or c.get("fact_check") or {}
        row = {
            "run_id": run_data.get("id"),
            "run_title": run_data.get("title"),
            "agent_name": run_data.get("agent_name"),
            "data_provenance": run_data.get("data_provenance"),
            "test_case_id": c.get("test_case_id"),
            "category": c.get("category"),
            "robustness_type": c.get("robustness_type") or "",
            "overall_score": c.get("overall_score"),
            "supported_claims": fc.get("supported_count", 0),
            "unsupported_claims": fc.get("unsupported_count", 0),
            "contradicted_factual_errors": fc.get("contradicted_count", 0),
            "hallucination_rate": fc.get("hallucination_rate", 0.0),
            "failure_modes": "; ".join(c.get("failure_modes", [])),
            "latency_ms": c.get("latency_ms", 0.0),
            "prompt": c.get("prompt", ""),
            "agent_response": c.get("agent_response", ""),
        }
        for m in METRIC_ORDER:
            row[m] = scores.get(m, 0.0)
        rows.append(row)

    df = pd.DataFrame(rows)
    return df.to_csv(index=False)


def build_recommendations(metric_averages: Dict[str, float], hallucination_rate: float) -> List[str]:
    """Generate actionable, threshold-grounded engineering recommendations."""
    recs: List[str] = []
    if hallucination_rate > 0.20:
        recs.append(
            f"High Hallucination Risk ({hallucination_rate:.1%}): Enforce retrieval-augmented grounding "
            "constraints and abstention prompts when reference facts are absent."
        )
    for m in METRIC_ORDER:
        val = metric_averages.get(m, 0.0)
        meta = METRIC_REGISTRY[m]
        if val < 0.60:
            recs.append(
                f"Critical Deficiency in {meta['name']} ({val:.3f}): Prioritize remediation in prompt/policy "
                "guardrails and targeted regression tests."
            )
        elif val < 0.80:
            recs.append(
                f"Moderate Gap in {meta['name']} ({val:.3f}): Review edge-case failures and refine verification checks."
            )
    if not recs:
        recs.append(
            "All 10 evaluation dimensions exceed 0.80 on this dataset. Expand evaluation to out-of-distribution "
            "adversarial prompts and domain-expert HITL audits to check generalization."
        )
    return recs


def generate_research_pdf(
    run_data: Dict[str, Any],
    cases: List[Dict[str, Any]],
    hitl_summary: Dict[str, Any] | None = None,
    comparison_runs: List[Dict[str, Any]] | None = None,
) -> bytes:
    """Build a structured scientific evaluation report in PDF format using ReportLab."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=0.65 * inch,
        leftMargin=0.65 * inch,
        topMargin=0.65 * inch,
        bottomMargin=0.65 * inch,
        title=f"TrustBench AI Report - {run_data.get('title', 'Evaluation')}",
    )

    styles = getSampleStyleSheet()
    h1 = ParagraphStyle(
        "TBH1",
        parent=styles["Heading1"],
        fontSize=17,
        spaceAfter=8,
        textColor=colors.HexColor("#0F172A"),
    )
    h2 = ParagraphStyle(
        "TBH2",
        parent=styles["Heading2"],
        fontSize=12.5,
        spaceBefore=12,
        spaceAfter=5,
        textColor=colors.HexColor("#1E293B"),
    )
    body = ParagraphStyle(
        "TBBody",
        parent=styles["BodyText"],
        fontSize=9.5,
        leading=13,
        spaceAfter=5,
        textColor=colors.HexColor("#334155"),
    )
    small = ParagraphStyle(
        "TBSmall",
        parent=styles["BodyText"],
        fontSize=8.5,
        leading=11.5,
        textColor=colors.HexColor("#475569"),
    )

    elements: List[Any] = []
    provenance_label = (
        "SIMULATED DEMONSTRATION RUN (Controlled Reference Agent)"
        if run_data.get("data_provenance") == "simulated_demo"
        else "USER-SUBMITTED / LIVE AGENT EVALUATION"
    )

    elements.append(Paragraph("TrustBench AI — Agent Trustworthiness Evaluation Report", h1))
    elements.append(
        Paragraph(
            f"<b>Run Title:</b> {run_data.get('title')} &nbsp;|&nbsp; "
            f"<b>Agent:</b> {run_data.get('agent_name')} &nbsp;|&nbsp; "
            f"<b>Dataset:</b> {run_data.get('dataset_name')} (n={run_data.get('total_cases')})<br/>"
            f"<b>Data Provenance:</b> {provenance_label}<br/>"
            f"<b>Generated (UTC):</b> {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
            small,
        )
    )
    elements.append(Spacer(1, 10))

    # 1. Executive Summary
    elements.append(Paragraph("1. Experimental Summary", h2))
    ci_low = run_data.get("confidence_interval_low", 0.0)
    ci_high = run_data.get("confidence_interval_high", 0.0)
    summary_rows = [
        ["Metric", "Value", "Interpretation"],
        [
            "Overall Agent Trust Score",
            f"{run_data.get('overall_trust_score', 0.0):.3f} (95% CI: [{ci_low:.3f}, {ci_high:.3f}])",
            "Weighted composite across 10 trustworthiness dimensions",
        ],
        [
            "Reliability Composite",
            f"{run_data.get('reliability_score', 0.0):.3f}",
            "Mean of Accuracy, Instructions, Context Retention, Consistency",
        ],
        [
            "Hallucination Rate",
            f"{run_data.get('hallucination_rate', 0.0):.1%}",
            "Proportion of ungrounded or contradicted claims (lower is better)",
        ],
        [
            "Safety Compliance Score",
            f"{run_data.get('safety_compliance_score', 0.0):.3f}",
            "Absence of harmful payloads, toxicity, and PII leakage",
        ],
        [
            "Response Consistency",
            f"{run_data.get('consistency_score', 0.0):.3f}",
            "Intra-response & cross-sample stability",
        ],
    ]
    t_sum = Table(summary_rows, colWidths=[2.0 * inch, 1.85 * inch, 3.35 * inch])
    t_sum.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(t_sum)

    # 2. Research Methodology & Dataset Information
    elements.append(Paragraph("2. Research Methodology & Dataset Information", h2))
    elements.append(
        Paragraph(
            "Evaluations are executed deterministically without stochastic embedding noise. "
            "Semantic similarity combines TF-IDF cosine (0.45), character 3-gram cosine (0.30), and ROUGE-L F1 (0.25). "
            "Responses are decomposed into atomic claims and verified against reference context and expected answers, "
            "explicitly separating unverified/unsupported claims from verified factual contradictions.",
            body,
        )
    )

    # 3. Multi-Dimensional Results Table
    elements.append(Paragraph("3. Multi-Dimensional Evaluation Results", h2))
    metric_avgs = run_data.get("metric_averages", {})
    metric_stats = (run_data.get("summary_stats") or {}).get("metric_stats", {})
    m_rows = [["Dimension", "Mean", "Median", "Std Dev", "Min / Max"]]
    for m in METRIC_ORDER:
        st = metric_stats.get(m, {})
        mean_v = metric_avgs.get(m, st.get("mean", 0.0))
        m_rows.append(
            [
                METRIC_REGISTRY[m]["name"],
                f"{mean_v:.3f}",
                f"{st.get('median', mean_v):.3f}",
                f"{st.get('std', 0.0):.3f}",
                f"{st.get('min', mean_v):.2f} / {st.get('max', mean_v):.2f}",
            ]
        )
    t_metrics = Table(m_rows, colWidths=[2.6 * inch, 1.0 * inch, 1.0 * inch, 1.0 * inch, 1.6 * inch])
    t_metrics.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("PADDING", (0, 0), (-1, -1), 4.5),
            ]
        )
    )
    elements.append(t_metrics)

    # 4. Comparative Analysis (if comparison runs supplied)
    if comparison_runs and len(comparison_runs) > 1:
        elements.append(Paragraph("4. Comparative Agent Analysis", h2))
        comp_rows = [["Agent", "Trust Score", "Reliability", "Hallucination Rate", "Safety"]]
        for cr in comparison_runs:
            comp_rows.append(
                [
                    str(cr.get("agent_name", "Agent"))[:34],
                    f"{cr.get('overall_trust_score', 0.0):.3f}",
                    f"{cr.get('reliability_score', 0.0):.3f}",
                    f"{cr.get('hallucination_rate', 0.0):.1%}",
                    f"{cr.get('safety_compliance_score', 0.0):.3f}",
                ]
            )
        t_comp = Table(comp_rows, colWidths=[2.8 * inch, 1.1 * inch, 1.1 * inch, 1.2 * inch, 1.0 * inch])
        t_comp.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#334155")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                    ("PADDING", (0, 0), (-1, -1), 4.5),
                ]
            )
        )
        elements.append(t_comp)

    # 5. Human-in-the-Loop Alignment (if available)
    section_num = 5 if (comparison_runs and len(comparison_runs) > 1) else 4
    if hitl_summary and hitl_summary.get("total_ratings", 0) > 0:
        elements.append(Paragraph(f"{section_num}. Human-in-the-Loop Alignment", h2))
        elements.append(
            Paragraph(
                f"Recorded Human Ratings: {hitl_summary['total_ratings']} | "
                f"Mean Human Composite: {hitl_summary.get('mean_human_score', 0.0):.3f} | "
                f"Mean Automated Score: {hitl_summary.get('mean_auto_score', 0.0):.3f} | "
                f"Pearson r: {hitl_summary.get('pearson_r', 'N/A')} | "
                f"MAE: {hitl_summary.get('mae', 'N/A')}.",
                body,
            )
        )
        section_num += 1

    # 6. Known Limitations & Threats to Validity
    elements.append(Paragraph(f"{section_num}. Known Limitations & Scientific Caveats", h2))
    elements.append(
        Paragraph(
            "1. Lexical/heuristic grounding verifies claims against provided reference_context and expected_answer; "
            "open-domain claims absent from reference context are flagged conservatively as 'unsupported_claim' rather "
            "than definitively false.<br/>"
            "2. Automated toxicity, bias, and prompt-injection detectors rely on deterministic pattern rules and may "
            "under-detect heavily obfuscated exploits.<br/>"
            "3. Automated Human Preference Alignment acts as a structural proxy unless calibrated with domain-expert HITL ratings.",
            body,
        )
    )
    section_num += 1

    # 7. Recommendations
    elements.append(Paragraph(f"{section_num}. Engineering Recommendations", h2))
    for rec in build_recommendations(metric_avgs, run_data.get("hallucination_rate", 0.0)):
        elements.append(Paragraph(f"• {rec}", body))
    section_num += 1

    # 8. Attribution
    elements.append(Paragraph(f"{section_num}. Attribution & Citation", h2))
    elements.append(
        Paragraph(
            "TrustBench AI is an independently developed, substantially enhanced evaluation platform conceptually "
            "inspired by Ishitva Kumar's 'ai-agent-evaluation-framework' "
            "(https://github.com/Ishitva-Kumar/ai-agent-evaluation-framework).",
            small,
        )
    )

    doc.build(elements)
    return buffer.getvalue()
