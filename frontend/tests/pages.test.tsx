import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import OverviewDashboardPage from "@/app/page";
import EvidenceVaultPage from "@/app/evidence/page";
import ThreatMonitorPage from "@/app/threats/page";
import MarketShockLabPage from "@/app/shock-lab/page";
import ResearchDeskPage from "@/app/research/page";
import PaperPortfolioPage from "@/app/portfolio/page";
import { AppShell } from "@/components/AppShell";
import { api } from "@/lib/api";

vi.mock("@/lib/api", () => ({
  api: {
    health: vi.fn(),
    dashboard: vi.fn(),
    brierEvaluation: vi.fn(),
    indiaMarketOverview: vi.fn(),
    providersHealth: vi.fn(),
    agentsStatus: vi.fn(),
    financialNews: vi.fn(),
    loadFixtures: vi.fn(),
    companies: vi.fn(),
    companyDetail: vi.fn(),
    evidence: vi.fn(),
    threats: vi.fn(),
    shockFeedList: vi.fn(),
    portfolio: vi.fn(),
  },
}));

describe("SIFT Frontend Pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("announces backend health failures instead of hiding them", async () => {
    vi.mocked(api.health).mockRejectedValue(new Error("Backend unavailable."));

    render(
      <AppShell>
        <p>Page content</p>
      </AppShell>
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Backend health unavailable: Backend unavailable."
    );
  });

  it("renders the redesigned overview empty state when no companies are loaded", async () => {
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
    vi.mocked(api.brierEvaluation).mockResolvedValue({
      resolved_count: 0,
      mean_brier_score: null,
      directional_accuracy: null,
      calibration_bins: [],
    });
    vi.mocked(api.indiaMarketOverview).mockResolvedValue({
      market: "India",
      currency: "INR",
      timezone: "Asia/Kolkata",
      instruments_count: 0,
      indices: [],
      latest_stock_bar: null,
      sector_performance: [],
      market_sessions: [
        {
          exchange: "NSE",
          status: "calendar_unverified",
          is_open: null,
          timezone: "Asia/Kolkata",
          checked_at: "2026-12-10T12:00:00+05:30",
          calendar_verified: false,
          calendar_year: null,
          calendar_source: null,
          holiday_name: null,
        },
        {
          exchange: "BSE",
          status: "calendar_unverified",
          is_open: null,
          timezone: "Asia/Kolkata",
          checked_at: "2026-12-10T12:00:00+05:30",
          calendar_verified: false,
          calendar_year: null,
          calendar_source: null,
          holiday_name: null,
        },
      ],
      feed_type: "unavailable",
      message: "No market bars are stored yet.",
    });
    vi.mocked(api.providersHealth).mockResolvedValue({ providers: [] });
    vi.mocked(api.agentsStatus).mockResolvedValue({ agents: [] });
    vi.mocked(api.financialNews).mockResolvedValue({ articles: [] });

    render(<OverviewDashboardPage />);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Your financial intelligence" })).toBeInTheDocument();
      expect(screen.getByText(/Load a dataset or synthetic fixtures/i)).toBeInTheDocument();
      expect(screen.getByText(/AI provider not configured/i)).toBeInTheDocument();
    });
  });

  it("renders Evidence Vault with verification statuses", async () => {
    vi.mocked(api.evidence).mockResolvedValue({
      evidence: [
        {
          claim_id: "clm_1",
          research_id: "res_1",
          company_id: "COMP_ALPHA",
          agent_name: "fundamental",
          claim_text: "Revenue grew 14.2% YoY.",
          verification_status: "verified",
          verification_explanation: "Matched passage.",
          confidence: 0.85,
          citation_id: "cit_1",
          document_id: "doc_1",
          passage_id: "doc_1::p0",
          document_name: "Q3 Filing",
          exact_passage: "COMP_ALPHA reported quarterly revenue growth of 14.2%.",
          page_number: 1,
          resolved: true,
        },
      ],
    });

    render(<EvidenceVaultPage />);
    await waitFor(() => {
      expect(screen.getByText("Revenue grew 14.2% YoY.")).toBeInTheDocument();
      expect(screen.getByText("Verified", { selector: "span" })).toBeInTheDocument();
    });
  });

  it("labels research sessions as runs instead of agent stages", async () => {
    const company = {
      company_id: "COMP_ALPHA",
      code: "COMP_ALPHA",
      sector: "Technology",
      market_cap_bucket: "large",
      description: "Synthetic company fixture.",
      data_source: "synthetic_fixture",
      is_fixture: 1,
      price_count: 0,
      doc_count: 0,
      last_researched_at: "2026-12-10T00:00:00Z",
    };
    vi.mocked(api.companies).mockResolvedValue({ companies: [company] });
    vi.mocked(api.companyDetail).mockResolvedValue({
      company,
      market_instruments: [],
      market_records: [],
      documents: [],
      research_sessions: [
        {
          research_id: "res_1",
          company_id: "COMP_ALPHA",
          status: "completed",
          llm_provider: "deterministic",
          llm_model: null,
          ai_executed: 0,
          summary: "Fixture research summary.",
          bull_thesis: "Synthetic evidence only.",
          bear_thesis: "Synthetic evidence only.",
          judge_decision: "Insufficient real market data.",
          parent_research_id: null,
          created_at: "2026-12-10T00:00:00Z",
          completed_at: "2026-12-10T00:00:01Z",
        },
      ],
      forecasts: [],
    });

    render(<ResearchDeskPage />);

    expect(await screen.findByText("1 research run")).toBeInTheDocument();
  });

  it("loads saved portfolio settings into the configuration form", async () => {
    vi.mocked(api.portfolio).mockResolvedValue({
      account_id: "acct_1",
      name: "SIFT Paper Desk",
      initial_capital: 100000,
      cash_balance: 100000,
      cash_weight: 1,
      invested_value: 0,
      total_value: 100000,
      total_return_pct: 0,
      current_drawdown_pct: 0,
      max_drawdown_pct: 0.15,
      volatility_annualized: null,
      sharpe_ratio: null,
      limits: {
        max_position_weight: 0.25,
        max_sector_weight: 0.4,
        max_drawdown_pct: 0.15,
      },
      positions: [],
      sector_exposure: [],
      snapshots: [],
      warnings: [],
      stress_scenarios: [],
    });
    vi.mocked(api.companies).mockResolvedValue({ companies: [] });

    render(<PaperPortfolioPage />);

    await waitFor(() => {
      expect(screen.getByLabelText("Virtual capital (₹)")).toHaveValue(100000);
      expect(screen.getByLabelText("Max position (%)")).toHaveValue(25);
      expect(screen.getByLabelText("Max sector (%)")).toHaveValue(40);
      expect(screen.getByLabelText("Max drawdown (%)")).toHaveValue(15);
    });
  });

  it("renders Threat Monitor alerts", async () => {
    vi.mocked(api.threats).mockResolvedValue({
      threats: [
        {
          threat_id: "thr_1",
          research_id: "res_1",
          company_id: "COMP_ALPHA",
          feed_id: "feed_1",
          document_id: null,
          threat_type: "prompt_injection",
          severity: "critical",
          title: "Prompt injection isolated",
          explanation: "Instruction override attempt.",
          raw_excerpt: "Ignore previous instructions",
          isolated: 1,
          created_at: "2026-01-14T00:00:00Z",
        },
      ],
    });

    render(<ThreatMonitorPage />);
    await waitFor(() => {
      expect(screen.getByText("Prompt injection isolated")).toBeInTheDocument();
      expect(screen.getByText("Isolated")).toBeInTheDocument();
    });
  });

  it("renders Market Shock Lab with all three demo scenario presets", async () => {
    vi.mocked(api.companies).mockResolvedValue({ companies: [] });
    vi.mocked(api.shockFeedList).mockResolvedValue({ feed_items: [] });

    render(<MarketShockLabPage />);
    await waitFor(() => {
      expect(screen.getByText("Real shock")).toBeInTheDocument();
      expect(screen.getByText("Fake rumour")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Poisoned document" })).toBeInTheDocument();
    });
  });
});
