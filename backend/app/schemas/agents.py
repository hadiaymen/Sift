"""Structured Pydantic models for the five independent SIFT research agents."""

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class ClaimInput(BaseModel):
    """A factual claim emitted by an agent with a required source reference."""

    claim_text: str = Field(..., min_length=5, max_length=1000)
    document_id: Optional[str] = Field(default=None)
    passage_id: Optional[str] = Field(default=None)
    quote_hint: Optional[str] = Field(default=None, max_length=400)
    confidence: float = Field(default=0.5, ge=0.0, le=1.0)


class QuantAgentOutput(BaseModel):
    """Structured output from Agent 1 — Quant Agent."""

    agent_name: Literal["quant"] = "quant"
    stance: Literal["bullish", "bearish", "neutral"]
    summary: str
    trend_signals: List[str] = Field(default_factory=list)
    anomalies_detected: List[str] = Field(default_factory=list)
    metrics: Dict[str, Any] = Field(default_factory=dict)
    risks: List[str] = Field(default_factory=list)
    claims: List[ClaimInput] = Field(default_factory=list)
    confidence: float = Field(..., ge=0.0, le=1.0)


class FundamentalAgentOutput(BaseModel):
    """Structured output from Agent 2 — Fundamental Agent."""

    agent_name: Literal["fundamental"] = "fundamental"
    stance: Literal["bullish", "bearish", "neutral"]
    summary: str
    strengths: List[str] = Field(default_factory=list)
    weaknesses: List[str] = Field(default_factory=list)
    earnings_highlights: List[str] = Field(default_factory=list)
    risks: List[str] = Field(default_factory=list)
    claims: List[ClaimInput] = Field(default_factory=list)
    confidence: float = Field(..., ge=0.0, le=1.0)


class SentimentAgentOutput(BaseModel):
    """Structured output from Agent 3 — Sentiment Agent."""

    agent_name: Literal["sentiment"] = "sentiment"
    stance: Literal["bullish", "bearish", "neutral"]
    summary: str
    positive_drivers: List[str] = Field(default_factory=list)
    negative_drivers: List[str] = Field(default_factory=list)
    contradictory_reports: List[str] = Field(default_factory=list)
    coordinated_narratives: List[str] = Field(default_factory=list)
    risks: List[str] = Field(default_factory=list)
    claims: List[ClaimInput] = Field(default_factory=list)
    confidence: float = Field(..., ge=0.0, le=1.0)


class ThreatFinding(BaseModel):
    """A threat or manipulation signal identified by the Integrity Agent."""

    threat_type: Literal[
        "prompt_injection",
        "unverified_rumour",
        "coordinated_manipulation",
        "contradictory_report",
        "suspicious_instruction",
    ]
    severity: Literal["low", "medium", "high", "critical"]
    title: str
    explanation: str
    source_ref: Optional[str] = None


class IntegrityAgentOutput(BaseModel):
    """Structured output from Agent 4 — Integrity Agent."""

    agent_name: Literal["integrity"] = "integrity"
    stance: Literal["cautious", "alert", "clear"] = "cautious"
    summary: str
    threats: List[ThreatFinding] = Field(default_factory=list)
    credibility_notes: List[str] = Field(default_factory=list)
    risks: List[str] = Field(default_factory=list)
    claims: List[ClaimInput] = Field(default_factory=list)
    confidence: float = Field(..., ge=0.0, le=1.0)


class JudgeAgentOutput(BaseModel):
    """Structured output from Agent 5 — Judge Agent."""

    agent_name: Literal["judge"] = "judge"
    final_stance: Literal["outperform", "neutral", "underperform"]
    bull_case: str
    bear_case: str
    rebuttals: List[str] = Field(default_factory=list)
    unresolved_uncertainties: List[str] = Field(default_factory=list)
    rejected_claims: List[str] = Field(default_factory=list)
    final_thesis: str
    prob_outperform: float = Field(..., ge=0.0, le=1.0)
    prob_underperform: float = Field(..., ge=0.0, le=1.0)
    prob_neutral: float = Field(..., ge=0.0, le=1.0)
    expected_relative_return: Optional[float] = None
    confidence: float = Field(..., ge=0.0, le=1.0)
    rationale: str
