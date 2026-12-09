import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import OverviewDashboardPage from "@/app/page";
import EvidenceVaultPage from "@/app/evidence/page";
import ThreatMonitorPage from "@/app/threats/page";
import MarketShockLabPage from "@/app/shock-lab/page";
import { api } from "@/lib/api";

vi.mock("@/lib/api", () => ({
  api: {
    health: vi.fn(),
    dashboard: vi.fn(),
    loadFixtures: vi.fn(),
    companies: vi.fn(),
    evidence: vi.fn(),
    threats: vi.fn(),
    shockFeedList: vi.fn(),
  },
}));

describe("SIFT Frontend Pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders Overview Dashboard empty state when no companies are loaded", async () => {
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

    render(<OverviewDashboardPage />);
    await waitFor(() => {
      expect(screen.getByText("Overview Dashboard")).toBeInTheDocument();
      expect(screen.getByText("No dataset loaded")).toBeInTheDocument();
      expect(screen.getByText(/AI Provider Status:/i)).toBeInTheDocument();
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
      expect(screen.getByText("VERIFIED")).toBeInTheDocument();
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
      expect(screen.getByText("Preset: Real Shock (Rate Hike)")).toBeInTheDocument();
      expect(screen.getByText("Preset: Fake Shock (Fraud Rumour)")).toBeInTheDocument();
      expect(screen.getByText("Preset: Poisoned Document (Injection)")).toBeInTheDocument();
    });
  });
});
