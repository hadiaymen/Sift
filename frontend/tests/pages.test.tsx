import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import OverviewPage from "@/app/page";
import MarketsPage from "@/app/markets/page";
import AIIntelligencePage from "@/app/ai-intelligence/page";
import ForecastsPage from "@/app/forecasts/page";
import PortfolioPage from "@/app/portfolio/page";
import { api } from "@/lib/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/api", () => ({
  api: {
    health: vi.fn(),
    dashboard: vi.fn(),
    marketOverview: vi.fn(),
    companies: vi.fn(),
    searchStocks: vi.fn(),
    news: vi.fn(),
    agentsStatus: vi.fn(),
    threats: vi.fn(),
    forecasts: vi.fn(),
    brierEvaluation: vi.fn(),
    portfolio: vi.fn(),
    researchSessions: vi.fn(),
  },
}));

describe("SIFT Stitch Monochrome Pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.health).mockResolvedValue({
      status: "ok",
      environment: "test",
      database_connected: true,
      llm: { provider: "none", model: null, configured: false, base_url_configured: false },
      dataset_loaded: false,
      fixture_count: 0,
    });
  });

  it("renders Overview page with 3 index cards and dataset empty state", async () => {
    vi.mocked(api.dashboard).mockResolvedValue({
      total_companies: 0,
      completed_analyses: 0,
      active_forecasts: 0,
      average_forecast_confidence: null,
      portfolio_value: 1000000,
      portfolio_drawdown_pct: 0,
      llm_status: { provider: "none", model: null, configured: false, base_url_configured: false },
      recent_threats: [],
      latest_reports: [],
      recent_signals: [],
    });
    vi.mocked(api.marketOverview).mockResolvedValue({
      market: "India",
      currency: "INR",
      timezone: "Asia/Kolkata",
      instruments_count: 0,
      indices: [],
      latest_stock_bar: null,
      sector_performance: [],
      market_sessions: [],
      feed_type: "unavailable",
      message: "No market bars are stored yet.",
    });
    vi.mocked(api.companies).mockResolvedValue({ companies: [] });
    vi.mocked(api.news).mockResolvedValue({ articles: [] });

    render(<OverviewPage />);
    await waitFor(() => {
      expect(screen.getByText("NIFTY 50")).toBeInTheDocument();
      expect(screen.getByText("SENSEX")).toBeInTheDocument();
      expect(screen.getByText("BANK NIFTY")).toBeInTheDocument();
      expect(screen.getByText("No market dataset loaded")).toBeInTheDocument();
    });
  });

  it("renders Markets page with Indian Equities Screener", async () => {
    vi.mocked(api.marketOverview).mockResolvedValue({
      market: "India",
      currency: "INR",
      timezone: "Asia/Kolkata",
      instruments_count: 0,
      indices: [],
      latest_stock_bar: null,
      sector_performance: [],
      market_sessions: [],
      feed_type: "unavailable",
      message: "No market bars.",
    });
    vi.mocked(api.searchStocks).mockResolvedValue({ instruments: [] });
    vi.mocked(api.companies).mockResolvedValue({ companies: [] });

    render(<MarketsPage />);
    await waitFor(() => {
      expect(screen.getByText("Indian Equities Screener")).toBeInTheDocument();
      expect(screen.getByText("NIFTY MIDCAP 100")).toBeInTheDocument();
    });
  });

  it("renders AI Intelligence page with all 5 agents", async () => {
    vi.mocked(api.companies).mockResolvedValue({ companies: [] });
    vi.mocked(api.agentsStatus).mockResolvedValue({
      provider: { provider: "none", model: null, configured: false, base_url_configured: false },
      agents: [],
    });
    vi.mocked(api.threats).mockResolvedValue({ threats: [] });

    render(<AIIntelligencePage />);
    await waitFor(() => {
      expect(screen.getByText("quant Agent")).toBeInTheDocument();
      expect(screen.getByText("fundamental Agent")).toBeInTheDocument();
      expect(screen.getByText("sentiment Agent")).toBeInTheDocument();
      expect(screen.getByText("integrity Agent")).toBeInTheDocument();
      expect(screen.getByText("judge Agent")).toBeInTheDocument();
    });
  });

  it("renders Forecasts page with mandatory disclaimer", async () => {
    vi.mocked(api.companies).mockResolvedValue({ companies: [] });
    vi.mocked(api.forecasts).mockResolvedValue({ forecasts: [] });
    vi.mocked(api.brierEvaluation).mockResolvedValue({
      resolved_count: 0,
      mean_brier_score: null,
      directional_accuracy: null,
      calibration_bins: [],
    });

    render(<ForecastsPage />);
    await waitFor(() => {
      expect(
        screen.getByText("AI forecasts are estimates based on available information. They are not guaranteed outcomes.")
      ).toBeInTheDocument();
    });
  });

  it("renders Portfolio page with INR formatting", async () => {
    vi.mocked(api.portfolio).mockResolvedValue({
      account_id: "acct_default",
      name: "SIFT Paper Desk",
      initial_capital: 1000000,
      cash_balance: 1000000,
      cash_weight: 1,
      invested_value: 0,
      total_value: 1000000,
      total_return_pct: 0,
      current_drawdown_pct: 0,
      max_drawdown_pct: 0,
      volatility_annualized: null,
      sharpe_ratio: null,
      limits: { max_position_weight: 0.25, max_sector_weight: 0.4, max_drawdown_pct: 0.15 },
      positions: [],
      sector_exposure: [],
      snapshots: [],
      warnings: [],
      stress_scenarios: [],
    });
    vi.mocked(api.companies).mockResolvedValue({ companies: [] });

    render(<PortfolioPage />);
    await waitFor(() => {
      expect(screen.getByText("₹10.00 lakh")).toBeInTheDocument();
      expect(screen.getByText("CURRENCY: INR (₹)")).toBeInTheDocument();
    });
  });
});
