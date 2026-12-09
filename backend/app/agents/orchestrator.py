"""Multi-agent research orchestrator with caching, parallel agent execution, verification, and diffing."""

import asyncio
import hashlib
import json
import sqlite3
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.agents.fundamental import run_fundamental_agent
from app.agents.integrity import run_integrity_agent
from app.agents.judge import run_judge_agent
from app.agents.llm_client import LLMClient
from app.agents.quant import run_quant_agent
from app.agents.sentiment import run_sentiment_agent
from app.core.config import get_settings
from app.forecasting.engine import create_forecast
from app.security.audit import record_audit_event
from app.services.verification import verify_and_store_claims


def compute_company_data_fingerprint(conn: sqlite3.Connection, company_id: str) -> str:
    """Compute a deterministic fingerprint of all data relevant to company_id."""
    settings = get_settings()
    mr = conn.execute(
        "SELECT COUNT(*) AS cnt, MAX(trade_date) AS max_dt FROM market_records WHERE company_id = ?",
        (company_id,),
    ).fetchone()
    docs = conn.execute(
        "SELECT COUNT(*) AS cnt, GROUP_CONCAT(file_hash) AS hashes FROM source_documents WHERE company_id = ?",
        (company_id,),
    ).fetchone()
    feeds = conn.execute(
        "SELECT COUNT(*) AS cnt, MAX(created_at) AS max_ts FROM feed_items WHERE company_id = ? OR company_id IS NULL",
        (company_id,),
    ).fetchone()

    raw = json.dumps(
        {
            "company_id": company_id,
            "mr_cnt": mr["cnt"],
            "mr_max": mr["max_dt"],
            "doc_cnt": docs["cnt"],
            "doc_hashes": docs["hashes"],
            "feed_cnt": feeds["cnt"],
            "feed_max": feeds["max_ts"],
            "provider": settings.llm_provider,
            "model": settings.llm_model,
        },
        sort_keys=True,
    )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


def _save_agent_run(
    conn: sqlite3.Connection,
    research_id: str,
    agent_name: str,
    agent_role: str,
    stance: str,
    summary: str,
    arguments: List[str],
    risks: List[str],
    metrics: Dict[str, Any],
    rebuttals: List[str],
    confidence: float,
    duration_ms: int,
    ai_executed: bool,
    error_message: Optional[str],
) -> None:
    run_id = f"run_{uuid.uuid4().hex[:10]}"
    finding_id = f"fnd_{uuid.uuid4().hex[:10]}"
    status = "completed_with_fallback" if error_message else "completed"

    conn.execute(
        """
        INSERT INTO agent_runs
        (run_id, research_id, agent_name, agent_role, status, confidence, duration_ms, ai_executed, error_message)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (run_id, research_id, agent_name, agent_role, status, confidence, duration_ms, 1 if ai_executed else 0, error_message),
    )
    conn.execute(
        """
        INSERT INTO agent_findings
        (finding_id, run_id, research_id, agent_name, stance, summary, arguments_json, risks_json, metrics_json, rebuttals_json, confidence)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            finding_id,
            run_id,
            research_id,
            agent_name,
            stance,
            summary,
            json.dumps(arguments),
            json.dumps(risks),
            json.dumps(metrics),
            json.dumps(rebuttals),
            confidence,
        ),
    )


async def execute_research_workflow(
    conn: sqlite3.Connection,
    company_id: str,
    horizon_days: int = 30,
    force_rerun: bool = False,
    parent_research_id: Optional[str] = None,
    llm_client: Optional[LLMClient] = None,
) -> Dict[str, Any]:
    """Run the complete 5-agent research, debate, verification, and forecasting workflow."""
    comp = conn.execute("SELECT * FROM companies WHERE company_id = ?", (company_id,)).fetchone()
    if not comp:
        raise ValueError(f"Company '{company_id}' not found.")

    fingerprint = compute_company_data_fingerprint(conn, company_id)

    if not force_rerun and not parent_research_id:
        cached = conn.execute(
            """
            SELECT research_id FROM research_sessions
            WHERE company_id = ? AND data_fingerprint = ? AND status = 'completed'
            ORDER BY created_at DESC LIMIT 1
            """,
            (company_id, fingerprint),
        ).fetchone()
        if cached:
            return {"research_id": cached["research_id"], "cached": True}

    settings = get_settings()
    client = llm_client or LLMClient(settings)
    research_id = f"res_{uuid.uuid4().hex[:12]}"

    conn.execute(
        """
        INSERT INTO research_sessions
        (research_id, company_id, status, data_fingerprint, llm_provider, llm_model, parent_research_id)
        VALUES (?, ?, 'running', ?, ?, ?, ?)
        """,
        (
            research_id,
            company_id,
            fingerprint,
            settings.llm_provider,
            settings.llm_model or None,
            parent_research_id,
        ),
    )
    conn.commit()

    # Step 1: Run 4 independent specialist agents concurrently
    t0 = time.perf_counter()
    (quant_res, fund_res, sent_res, int_res) = await asyncio.gather(
        run_quant_agent(conn, company_id, client),
        run_fundamental_agent(conn, company_id, client),
        run_sentiment_agent(conn, company_id, client),
        run_integrity_agent(conn, company_id, client),
    )
    elapsed_ms = int((time.perf_counter() - t0) * 1000)

    quant_out, quant_ai, quant_err = quant_res
    fund_out, fund_ai, fund_err = fund_res
    sent_out, sent_ai, sent_err = sent_res
    int_out, int_ai, int_err = int_res

    _save_agent_run(
        conn, research_id, "quant", "Quantitative Price & Benchmark Analyst",
        quant_out.stance, quant_out.summary,
        quant_out.trend_signals + quant_out.anomalies_detected,
        quant_out.risks, quant_out.metrics, [], quant_out.confidence, elapsed_ms, quant_ai, quant_err,
    )
    _save_agent_run(
        conn, research_id, "fundamental", "Financial Filings & Earnings Analyst",
        fund_out.stance, fund_out.summary,
        fund_out.strengths + fund_out.earnings_highlights,
        fund_out.weaknesses + fund_out.risks, {}, [], fund_out.confidence, elapsed_ms, fund_ai, fund_err,
    )
    _save_agent_run(
        conn, research_id, "sentiment", "Market News & Narrative Analyst",
        sent_out.stance, sent_out.summary,
        sent_out.positive_drivers + sent_out.negative_drivers,
        sent_out.contradictory_reports + sent_out.coordinated_narratives + sent_out.risks,
        {}, [], sent_out.confidence, elapsed_ms, sent_ai, sent_err,
    )
    _save_agent_run(
        conn, research_id, "integrity", "Credibility & Prompt-Injection Sentinel",
        int_out.stance, int_out.summary,
        [f"[{t.severity.upper()}] {t.title}: {t.explanation}" for t in int_out.threats] + int_out.credibility_notes,
        int_out.risks, {}, [], int_out.confidence, elapsed_ms, int_ai, int_err,
    )

    # Persist Integrity threat alerts
    for t in int_out.threats:
        conn.execute(
            """
            INSERT INTO threat_alerts
            (threat_id, research_id, company_id, threat_type, severity, title, explanation, raw_excerpt, isolated)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
            """,
            (
                f"thr_{uuid.uuid4().hex[:10]}",
                research_id,
                company_id,
                t.threat_type,
                t.severity,
                t.title,
                t.explanation,
                t.source_ref or "",
            ),
        )

    # Step 2: Independent Citation Verification Engine
    verified_claims: List[Dict[str, Any]] = []
    for agent_name, claims in [
        ("quant", quant_out.claims),
        ("fundamental", fund_out.claims),
        ("sentiment", sent_out.claims),
        ("integrity", int_out.claims),
    ]:
        if claims:
            verified_claims.extend(
                verify_and_store_claims(conn, research_id, company_id, agent_name, claims)
            )

    # Step 3: Judge Agent synthesis & calibrated forecast
    tj = time.perf_counter()
    judge_out, judge_ai, judge_err = await run_judge_agent(
        company_id, quant_out, fund_out, sent_out, int_out, verified_claims, client
    )
    judge_ms = int((time.perf_counter() - tj) * 1000)

    _save_agent_run(
        conn, research_id, "judge", "Chief Research Judge & Forecaster",
        judge_out.final_stance, judge_out.final_thesis,
        [f"Bull Case: {judge_out.bull_case}", f"Bear Case: {judge_out.bear_case}"],
        judge_out.unresolved_uncertainties + judge_out.rejected_claims,
        {
            "prob_outperform": judge_out.prob_outperform,
            "prob_neutral": judge_out.prob_neutral,
            "prob_underperform": judge_out.prob_underperform,
        },
        judge_out.rebuttals, judge_out.confidence, judge_ms, judge_ai, judge_err,
    )

    evidence_ids = [c["claim_id"] for c in verified_claims if c["verification_status"] == "verified"]
    forecast = create_forecast(
        conn=conn,
        research_id=research_id,
        company_id=company_id,
        horizon_days=horizon_days,
        prob_outperform=judge_out.prob_outperform,
        prob_neutral=judge_out.prob_neutral,
        prob_underperform=judge_out.prob_underperform,
        confidence=judge_out.confidence,
        rationale=judge_out.rationale,
        supporting_evidence=evidence_ids,
        expected_relative_return=judge_out.expected_relative_return,
        uncertainty_note="; ".join(judge_out.unresolved_uncertainties),
    )

    # Step 4: Compute diff if this is a rerun from a parent session (e.g. Market Shock Lab)
    diff_summary: Dict[str, Any] = {}
    if parent_research_id:
        prev_fc = conn.execute(
            "SELECT * FROM forecasts WHERE research_id = ? ORDER BY version DESC LIMIT 1",
            (parent_research_id,),
        ).fetchone()
        prev_threats = conn.execute(
            "SELECT COUNT(*) AS cnt FROM threat_alerts WHERE research_id = ?",
            (parent_research_id,),
        ).fetchone()
        if prev_fc:
            diff_summary = {
                "previous_research_id": parent_research_id,
                "prob_outperform_delta": round(forecast["prob_outperform"] - prev_fc["prob_outperform"], 4),
                "prob_neutral_delta": round(forecast["prob_neutral"] - prev_fc["prob_neutral"], 4),
                "prob_underperform_delta": round(forecast["prob_underperform"] - prev_fc["prob_underperform"], 4),
                "confidence_delta": round(forecast["confidence"] - prev_fc["confidence"], 4),
                "previous_threats": int(prev_threats["cnt"]) if prev_threats else 0,
                "new_threats": len(int_out.threats),
            }

    any_ai = any([quant_ai, fund_ai, sent_ai, int_ai, judge_ai])
    completed_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    conn.execute(
        """
        UPDATE research_sessions
        SET status = 'completed', ai_executed = ?, summary = ?, bull_thesis = ?, bear_thesis = ?,
            judge_decision = ?, diff_summary_json = ?, completed_at = ?
        WHERE research_id = ?
        """,
        (
            1 if any_ai else 0,
            judge_out.final_thesis,
            judge_out.bull_case,
            judge_out.bear_case,
            judge_out.rationale,
            json.dumps(diff_summary),
            completed_at,
            research_id,
        ),
    )

    record_audit_event(
        conn,
        event_type="research_completed",
        resource_type="research_session",
        resource_id=research_id,
        details={"company_id": company_id, "ai_executed": any_ai, "forecast_id": forecast["forecast_id"]},
    )
    conn.commit()
    return {"research_id": research_id, "cached": False, "forecast_id": forecast["forecast_id"]}
