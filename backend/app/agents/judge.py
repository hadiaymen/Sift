"""Agent 5 — Judge Agent: synthesizes Bull/Bear debate, rejects unverified claims, and emits calibrated probabilities."""

from typing import Any, Dict, List, Optional, Tuple

from app.agents.llm_client import LLMClient
from app.agents.prompts import JUDGE_SYSTEM_PROMPT
from app.evaluation.brier import validate_and_normalize_probabilities
from app.schemas.agents import (
    FundamentalAgentOutput,
    IntegrityAgentOutput,
    JudgeAgentOutput,
    QuantAgentOutput,
    SentimentAgentOutput,
)


def _deterministic_judge_output(
    company_id: str,
    quant: QuantAgentOutput,
    fundamental: FundamentalAgentOutput,
    sentiment: SentimentAgentOutput,
    integrity: IntegrityAgentOutput,
    verified_claims: List[Dict[str, Any]],
) -> JudgeAgentOutput:
    bull_points: List[str] = []
    bear_points: List[str] = []
    rebuttals: List[str] = []
    uncertainties: List[str] = []
    rejected: List[str] = []

    if quant.stance == "bullish":
        bull_points.extend(quant.trend_signals[:2])
    elif quant.stance == "bearish":
        bear_points.extend(quant.trend_signals[:2])
    else:
        uncertainties.append("Quantitative price trend is neutral/range-bound.")

    bull_points.extend(fundamental.strengths[:2])
    bear_points.extend(fundamental.weaknesses[:2])

    if sentiment.stance == "bullish":
        bull_points.extend(sentiment.positive_drivers[:2])
    elif sentiment.stance == "bearish":
        bear_points.extend(sentiment.negative_drivers[:2])

    for c in verified_claims:
        if c["verification_status"] in ("unverified", "contradicted"):
            rejected.append(f"[{c['verification_status'].upper()}] {c['claim_text'][:140]}")

    if integrity.threats:
        rebuttals.append(
            f"Integrity Agent flagged {len(integrity.threats)} threat(s); unverified rumours and injected instructions are discounted from the thesis."
        )
    if quant.stance != fundamental.stance and "neutral" not in (quant.stance, fundamental.stance):
        rebuttals.append(
            f"Disagreement preserved: Quant Agent is {quant.stance} while Fundamental Agent is {fundamental.stance}."
        )

    # Calibrated score heuristic
    score = 0.0
    stance_map = {"bullish": 1.0, "neutral": 0.0, "bearish": -1.0}
    score += 0.45 * stance_map.get(quant.stance, 0.0)
    score += 0.40 * stance_map.get(fundamental.stance, 0.0)
    # Zero out sentiment weight when integrity threats (unverified rumours or prompt injections) are active
    sent_weight = 0.0 if integrity.threats else 0.15
    score += sent_weight * stance_map.get(sentiment.stance, 0.0)

    # Map score in [-1, 1] to calibrated 3-class probabilities
    raw_out = max(0.10, min(0.75, 0.33 + 0.30 * score))
    raw_und = max(0.10, min(0.75, 0.33 - 0.30 * score))
    raw_neu = max(0.15, 1.0 - raw_out - raw_und)
    p_out, p_neu, p_und = validate_and_normalize_probabilities(raw_out, raw_neu, raw_und, tolerance=0.5)

    if p_out > p_und and p_out > p_neu:
        final_stance = "outperform"
    elif p_und > p_out and p_und > p_neu:
        final_stance = "underperform"
    else:
        final_stance = "neutral"

    bull_case = " ".join(bull_points) if bull_points else "No strong bullish catalysts verified in current dataset."
    bear_case = " ".join(bear_points) if bear_points else "No severe bearish fundamentals verified in current dataset."

    exp_ret = quant.metrics.get("excess_return_pct")
    conf = round((quant.confidence + fundamental.confidence + integrity.confidence) / 3.0, 3)

    return JudgeAgentOutput(
        final_stance=final_stance,
        bull_case=bull_case,
        bear_case=bear_case,
        rebuttals=rebuttals or ["Agents largely aligned on available evidence."],
        unresolved_uncertainties=uncertainties or ["Forward macro sensitivity remains uncertain."],
        rejected_claims=rejected,
        final_thesis=(
            f"For {company_id}, the Judge synthesizes a {final_stance} outlook "
            f"(P(outperform)={p_out:.0%}, P(neutral)={p_neu:.0%}, P(underperform)={p_und:.0%}) "
            f"based on verified filings, quantitative price/benchmark data, and integrity filtering."
        ),
        prob_outperform=p_out,
        prob_underperform=p_und,
        prob_neutral=p_neu,
        expected_relative_return=exp_ret,
        confidence=conf,
        rationale=(
            f"Quant={quant.stance} (conf={quant.confidence:.2f}), "
            f"Fundamental={fundamental.stance} (conf={fundamental.confidence:.2f}), "
            f"Sentiment={sentiment.stance}, Integrity={integrity.stance} ({len(integrity.threats)} alerts)."
        ),
    )


async def run_judge_agent(
    company_id: str,
    quant: QuantAgentOutput,
    fundamental: FundamentalAgentOutput,
    sentiment: SentimentAgentOutput,
    integrity: IntegrityAgentOutput,
    verified_claims: List[Dict[str, Any]],
    llm_client: LLMClient,
) -> Tuple[JudgeAgentOutput, bool, Optional[str]]:
    """Execute Judge Agent to synthesize debate and calibrated probabilities."""
    det_out = _deterministic_judge_output(company_id, quant, fundamental, sentiment, integrity, verified_claims)

    if not llm_client.is_configured:
        return det_out, False, None

    user_prompt = (
        f"Company Code: {company_id}\n\n"
        f"Quant Agent:\n{quant.model_dump_json(indent=2)}\n\n"
        f"Fundamental Agent:\n{fundamental.model_dump_json(indent=2)}\n\n"
        f"Sentiment Agent:\n{sentiment.model_dump_json(indent=2)}\n\n"
        f"Integrity Agent:\n{integrity.model_dump_json(indent=2)}\n\n"
        f"Verified Claims Summary:\n{[{k: v for k, v in c.items() if k != 'citation'} for c in verified_claims]}\n"
    )
    llm_out, res = await llm_client.generate_structured(JUDGE_SYSTEM_PROMPT, user_prompt, JudgeAgentOutput)
    if llm_out is not None:
        try:
            p_out, p_neu, p_und = validate_and_normalize_probabilities(
                llm_out.prob_outperform, llm_out.prob_neutral, llm_out.prob_underperform, tolerance=0.15
            )
            llm_out.prob_outperform = p_out
            llm_out.prob_neutral = p_neu
            llm_out.prob_underperform = p_und
            return llm_out, True, None
        except ValueError:
            return det_out, False, "LLM probabilities failed validation; used deterministic calibration."
    return det_out, False, res.error
