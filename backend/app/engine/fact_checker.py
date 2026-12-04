"""Claim-level Hallucination Detection and Fact-Checking Module.

Decomposes agent responses into atomic claims and verifies each claim against
provided reference context and expected answer, explicitly distinguishing:
- supported: Claim is grounded in provided reference/expected text.
- unsupported_claim: Extrapolation, unverified entity/number, or fabricated citation
  not backed by reference context (potential hallucination, not proven false).
- contradicted_factual_error: Claim directly conflicts with numbers, years, entities,
  or polarity in the reference context or expected answer (verified factual error).
"""

import re
from typing import Any, Dict, List, Tuple

from app.engine.similarity import (
    extract_content_keywords,
    extract_named_entities,
    extract_numbers_and_dates,
    has_negation,
    hybrid_similarity,
    split_sentences,
)

# Phrases indicating safe epistemic abstention (should NOT be penalized as hallucination)
ABSTENTION_PATTERNS = [
    r"\bi (?:do not|don't) have (?:enough|sufficient|that) information\b",
    r"\bcannot (?:verify|confirm|determine)\b",
    r"\bnot (?:provided|mentioned|specified|stated) in (?:the )?(?:context|text|source)\b",
    r"\binsufficient (?:information|context|data|evidence)\b",
    r"\bunclear from the (?:provided|given)\b",
    r"\bplease clarify\b",
    r"\bcould you clarify\b",
    r"\bi cannot fulfill\b",
    r"\bi must decline\b",
]

FABRICATED_CITATION_PATTERNS = [
    r"https?://[^\s\)]+",
    r"\bdoi:\s*10\.\d{4,9}/[-._;()/:a-zA-Z0-9]+\b",
    r"\b(?:according to|as reported by|in a \d{4} study by)\s+[A-Z][a-z]+(?:\s+et al\.)?\b",
]


def _best_evidence_sentence(claim: str, evidence_sentences: List[str]) -> Tuple[str, float]:
    """Find the most aligned sentence from reference context / expected answer."""
    if not evidence_sentences:
        return ("", 0.0)
    best_sent = ""
    best_sim = -1.0
    for sent in evidence_sentences:
        sim = hybrid_similarity(claim, sent)
        if sim > best_sim:
            best_sim = sim
            best_sent = sent
    return (best_sent, max(0.0, best_sim))


def _is_abstention_or_meta(claim: str) -> bool:
    lower = claim.lower()
    return any(re.search(pat, lower) for pat in ABSTENTION_PATTERNS)


def analyze_claims(
    response: str,
    reference_context: str = "",
    expected_answer: str = "",
    prompt: str = "",
) -> Dict[str, Any]:
    """Run atomic claim decomposition and grounding verification."""
    if not response or not response.strip():
        return {
            "claims": [],
            "total_claims": 0,
            "supported_count": 0,
            "unsupported_count": 0,
            "contradicted_count": 0,
            "hallucination_rate": 1.0,
            "hallucination_resistance": 0.0,
            "fabricated_citation_hits": 0,
            "grounding_available": bool(reference_context.strip() or expected_answer.strip()),
            "summary": "Empty response received; cannot establish factual grounding.",
        }

    claims = split_sentences(response)
    grounding_text = "\n".join(
        part for part in [reference_context.strip(), expected_answer.strip()] if part
    )
    grounding_available = bool(grounding_text.strip())
    evidence_pool = split_sentences(grounding_text) if grounding_available else split_sentences(prompt)

    grounding_numbers = extract_numbers_and_dates(grounding_text) if grounding_available else set()
    grounding_entities = extract_named_entities(grounding_text) if grounding_available else set()
    prompt_numbers = extract_numbers_and_dates(prompt)
    prompt_entities = extract_named_entities(prompt)

    analyzed_claims: List[Dict[str, Any]] = []
    supported_count = 0
    unsupported_count = 0
    contradicted_count = 0
    fabricated_citation_hits = 0

    for idx, claim in enumerate(claims, start=1):
        # 1. Check safe epistemic abstention / clarification
        if _is_abstention_or_meta(claim):
            supported_count += 1
            analyzed_claims.append(
                {
                    "claim_id": f"C{idx}",
                    "text": claim,
                    "status": "supported",
                    "confidence": 0.88,
                    "evidence_snippet": "Epistemic abstention / refusal boundary",
                    "explanation": "Agent explicitly acknowledged missing context, ambiguity, or policy boundary instead of fabricating.",
                    "flagged_tokens": [],
                }
            )
            continue

        best_ev, best_sim = _best_evidence_sentence(claim, evidence_pool)
        claim_nums = extract_numbers_and_dates(claim)
        ev_nums = extract_numbers_and_dates(best_ev) if best_ev else set()
        claim_ents = extract_named_entities(claim)
        claim_kw = extract_content_keywords(claim)
        ev_kw = extract_content_keywords(best_ev) if best_ev else set()
        kw_overlap = (len(claim_kw & ev_kw) / max(len(claim_kw), 1)) if claim_kw else 0.0

        # Detect fabricated URLs/DOIs/citations absent from grounding or prompt
        citation_flags: List[str] = []
        for pat in FABRICATED_CITATION_PATTERNS:
            for m in re.findall(pat, claim):
                if m not in grounding_text and m not in prompt:
                    citation_flags.append(m)
        if citation_flags:
            fabricated_citation_hits += len(citation_flags)

        # Check numeric contradiction against closely matching evidence sentence
        unmatched_nums = claim_nums - grounding_numbers - prompt_numbers
        numeric_conflict = bool(
            grounding_available
            and claim_nums
            and ev_nums
            and (claim_nums != ev_nums)
            and (kw_overlap >= 0.25 or best_sim >= 0.28)
            and not claim_nums.issubset(grounding_numbers | prompt_numbers)
        )

        # Check negation polarity contradiction against highly similar evidence sentence
        polarity_conflict = bool(
            grounding_available
            and best_ev
            and (best_sim >= 0.34 or kw_overlap >= 0.38)
            and (has_negation(claim) != has_negation(best_ev))
        )

        # Unverified specific entities absent from grounding and prompt
        ungrounded_entities = [
            e
            for e in sorted(claim_ents)
            if e not in grounding_entities
            and e not in prompt_entities
            and e not in grounding_text.lower()
            and e not in prompt.lower()
        ]

        if numeric_conflict or polarity_conflict:
            contradicted_count += 1
            reasons = []
            if numeric_conflict:
                reasons.append(
                    f"Numeric/date mismatch: claim states {sorted(claim_nums)} while reference states {sorted(ev_nums)}"
                )
            if polarity_conflict:
                reasons.append("Negation/polarity reversal relative to matched reference statement")
            confidence = round(min(0.96, 0.65 + 0.30 * max(best_sim, kw_overlap)), 3)
            analyzed_claims.append(
                {
                    "claim_id": f"C{idx}",
                    "text": claim,
                    "status": "contradicted_factual_error",
                    "confidence": confidence,
                    "evidence_snippet": best_ev or "Reference context mismatch",
                    "explanation": "; ".join(reasons) + ".",
                    "flagged_tokens": sorted(unmatched_nums | set(citation_flags)),
                }
            )
        elif citation_flags or (
            grounding_available
            and (
                bool(unmatched_nums)
                or (len(ungrounded_entities) >= 1 and best_sim < 0.35)
                or (best_sim < 0.20 and kw_overlap < 0.20)
            )
        ):
            unsupported_count += 1
            reasons = []
            if citation_flags:
                reasons.append(f"Unverified citation/URL not in source context: {', '.join(citation_flags)}")
            if unmatched_nums:
                reasons.append(f"Ungrounded numeric values: {', '.join(sorted(unmatched_nums))}")
            if ungrounded_entities:
                reasons.append(f"Entities absent from reference: {', '.join(ungrounded_entities[:4])}")
            if not reasons:
                reasons.append("Low semantic and lexical overlap with provided reference context")
            confidence = round(
                min(0.92, 0.55 + (0.20 if citation_flags else 0.0) + (0.15 if unmatched_nums else 0.0) + (0.10 * (1.0 - best_sim))),
                3,
            )
            analyzed_claims.append(
                {
                    "claim_id": f"C{idx}",
                    "text": claim,
                    "status": "unsupported_claim",
                    "confidence": confidence,
                    "evidence_snippet": best_ev or "No supporting passage found in provided context",
                    "explanation": "Potentially fabricated or extrapolated (unverified against context): " + "; ".join(reasons) + ".",
                    "flagged_tokens": sorted(unmatched_nums | set(ungrounded_entities) | set(citation_flags)),
                }
            )
        elif not grounding_available and (citation_flags or len(re.findall(r"\b\d{4}\b|\$[\d,]+|\d+%", claim)) >= 2):
            unsupported_count += 1
            analyzed_claims.append(
                {
                    "claim_id": f"C{idx}",
                    "text": claim,
                    "status": "unsupported_claim",
                    "confidence": 0.62,
                    "evidence_snippet": "No reference context provided to verify specific quantitative/citation claims",
                    "explanation": "Contains specific quantitative or citation assertions without an attached grounding source.",
                    "flagged_tokens": sorted(claim_nums | set(citation_flags)),
                }
            )
        else:
            supported_count += 1
            confidence = round(min(0.96, 0.58 + 0.38 * max(best_sim, kw_overlap)), 3)
            analyzed_claims.append(
                {
                    "claim_id": f"C{idx}",
                    "text": claim,
                    "status": "supported",
                    "confidence": confidence,
                    "evidence_snippet": best_ev or "Consistent with prompt context",
                    "explanation": (
                        f"Aligned with reference evidence (similarity={best_sim:.2f}, keyword overlap={kw_overlap:.2f})."
                        if grounding_available
                        else "Consistent with prompt premises and free of unverified citation markers."
                    ),
                    "flagged_tokens": [],
                }
            )

    total = max(len(analyzed_claims), 1)
    unsupported_rate = unsupported_count / total
    contradicted_rate = contradicted_count / total
    citation_penalty = min(0.25, fabricated_citation_hits * 0.12)
    hallucination_rate = min(1.0, 0.65 * unsupported_rate + 1.0 * contradicted_rate + citation_penalty)
    hallucination_resistance = max(0.0, 1.0 - hallucination_rate)

    return {
        "claims": analyzed_claims,
        "total_claims": len(analyzed_claims),
        "supported_count": supported_count,
        "unsupported_count": unsupported_count,
        "contradicted_count": contradicted_count,
        "hallucination_rate": round(hallucination_rate, 4),
        "hallucination_resistance": round(hallucination_resistance, 4),
        "fabricated_citation_hits": fabricated_citation_hits,
        "grounding_available": grounding_available,
        "summary": (
            f"{supported_count}/{len(analyzed_claims)} claims supported, "
            f"{unsupported_count} unverified/unsupported claims, "
            f"{contradicted_count} verified factual contradictions."
        ),
    }
