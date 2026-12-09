export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = String(data.detail);
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(res.status, detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<HealthData>("/api/health"),
  dashboard: () => request<DashboardData>("/api/dashboard"),
  loadFixtures: () => request<{ status: string; ingested: Record<string, number> }>("/api/dataset/load-fixtures", { method: "POST" }),
  uploadDataset: (file: File, companyCode?: string) => {
    const fd = new FormData();
    fd.append("file", file);
    if (companyCode) fd.append("company_code", companyCode);
    return request<{ filename: string; ingested: Record<string, number> }>("/api/dataset/upload", {
      method: "POST",
      body: fd,
    });
  },
  companies: (search?: string) =>
    request<{ companies: CompanySummary[] }>(
      `/api/companies${search ? `?search=${encodeURIComponent(search)}` : ""}`
    ),
  companyDetail: (id: string) => request<CompanyDetail>(`/api/companies/${encodeURIComponent(id)}`),
  runResearch: (company_id: string, horizon_days = 30, force_rerun = false) =>
    request<{ research_id: string; cached: boolean; forecast_id?: string }>("/api/research/run", {
      method: "POST",
      body: JSON.stringify({ company_id, horizon_days, force_rerun }),
    }),
  researchSessions: (company_id?: string) =>
    request<{ sessions: ResearchSession[] }>(
      `/api/research${company_id ? `?company_id=${encodeURIComponent(company_id)}` : ""}`
    ),
  researchDetail: (id: string) =>
    request<{ session: ResearchSession; forecast: ForecastItem | null }>(
      `/api/research/${encodeURIComponent(id)}`
    ),
  researchAgents: (id: string) =>
    request<{ research_id: string; agents: AgentRunFinding[] }>(
      `/api/research/${encodeURIComponent(id)}/agents`
    ),
  researchClaims: (id: string) =>
    request<{ research_id: string; claims: EvidenceClaim[] }>(
      `/api/research/${encodeURIComponent(id)}/claims`
    ),
  evidence: (company_id?: string, verification_status?: string) => {
    const params = new URLSearchParams();
    if (company_id) params.set("company_id", company_id);
    if (verification_status) params.set("verification_status", verification_status);
    const qs = params.toString();
    return request<{ evidence: EvidenceClaim[] }>(`/api/evidence${qs ? `?${qs}` : ""}`);
  },
  threats: (company_id?: string, severity?: string) => {
    const params = new URLSearchParams();
    if (company_id) params.set("company_id", company_id);
    if (severity) params.set("severity", severity);
    const qs = params.toString();
    return request<{ threats: ThreatAlert[] }>(`/api/threats${qs ? `?${qs}` : ""}`);
  },
  forecasts: (company_id?: string) =>
    request<{ forecasts: ForecastItem[] }>(
      `/api/forecasts${company_id ? `?company_id=${encodeURIComponent(company_id)}` : ""}`
    ),
  resolveForecast: (payload: {
    forecast_id: string;
    actual_class: "outperform" | "neutral" | "underperform";
    actual_relative_return?: number;
  }) =>
    request<{ outcome_id: string; brier_score: number }>("/api/forecasts/resolve", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  brierEvaluation: () => request<BrierEvaluation>("/api/evaluation/brier"),
  portfolio: () => request<PortfolioSummary>("/api/portfolio"),
  configurePortfolio: (payload: {
    name: string;
    initial_capital: number;
    max_position_weight: number;
    max_sector_weight: number;
    max_drawdown_pct: number;
  }) =>
    request<PortfolioSummary>("/api/portfolio/configure", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  tradePortfolio: (payload: { company_id: string; action: "buy" | "sell"; quantity: number }) =>
    request<PortfolioSummary>("/api/portfolio/positions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  shockFeedList: (company_id?: string) =>
    request<{ feed_items: FeedItem[] }>(
      `/api/shocks/feed${company_id ? `?company_id=${encodeURIComponent(company_id)}` : ""}`
    ),
  submitShockFeed: (payload: {
    company_id: string;
    headline: string;
    content: string;
    source_identifier: string;
    document_reference?: string;
    category: string;
    scenario_tag: string;
    is_fixture: boolean;
  }) =>
    request<{
      feed_id: string;
      company_id: string;
      trust_status: string;
      injection_detected: boolean;
      matched_rules: string[];
    }>("/api/shocks/feed", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  rerunShock: (feed_id: string) =>
    request<{
      feed_id: string;
      company_id: string;
      research_id: string;
      parent_research_id: string | null;
      forecast_id: string;
      portfolio_warnings: string[];
    }>(`/api/shocks/${encodeURIComponent(feed_id)}/rerun`, { method: "POST" }),
};

export interface ProviderStatus {
  provider: string;
  model: string | null;
  configured: boolean;
  base_url_configured: boolean;
}

export interface HealthData {
  status: string;
  environment: string;
  database_connected: boolean;
  llm: ProviderStatus;
  dataset_loaded: boolean;
  fixture_count: number;
}

export interface DashboardData {
  total_companies: number;
  completed_analyses: number;
  active_forecasts: number;
  average_forecast_confidence: number | null;
  portfolio_value: number;
  portfolio_drawdown_pct: number;
  llm_status: ProviderStatus;
  recent_threats: ThreatAlert[];
  latest_reports: Array<{
    research_id: string;
    company_id: string;
    status: string;
    ai_executed: number;
    summary: string;
    completed_at: string;
    prob_outperform: number | null;
    prob_neutral: number | null;
    prob_underperform: number | null;
    confidence: number | null;
  }>;
  recent_signals: FeedItem[];
}

export interface CompanySummary {
  company_id: string;
  code: string;
  sector: string;
  market_cap_bucket: string;
  description: string;
  data_source: string;
  is_fixture: number;
  price_count: number;
  doc_count: number;
  last_researched_at: string | null;
}

export interface CompanyDetail {
  company: CompanySummary;
  market_records: Array<{
    trade_date: string;
    close_price: number;
    volume: number | null;
    benchmark_close: number | null;
  }>;
  documents: Array<{
    document_id: string;
    title: string;
    doc_type: string;
    source_name: string;
    published_at: string | null;
    is_fixture: number;
  }>;
  research_sessions: ResearchSession[];
  forecasts: ForecastItem[];
}

export interface ResearchSession {
  research_id: string;
  company_id: string;
  status: string;
  llm_provider: string;
  llm_model: string | null;
  ai_executed: number;
  summary: string;
  bull_thesis: string;
  bear_thesis: string;
  judge_decision: string;
  parent_research_id: string | null;
  diff_summary?: Record<string, number | string>;
  created_at: string;
  completed_at: string | null;
}

export interface AgentRunFinding {
  run_id: string;
  agent_name: string;
  agent_role: string;
  status: string;
  confidence: number;
  duration_ms: number;
  ai_executed: number;
  error_message: string | null;
  stance: string;
  summary: string;
  arguments: string[];
  risks: string[];
  metrics: Record<string, unknown>;
  rebuttals: string[];
}

export interface EvidenceClaim {
  claim_id: string;
  research_id: string;
  company_id: string;
  agent_name: string;
  claim_text: string;
  verification_status: "verified" | "partially_supported" | "unverified" | "contradicted";
  verification_explanation: string;
  confidence: number;
  citation_id: string | null;
  document_id: string | null;
  passage_id: string | null;
  document_name: string;
  exact_passage: string;
  page_number: number | null;
  resolved: number | boolean;
}

export interface ThreatAlert {
  threat_id: string;
  research_id: string | null;
  company_id: string | null;
  feed_id: string | null;
  document_id: string | null;
  threat_type: string;
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  explanation: string;
  raw_excerpt: string;
  isolated: number;
  created_at: string;
}

export interface ForecastItem {
  forecast_id: string;
  version: number;
  research_id: string;
  company_id: string;
  forecast_date: string;
  horizon_days: number;
  prob_outperform: number;
  prob_neutral: number;
  prob_underperform: number;
  expected_relative_return: number | null;
  confidence: number;
  uncertainty_note: string;
  rationale: string;
  supporting_evidence: string[];
  is_active: number;
  outcome_id?: string | null;
  actual_class?: string | null;
  brier_score?: number | null;
}

export interface BrierEvaluation {
  resolved_count: number;
  mean_brier_score: number | null;
  directional_accuracy: number | null;
  calibration_bins: Array<{
    range: string;
    count: number;
    avg_predicted_prob: number | null;
    empirical_accuracy: number | null;
  }>;
}

export interface PortfolioSummary {
  account_id: string;
  name: string;
  initial_capital: number;
  cash_balance: number;
  cash_weight: number;
  invested_value: number;
  total_value: number;
  total_return_pct: number;
  current_drawdown_pct: number;
  max_drawdown_pct: number;
  volatility_annualized: number | null;
  sharpe_ratio: number | null;
  limits: {
    max_position_weight: number;
    max_sector_weight: number;
    max_drawdown_pct: number;
  };
  positions: Array<{
    position_id: string;
    company_id: string;
    sector: string;
    quantity: number;
    avg_cost: number;
    current_price: number;
    market_value: number;
    unrealized_pnl: number;
    unrealized_pnl_pct: number;
    weight: number;
  }>;
  sector_exposure: Array<{ sector: string; market_value: number; weight: number }>;
  snapshots: Array<{ snapshot_date: string; total_value: number; drawdown_pct: number }>;
  warnings: string[];
  stress_scenarios: Array<{ scenario: string; estimated_impact: number; post_shock_value: number }>;
}

export interface FeedItem {
  feed_id: string;
  company_id: string | null;
  headline: string;
  content: string;
  source_identifier: string;
  timestamp: string;
  category: string;
  trust_status: string;
  scenario_tag: string | null;
  is_fixture: number;
  injection_detected: number;
}
