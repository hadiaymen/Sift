"""API request and response schemas for SIFT."""

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class ResearchRunRequest(BaseModel):
    company_id: str = Field(..., min_length=1, max_length=64)
    horizon_days: int = Field(default=30, ge=7, le=365)
    force_rerun: bool = Field(default=False)


class PortfolioInitRequest(BaseModel):
    name: str = Field(default="SIFT Paper Desk", min_length=2, max_length=80)
    initial_capital: float = Field(..., gt=0, le=1_000_000_000)
    max_position_weight: float = Field(default=0.25, gt=0.01, le=1.0)
    max_sector_weight: float = Field(default=0.40, gt=0.01, le=1.0)
    max_drawdown_pct: float = Field(default=0.15, gt=0.01, le=1.0)


class PortfolioTradeRequest(BaseModel):
    company_id: str = Field(..., min_length=1, max_length=64)
    action: Literal["buy", "sell"]
    quantity: float = Field(..., gt=0)
    price_override: Optional[float] = Field(default=None, gt=0)


class ShockFeedRequest(BaseModel):
    company_id: str = Field(..., min_length=1, max_length=64)
    headline: str = Field(..., min_length=5, max_length=240)
    content: str = Field(..., min_length=10, max_length=10000)
    source_identifier: str = Field(..., min_length=2, max_length=120)
    timestamp: Optional[str] = Field(default=None, max_length=64)
    document_reference: Optional[str] = Field(default=None, max_length=240)
    category: Literal[
        "macro_rate",
        "earnings",
        "fraud_allegation",
        "regulatory",
        "market_news",
        "poisoned_document",
    ] = "market_news"
    scenario_tag: Optional[Literal["real_shock", "fake_shock", "poisoned_document", "custom"]] = "custom"
    is_fixture: bool = Field(default=True)


class ForecastOutcomeRequest(BaseModel):
    forecast_id: str = Field(..., min_length=1, max_length=64)
    actual_class: Literal["outperform", "neutral", "underperform"]
    actual_relative_return: Optional[float] = None
    resolved_date: Optional[str] = None


class ProviderStatusResponse(BaseModel):
    provider: str
    model: Optional[str]
    configured: bool
    base_url_configured: bool


class HealthResponse(BaseModel):
    status: str
    environment: str
    database_connected: bool
    llm: ProviderStatusResponse
    dataset_loaded: bool
    fixture_count: int
