"""REST API endpoints for SIFT Financial Intelligence & Research Platform."""

import json
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile, status

from app.agents.orchestrator import execute_research_workflow
from app.core.config import ROOT_DIR, get_settings
from app.database.connection import db_session
from app.forecasting.engine import get_brier_evaluation, resolve_forecast_outcome
from app.ingestion.service import ingest_file, load_fixture_directory
from app.portfolio.engine import (
    RiskConstraintError,
    execute_paper_trade,
    get_portfolio_summary,
    reset_or_configure_account,
)
from app.schemas.api import (
    ForecastOutcomeRequest,
    HealthResponse,
    PortfolioInitRequest,
    PortfolioTradeRequest,
    ProviderStatusResponse,
    ResearchRunRequest,
    ShockFeedRequest,
)
from app.security.validation import safe_resolve_within, validate_upload_file
from app.services.shock_lab import rerun_analysis_after_shock, submit_shock_feed_item

router = APIRouter(prefix="/api")


@router.get("/health", response_model=HealthResponse)
def health_check():
    settings = get_settings()
    with db_session() as conn:
        comp_cnt = conn.execute("SELECT COUNT(*) AS cnt FROM companies").fetchone()["cnt"]
        fix_cnt = conn.execute("SELECT COUNT(*) AS cnt FROM companies WHERE is_fixture = 1").fetchone()["cnt"]
    return HealthResponse(
        status="ok",
        environment=settings.env,
        database_connected=True,
        llm=ProviderStatusResponse(**settings.public_provider_status()),
        dataset_loaded=comp_cnt > 0,
        fixture_count=fix_cnt,
    )


@router.get("/dashboard")
def get_dashboard_overview():
    settings = get_settings()
    with db_session() as conn:
        total_companies = conn.execute("SELECT COUNT(*) AS cnt FROM companies").fetchone()["cnt"]
        completed_research = conn.execute(
            "SELECT COUNT(*) AS cnt FROM research_sessions WHERE status = 'completed'"
        ).fetchone()["cnt"]
        active_forecasts = conn.execute(
            "SELECT COUNT(*) AS cnt FROM forecasts WHERE is_active = 1"
        ).fetchone()["cnt"]
        avg_conf_row = conn.execute(
            "SELECT AVG(confidence) AS avg_c FROM forecasts WHERE is_active = 1"
        ).fetchone()
        avg_confidence = round(float(avg_conf_row["avg_c"]), 4) if avg_conf_row["avg_c"] is not None else None

        portfolio = get_portfolio_summary(conn)

        recent_threats = [
            dict(r)
            for r in conn.execute(
                "SELECT threat_id, company_id, threat_type, severity, title, explanation, created_at FROM threat_alerts ORDER BY created_at DESC LIMIT 5"
            ).fetchall()
        ]
        recent_reports = [
            dict(r)
            for r in conn.execute(
                """
                SELECT r.research_id, r.company_id, r.status, r.ai_executed, r.summary, r.completed_at,
                       f.prob_outperform, f.prob_neutral, f.prob_underperform, f.confidence
                FROM research_sessions r
                LEFT JOIN forecasts f ON f.research_id = r.research_id
                WHERE r.status = 'completed'
                ORDER BY r.completed_at DESC LIMIT 5
                """
            ).fetchall()
        ]
        recent_signals = [
            dict(r)
            for r in conn.execute(
                "SELECT feed_id, company_id, headline, source_identifier, category, trust_status, timestamp, is_fixture FROM feed_items ORDER BY created_at DESC LIMIT 6"
            ).fetchall()
        ]

    return {
        "total_companies": total_companies,
        "completed_analyses": completed_research,
        "active_forecasts": active_forecasts,
        "average_forecast_confidence": avg_confidence,
        "portfolio_value": portfolio["total_value"],
        "portfolio_drawdown_pct": portfolio["current_drawdown_pct"],
        "llm_status": settings.public_provider_status(),
        "recent_threats": recent_threats,
        "latest_reports": recent_reports,
        "recent_signals": recent_signals,
    }


@router.post("/dataset/upload")
async def upload_dataset_file(
    file: UploadFile = File(...),
    company_code: Optional[str] = Form(default=None),
):
    settings = get_settings()
    raw_bytes = await file.read()
    safe_name = validate_upload_file(file, raw_bytes, settings.max_upload_mb)

    upload_dir = ROOT_DIR / "data" / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    dest = safe_resolve_within(upload_dir, safe_name)
    dest.write_bytes(raw_bytes)

    try:
        with db_session() as conn:
            counts = ingest_file(
                conn,
                raw_bytes,
                safe_name,
                company_code=company_code.strip() if company_code else None,
                is_fixture=False,
                data_source="user_upload",
            )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Failed to parse dataset file: {type(exc).__name__}") from exc

    return {"filename": safe_name, "ingested": counts, "is_fixture": False}


@router.post("/dataset/load-fixtures")
def load_synthetic_fixtures():
    fixtures_dir = ROOT_DIR / "data" / "fixtures"
    if not fixtures_dir.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fixtures directory not found.")
    with db_session() as conn:
        counts = load_fixture_directory(conn, fixtures_dir)
    return {"status": "loaded", "is_fixture": True, "ingested": counts}


@router.get("/companies")
def list_companies(search: Optional[str] = Query(default=None, max_length=64)):
    with db_session() as conn:
        if search:
            q = f"%{search.strip()}%"
            rows = conn.execute(
                """
                SELECT c.*,
                       (SELECT COUNT(*) FROM market_records m WHERE m.company_id = c.company_id) AS price_count,
                       (SELECT COUNT(*) FROM source_documents d WHERE d.company_id = c.company_id) AS doc_count,
                       (SELECT MAX(completed_at) FROM research_sessions r WHERE r.company_id = c.company_id AND r.status = 'completed') AS last_researched_at
                FROM companies c
                WHERE c.code LIKE ? OR c.sector LIKE ?
                ORDER BY c.code ASC
                """,
                (q, q),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT c.*,
                       (SELECT COUNT(*) FROM market_records m WHERE m.company_id = c.company_id) AS price_count,
                       (SELECT COUNT(*) FROM source_documents d WHERE d.company_id = c.company_id) AS doc_count,
                       (SELECT MAX(completed_at) FROM research_sessions r WHERE r.company_id = c.company_id AND r.status = 'completed') AS last_researched_at
                FROM companies c
                ORDER BY c.code ASC
                """
            ).fetchall()
    return {"companies": [dict(r) for r in rows]}


@router.get("/companies/{company_id}")
def get_company_detail(company_id: str):
    with db_session() as conn:
        comp = conn.execute("SELECT * FROM companies WHERE company_id = ?", (company_id,)).fetchone()
        if not comp:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found.")

        prices = [
            dict(r)
            for r in conn.execute(
                "SELECT trade_date, open_price, high_price, low_price, close_price, volume, benchmark_close FROM market_records WHERE company_id = ? ORDER BY trade_date ASC",
                (company_id,),
            ).fetchall()
        ]
        docs = [
            dict(r)
            for r in conn.execute(
                "SELECT document_id, title, doc_type, source_name, published_at, is_fixture FROM source_documents WHERE company_id = ? ORDER BY created_at DESC",
                (company_id,),
            ).fetchall()
        ]
        sessions = [
            dict(r)
            for r in conn.execute(
                "SELECT research_id, status, ai_executed, summary, created_at, completed_at FROM research_sessions WHERE company_id = ? ORDER BY created_at DESC LIMIT 10",
                (company_id,),
            ).fetchall()
        ]
        forecasts = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM forecasts WHERE company_id = ? ORDER BY version DESC LIMIT 10",
                (company_id,),
            ).fetchall()
        ]
    return {
        "company": dict(comp),
        "market_records": prices,
        "documents": docs,
        "research_sessions": sessions,
        "forecasts": forecasts,
    }


@router.post("/research/run")
async def run_research(req: ResearchRunRequest):
    with db_session() as conn:
        try:
            result = await execute_research_workflow(
                conn,
                company_id=req.company_id,
                horizon_days=req.horizon_days,
                force_rerun=req.force_rerun,
            )
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return result


@router.get("/research")
def list_research_sessions(company_id: Optional[str] = Query(default=None)):
    with db_session() as conn:
        if company_id:
            rows = conn.execute(
                "SELECT * FROM research_sessions WHERE company_id = ? ORDER BY created_at DESC LIMIT 30",
                (company_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM research_sessions ORDER BY created_at DESC LIMIT 30"
            ).fetchall()
    return {"sessions": [dict(r) for r in rows]}


@router.get("/research/{research_id}")
def get_research_detail(research_id: str):
    with db_session() as conn:
        session = conn.execute(
            "SELECT * FROM research_sessions WHERE research_id = ?", (research_id,)
        ).fetchone()
        if not session:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research session not found.")
        forecast = conn.execute(
            "SELECT * FROM forecasts WHERE research_id = ?", (research_id,)
        ).fetchone()
    s_dict = dict(session)
    s_dict["diff_summary"] = json.loads(s_dict.pop("diff_summary_json", "{}") or "{}")
    return {"session": s_dict, "forecast": dict(forecast) if forecast else None}


@router.get("/research/{research_id}/agents")
def get_research_agents(research_id: str):
    with db_session() as conn:
        session = conn.execute(
            "SELECT * FROM research_sessions WHERE research_id = ?", (research_id,)
        ).fetchone()
        if not session:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research session not found.")

        rows = conn.execute(
            """
            SELECT r.run_id, r.agent_name, r.agent_role, r.status, r.confidence, r.duration_ms, r.ai_executed, r.error_message,
                   f.stance, f.summary, f.arguments_json, f.risks_json, f.metrics_json, f.rebuttals_json
            FROM agent_runs r
            JOIN agent_findings f ON f.run_id = r.run_id
            WHERE r.research_id = ?
            ORDER BY r.created_at ASC
            """,
            (research_id,),
        ).fetchall()

    agents = []
    for r in rows:
        item = dict(r)
        item["arguments"] = json.loads(item.pop("arguments_json", "[]"))
        item["risks"] = json.loads(item.pop("risks_json", "[]"))
        item["metrics"] = json.loads(item.pop("metrics_json", "{}"))
        item["rebuttals"] = json.loads(item.pop("rebuttals_json", "[]"))
        agents.append(item)
    return {"research_id": research_id, "agents": agents}


@router.get("/research/{research_id}/claims")
def get_research_claims(research_id: str):
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT c.*, ct.citation_id, ct.document_id, ct.passage_id, ct.document_name, ct.exact_passage, ct.page_number, ct.resolved
            FROM claims c
            LEFT JOIN citations ct ON ct.claim_id = c.claim_id
            WHERE c.research_id = ?
            ORDER BY c.created_at ASC
            """,
            (research_id,),
        ).fetchall()
    return {"research_id": research_id, "claims": [dict(r) for r in rows]}


@router.get("/evidence")
def list_evidence(
    company_id: Optional[str] = Query(default=None),
    verification_status: Optional[str] = Query(default=None),
):
    with db_session() as conn:
        query = """
            SELECT c.claim_id, c.research_id, c.company_id, c.agent_name, c.claim_text,
                   c.verification_status, c.verification_explanation, c.confidence, c.created_at,
                   ct.citation_id, ct.document_id, ct.passage_id, ct.document_name,
                   ct.exact_passage, ct.page_number, ct.resolved
            FROM claims c
            LEFT JOIN citations ct ON ct.claim_id = c.claim_id
            WHERE 1=1
        """
        params = []
        if company_id:
            query += " AND c.company_id = ?"
            params.append(company_id)
        if verification_status:
            query += " AND c.verification_status = ?"
            params.append(verification_status)
        query += " ORDER BY c.created_at DESC LIMIT 100"
        rows = conn.execute(query, params).fetchall()
    return {"evidence": [dict(r) for r in rows]}


@router.get("/threats")
def list_threats(
    company_id: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
):
    with db_session() as conn:
        query = "SELECT * FROM threat_alerts WHERE 1=1"
        params = []
        if company_id:
            query += " AND company_id = ?"
            params.append(company_id)
        if severity:
            query += " AND severity = ?"
            params.append(severity)
        query += " ORDER BY created_at DESC LIMIT 100"
        rows = conn.execute(query, params).fetchall()
    return {"threats": [dict(r) for r in rows]}


@router.get("/forecasts")
def list_forecasts(company_id: Optional[str] = Query(default=None)):
    with db_session() as conn:
        query = """
            SELECT f.*, o.outcome_id, o.actual_class, o.actual_relative_return, o.brier_score, o.resolved_date
            FROM forecasts f
            LEFT JOIN forecast_outcomes o ON o.forecast_id = f.forecast_id
            WHERE 1=1
        """
        params = []
        if company_id:
            query += " AND f.company_id = ?"
            params.append(company_id)
        query += " ORDER BY f.created_at DESC LIMIT 100"
        rows = conn.execute(query, params).fetchall()

    items = []
    for r in rows:
        d = dict(r)
        d["supporting_evidence"] = json.loads(d.pop("supporting_evidence_json", "[]"))
        items.append(d)
    return {"forecasts": items}


@router.post("/forecasts/resolve")
def resolve_forecast(req: ForecastOutcomeRequest):
    with db_session() as conn:
        try:
            res = resolve_forecast_outcome(
                conn,
                forecast_id=req.forecast_id,
                actual_class=req.actual_class,
                actual_relative_return=req.actual_relative_return,
                resolved_date=req.resolved_date,
            )
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return res


@router.get("/evaluation/brier")
def brier_evaluation():
    with db_session() as conn:
        return get_brier_evaluation(conn)


@router.get("/portfolio")
def get_portfolio():
    with db_session() as conn:
        return get_portfolio_summary(conn)


@router.post("/portfolio/configure")
def configure_portfolio(req: PortfolioInitRequest):
    with db_session() as conn:
        return reset_or_configure_account(
            conn,
            name=req.name,
            initial_capital=req.initial_capital,
            max_position_weight=req.max_position_weight,
            max_sector_weight=req.max_sector_weight,
            max_drawdown_pct=req.max_drawdown_pct,
        )


@router.post("/portfolio/positions")
def trade_portfolio_position(req: PortfolioTradeRequest):
    with db_session() as conn:
        try:
            return execute_paper_trade(
                conn,
                company_id=req.company_id,
                action=req.action,
                quantity=req.quantity,
                price_override=req.price_override,
            )
        except RiskConstraintError as exc:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/portfolio/risk")
def get_portfolio_risk():
    with db_session() as conn:
        summary = get_portfolio_summary(conn)
    return {
        "total_value": summary["total_value"],
        "cash_weight": summary["cash_weight"],
        "current_drawdown_pct": summary["current_drawdown_pct"],
        "max_drawdown_pct": summary["max_drawdown_pct"],
        "volatility_annualized": summary["volatility_annualized"],
        "sharpe_ratio": summary["sharpe_ratio"],
        "limits": summary["limits"],
        "sector_exposure": summary["sector_exposure"],
        "warnings": summary["warnings"],
        "stress_scenarios": summary["stress_scenarios"],
    }


@router.get("/shocks/feed")
def list_shock_feed(company_id: Optional[str] = Query(default=None)):
    with db_session() as conn:
        if company_id:
            rows = conn.execute(
                "SELECT * FROM feed_items WHERE company_id = ? OR company_id IS NULL ORDER BY created_at DESC LIMIT 50",
                (company_id,),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM feed_items ORDER BY created_at DESC LIMIT 50").fetchall()
    return {"feed_items": [dict(r) for r in rows]}


@router.post("/shocks/feed")
def submit_shock_feed(req: ShockFeedRequest):
    with db_session() as conn:
        try:
            return submit_shock_feed_item(conn, req)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/shocks/{feed_id}/rerun")
async def rerun_shock_feed(feed_id: str):
    with db_session() as conn:
        try:
            return await rerun_analysis_after_shock(conn, feed_id)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
