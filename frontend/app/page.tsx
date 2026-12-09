"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  api,
  CompanySummary,
  DashboardData,
  MarketOverviewData,
  NewsArticle,
} from "@/lib/api";
import { formatINRCompact, formatISTTimeOnly } from "@/lib/format";
import { StitchShell } from "@/components/StitchShell";

const RANGES = ["1D", "1W", "1M", "1Y", "5Y"] as const;

export default function OverviewPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [range, setRange] = useState<(typeof RANGES)[number]>("1M");
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [market, setMarket] = useState<MarketOverviewData | null>(null);
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [news, setNews] = useState<NewsArticle[]>([]);
  const [chartBars, setChartBars] = useState<Array<{ date: string; close: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      setError(null);
      const [dashRes, mktRes, compRes, newsRes] = await Promise.all([
        api.dashboard(),
        api.marketOverview().catch(() => null),
        api.companies(),
        api.news(undefined, true, 4).catch(() => ({ articles: [] })),
      ]);
      setDashboard(dashRes);
      setMarket(mktRes);
      setCompanies(compRes.companies);
      setNews(newsRes.articles);

      if (compRes.companies.length > 0) {
        const detail = await api
          .companyDetail(compRes.companies[0].company_id)
          .catch(() => null);
        if (detail && detail.market_records.length > 0) {
          setChartBars(
            detail.market_records.map((r) => ({
              date: r.trade_date,
              close: r.close_price,
            }))
          );
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load overview telemetry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleLoadFixtures = async () => {
    try {
      setBusyMsg("Loading synthetic test fixtures...");
      setError(null);
      await api.loadFixtures();
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load fixtures.");
    } finally {
      setBusyMsg(null);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setBusyMsg(`Uploading ${file.name}...`);
      setError(null);
      await api.uploadDataset(file);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dataset upload failed.");
    } finally {
      setBusyMsg(null);
      e.target.value = "";
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/markets?search=${encodeURIComponent(q)}` : "/markets");
  };

  const nseSession = market?.market_sessions?.find((s) => s.exchange === "NSE");
  const sessionLabel = nseSession
    ? nseSession.is_open
      ? "NSE OPEN"
      : "NSE CLOSED"
    : "NSE / BSE";

  const indexCards = [
    {
      name: "NIFTY 50",
      sub: "NSE BENCHMARK",
      data: market?.indices?.find((i) => i.index_code.includes("NIFTY 50") || i.index_code === "NIFTY50"),
      path: "M2 28 L16 24 L28 26 L42 16 L56 18 L68 9 L78 6",
    },
    {
      name: "SENSEX",
      sub: "BSE 30 INDEX",
      data: market?.indices?.find((i) => i.index_code.includes("SENSEX")),
      path: "M2 26 L18 27 L30 20 L45 21 L58 13 L70 11 L78 7",
    },
    {
      name: "BANK NIFTY",
      sub: "NSE BANKING",
      data: market?.indices?.find((i) => i.index_code.includes("BANK")),
      path: "M2 12 L18 10 L32 16 L46 15 L60 22 L70 21 L78 26",
    },
  ];

  const latestReport = dashboard?.latest_reports?.[0] ?? null;

  const displayedChartBars = React.useMemo(() => {
    if (chartBars.length === 0) return [];
    const sliceCount =
      range === "1D" ? 2 : range === "1W" ? 5 : range === "1M" ? 22 : range === "1Y" ? 252 : chartBars.length;
    return chartBars.slice(-sliceCount);
  }, [chartBars, range]);

  return (
    <StitchShell
      title="Overview"
      subtitle={`INDIA MARKET DESK • ${formatISTTimeOnly(new Date().toISOString())}`}
      headerRight={
        <>
          <form onSubmit={handleSearchSubmit} className="relative flex-1 sm:w-72 md:w-80">
            <span className="sr-only">Search Indian stocks or AI research</span>
            <span
              className="material-symbols-outlined text-[18px] text-text-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search NSE/BSE or company code..."
              className="w-full pl-10 pr-4 py-2 rounded-full bg-surface-dark text-pure-white placeholder:text-text-secondary border border-divider font-body text-body-sm focus:border-pure-white focus:ring-0"
            />
          </form>

          <span className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-charcoal border border-divider font-mono text-mono-sm text-pure-white">
            <span className="w-2 h-2 rounded-full bg-pure-white" />
            {sessionLabel}
          </span>

          <Link
            href="/ai-intelligence#integrity"
            aria-label="Threat notifications"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-charcoal text-on-surface-charcoal border border-divider hover:bg-surface-mid transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              notifications
            </span>
          </Link>

          <Link
            href="/portfolio"
            aria-label="Portfolio Profile"
            className="w-10 h-10 rounded-full bg-surface-raised text-on-surface-raised flex items-center justify-center font-display text-title-sm font-bold border border-pure-white/30"
          >
            AV
          </Link>
        </>
      }
    >
      {error && (
        <div
          role="alert"
          className="rounded-card bg-surface-charcoal border border-border px-5 py-3 flex items-center justify-between gap-4 text-body-sm text-pure-white"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={loadAll}
            className="px-3 py-1 rounded-button bg-primary text-on-primary font-label text-label-sm"
          >
            Retry
          </button>
        </div>
      )}

      {busyMsg && (
        <div className="rounded-card bg-surface-charcoal border border-divider px-5 py-3 font-mono text-mono-sm text-pure-white">
          {busyMsg}
        </div>
      )}

      {/* Dataset Empty / Upload Action Strip */}
      {!loading && dashboard && dashboard.total_companies === 0 && (
        <section
          aria-label="Dataset Setup"
          className="rounded-container bg-surface-charcoal border border-divider p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div>
            <h2 className="font-headline text-title-md text-pure-white">
              No market dataset loaded
            </h2>
            <p className="font-body text-body-sm text-text-secondary mt-1">
              Upload an anonymised dataset (CSV, JSON, TXT, PDF) or load clearly labelled synthetic test fixtures.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-button bg-primary text-on-primary font-label text-label-lg hover:bg-pure-white">
              <span>Upload Dataset</span>
              <input
                type="file"
                accept=".csv,.json,.txt,.md,.pdf"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={handleLoadFixtures}
              disabled={Boolean(busyMsg)}
              className="px-4 py-2 rounded-button bg-surface-dark text-pure-white border border-divider font-label text-label-lg hover:bg-surface-mid disabled:opacity-50"
            >
              Load Synthetic Fixtures
            </button>
          </div>
        </section>
      )}

      {/* TOP ROW: 3 Raised Silver Index Cards */}
      <section
        aria-label="Key Indian Market Indices"
        className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-5 items-stretch"
      >
        {indexCards.map((idx) => (
          <article
            key={idx.name}
            className="rounded-card bg-surface-raised text-on-surface-raised p-5 border border-pure-white/30 shadow-lg flex flex-col justify-between gap-4 relative"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-title text-title-md text-on-surface-raised">
                  {idx.name}
                </h2>
                <p className="font-mono text-mono-sm text-text-muted-light">
                  {idx.sub}
                </p>
              </div>
              <svg className="w-20 h-9" viewBox="0 0 80 36" fill="none" aria-hidden="true">
                <path
                  d={idx.path}
                  stroke="#171717"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div className="flex items-end justify-between gap-3 pt-2">
              <div>
                <p className="font-display text-headline-lg text-on-surface-raised tabular-nums">
                  {idx.data ? idx.data.close_value.toLocaleString("en-IN") : "Unavailable"}
                </p>
                <p className="font-mono text-mono-sm text-text-muted-light tabular-nums">
                  {idx.data ? `${idx.data.trade_date} • ${idx.data.provider_name}` : "No index bar synced"}
                </p>
              </div>
              <div className="px-3.5 py-2 rounded-widget bg-surface text-pure-white font-mono text-mono-md tabular-nums shadow-inner">
                {idx.data ? idx.data.feed_type.toUpperCase() : "—"}
              </div>
            </div>
          </article>
        ))}
      </section>

      {/* MIDDLE ASYMMETRIC SPLIT: Market Overview (8 cols) + AI Market Intelligence (4 cols) */}
      <section
        aria-label="Market Overview and AI Intelligence"
        className="grid grid-cols-1 xl:grid-cols-12 gap-4 md:gap-5 items-stretch"
      >
        {/* MAIN LARGE PANEL: Market Overview */}
        <article className="xl:col-span-8 rounded-container bg-surface-raised text-on-surface-raised p-5 md:p-6 border border-pure-white/30 shadow-lg flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="font-headline text-headline-md text-on-surface-raised">
                  Market Overview
                </h2>
                <span className="px-2.5 py-1 rounded-label bg-surface text-pure-white font-mono text-mono-sm">
                  {dashboard?.total_companies
                    ? `${dashboard.total_companies} ENTITIES ACTIVE`
                    : "AWAITING DATA"}
                </span>
              </div>
              <p className="font-mono text-mono-sm text-text-muted-light mt-1">
                {companies[0]
                  ? `${companies[0].code} Trajectory • ${companies[0].sector}`
                  : "Upload dataset or load fixtures to render price trajectory"}
              </p>
            </div>

            <div
              className="inline-flex items-center gap-1 p-1 rounded-button bg-surface text-pure-white"
              role="tablist"
              aria-label="Chart time range"
            >
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={range === r}
                  onClick={() => setRange(r)}
                  className={
                    range === r
                      ? "px-3 py-1.5 rounded-label bg-surface-highlight text-on-surface-highlight font-mono text-mono-sm font-medium"
                      : "px-3 py-1.5 rounded-label font-mono text-mono-sm text-text-secondary hover:text-pure-white"
                  }
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Monochrome Analytical Chart Area */}
          <div className="w-full rounded-card bg-surface-highlight/60 border border-surface/15 p-4">
            {displayedChartBars.length > 0 ? (
              <div className="w-full h-56 md:h-64" aria-label="Market price trajectory chart">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={displayedChartBars}>
                    <defs>
                      <linearGradient id="monoArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#171717" stopOpacity={0.22} />
                        <stop offset="100%" stopColor="#171717" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#454545" strokeOpacity={0.25} strokeDasharray="4 4" />
                    <XAxis dataKey="date" stroke="#454545" fontSize={11} />
                    <YAxis stroke="#454545" fontSize={11} domain={["auto", "auto"]} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#171717",
                        borderColor: "#454545",
                        color: "#F5F5F5",
                        borderRadius: "10px",
                        fontSize: "12px",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="close"
                      stroke="#171717"
                      strokeWidth={2.5}
                      fill="url(#monoArea)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-56 md:h-64 flex flex-col items-center justify-center text-center">
                <p className="font-title text-title-sm text-on-surface-raised">
                  No price series available
                </p>
                <p className="font-body text-body-sm text-text-muted-light mt-1">
                  Load synthetic fixtures or upload market CSV data to inspect historical curves.
                </p>
              </div>
            )}
          </div>

          {/* Notched Bottom Inset Row */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            <div className="md:col-span-9 rounded-card bg-surface text-on-surface p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <span className="font-mono text-mono-sm text-text-secondary">
                  PAPER PORTFOLIO SNAPSHOT (INR)
                </span>
                <p className="font-title text-title-sm text-pure-white tabular-nums">
                  {dashboard
                    ? `${formatINRCompact(dashboard.portfolio_value)} • Drawdown ${(dashboard.portfolio_drawdown_pct * 100).toFixed(2)}%`
                    : "Loading portfolio..."}
                </p>
                <p className="font-body text-body-sm text-text-secondary">
                  {dashboard
                    ? `${dashboard.completed_analyses} completed analyses • ${dashboard.active_forecasts} active forecasts`
                    : "Connecting to backend..."}
                </p>
              </div>
              <Link
                href="/markets"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-button bg-surface-charcoal text-pure-white border border-divider hover:bg-surface-mid font-label text-label-lg shrink-0 self-start sm:self-center"
              >
                <span>View Markets</span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            </div>

            <div className="md:col-span-3 rounded-card bg-surface-highlight text-on-surface-highlight p-4 border border-surface/15 flex flex-col justify-center gap-1">
              <span className="font-mono text-mono-sm text-text-muted-light">
                AVG CONFIDENCE
              </span>
              <span className="font-display text-headline-md text-on-surface-highlight tabular-nums">
                {dashboard?.average_forecast_confidence !== null &&
                dashboard?.average_forecast_confidence !== undefined
                  ? `${(dashboard.average_forecast_confidence * 100).toFixed(0)}%`
                  : "—"}
              </span>
              <span className="font-mono text-mono-sm text-text-muted-light">
                {dashboard?.llm_status.configured ? "LLM Active" : "Deterministic"}
              </span>
            </div>
          </div>
        </article>

        {/* RIGHT PANEL: AI Market Intelligence with Fanned Layered Cards */}
        <article className="xl:col-span-4 rounded-container bg-surface-charcoal text-on-surface-charcoal p-5 md:p-6 border border-divider flex flex-col justify-between gap-5 overflow-hidden">
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-headline text-headline-md text-pure-white">
                  AI Market Intelligence
                </h2>
                <p className="font-mono text-mono-sm text-text-secondary mt-1">
                  5 AGENTS • {dashboard?.llm_status.configured ? "LLM READY" : "DETERMINISTIC"}
                </p>
              </div>
              <div className="w-10 h-10 rounded-full bg-surface-raised text-on-surface-raised flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  neurology
                </span>
              </div>
            </div>

            <div className="rounded-card bg-surface-dark border border-divider p-4 flex flex-col gap-2">
              <span className="font-label text-label-sm text-text-secondary uppercase">
                Latest Judge Synthesis
              </span>
              <p className="font-title text-title-md text-pure-white">
                {latestReport ? latestReport.company_id : "Awaiting Research Run"}
              </p>
              <p className="font-body text-body-sm text-text-secondary line-clamp-3">
                {latestReport
                  ? latestReport.summary
                  : "Run the 5-agent desk from AI Research or Discover to synthesize verified filings, market bars, and threat checks."}
              </p>
            </div>

            <ul className="flex flex-col gap-2 font-body text-body-sm text-on-surface-charcoal">
              <li className="flex items-center justify-between py-1.5 border-b border-divider">
                <span className="text-text-secondary">Completed Analyses</span>
                <span className="font-mono text-mono-sm text-pure-white tabular-nums">
                  {dashboard?.completed_analyses ?? 0}
                </span>
              </li>
              <li className="flex items-center justify-between py-1.5 border-b border-divider">
                <span className="text-text-secondary">Active Forecasts</span>
                <span className="font-mono text-mono-sm text-pure-white tabular-nums">
                  {dashboard?.active_forecasts ?? 0}
                </span>
              </li>
              <li className="flex items-center justify-between py-1.5">
                <span className="text-text-secondary">Integrity Threats</span>
                <span className="font-mono text-mono-sm text-pure-white tabular-nums">
                  {dashboard?.recent_threats?.length ?? 0} Alert(s)
                </span>
              </li>
            </ul>
          </div>

          {/* Fanned Layered Grayscale Cards Visual + Open Research CTA */}
          <div className="flex flex-col gap-4 pt-2">
            <div className="relative h-28 flex items-end justify-end pr-2" aria-hidden="true">
              <div className="w-40 h-24 rounded-widget bg-surface-mid border border-pure-white/10 absolute right-12 bottom-0 -rotate-12" />
              <div className="w-40 h-24 rounded-widget bg-silver-grey border border-pure-white/20 absolute right-6 bottom-0 -rotate-6" />
              <div className="w-44 h-24 rounded-widget bg-surface-highlight text-on-surface-highlight border border-pure-white/40 p-3 relative z-10 flex flex-col justify-between shadow-lg">
                <span className="font-mono text-mono-sm text-text-muted-light">JUDGE AGENT</span>
                <span className="font-title text-title-sm text-on-surface-highlight">
                  {latestReport?.confidence !== null && latestReport?.confidence !== undefined
                    ? `Confidence: ${(latestReport.confidence * 100).toFixed(0)}%`
                    : "Ready to Run"}
                </span>
              </div>
            </div>

            <Link
              href="/ai-intelligence"
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-button bg-primary text-on-primary font-label text-label-lg hover:bg-pure-white transition-colors"
            >
              <span>Open Research Workspace</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          </div>
        </article>
      </section>

      {/* BOTTOM MODULES: Recent News, Active Companies, Threat Alerts, Recently Researched */}
      <section
        aria-label="Market Movers and Research"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 md:gap-5 items-stretch"
      >
        {/* Recent Market News */}
        <article className="rounded-card bg-surface-charcoal border border-divider p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-sm text-pure-white">Recent Market News</h2>
            <Link href="/news" className="font-mono text-mono-sm text-text-secondary hover:text-pure-white">
              ALL →
            </Link>
          </div>
          <div className="flex flex-col divide-y divide-divider">
            {news.length > 0 ? (
              news.slice(0, 2).map((n) => (
                <Link
                  key={n.article_id}
                  href="/news"
                  className="py-2.5 flex flex-col gap-1 hover:opacity-80"
                >
                  <span className="font-body text-body-sm text-pure-white line-clamp-2">
                    {n.headline}
                  </span>
                  <span className="font-mono text-mono-sm text-text-secondary">
                    {n.publisher || n.provider_name} • {n.sentiment_label.toUpperCase()}
                  </span>
                </Link>
              ))
            ) : dashboard?.recent_signals?.length ? (
              dashboard.recent_signals.slice(0, 2).map((s) => (
                <Link
                  key={s.feed_id}
                  href="/news"
                  className="py-2.5 flex flex-col gap-1 hover:opacity-80"
                >
                  <span className="font-body text-body-sm text-pure-white line-clamp-2">
                    {s.headline}
                  </span>
                  <span className="font-mono text-mono-sm text-text-secondary">
                    {s.source_identifier} • {s.trust_status.toUpperCase()}
                  </span>
                </Link>
              ))
            ) : (
              <p className="py-2 text-body-sm text-text-secondary">No market news synced yet.</p>
            )}
          </div>
        </article>

        {/* Dataset Entities / Movers */}
        <article className="rounded-card bg-surface-charcoal border border-divider p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-sm text-pure-white">Tracked Equities</h2>
            <span className="font-mono text-mono-sm text-text-secondary">NSE / BSE</span>
          </div>
          <div className="flex flex-col divide-y divide-divider">
            {companies.length > 0 ? (
              companies.slice(0, 2).map((c) => (
                <Link
                  key={c.company_id}
                  href={`/company-analysis?company_id=${encodeURIComponent(c.company_id)}`}
                  className="py-2.5 flex items-center justify-between hover:opacity-80"
                >
                  <div>
                    <p className="font-mono text-mono-md text-pure-white">{c.code}</p>
                    <p className="font-body text-body-sm text-text-secondary">{c.sector}</p>
                  </div>
                  <span className="font-mono text-mono-sm text-pure-white tabular-nums">
                    {c.price_count} bars
                  </span>
                </Link>
              ))
            ) : (
              <p className="py-2 text-body-sm text-text-secondary">No equities loaded.</p>
            )}
          </div>
        </article>

        {/* Threat Alerts */}
        <article className="rounded-card bg-surface-charcoal border border-divider p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-sm text-pure-white">Integrity Alerts</h2>
            <Link href="/ai-intelligence#integrity" className="font-mono text-mono-sm text-text-secondary hover:text-pure-white">
              ALL →
            </Link>
          </div>
          <div className="flex flex-col divide-y divide-divider">
            {dashboard?.recent_threats?.length ? (
              dashboard.recent_threats.slice(0, 2).map((t) => (
                <Link
                  key={t.threat_id}
                  href="/ai-intelligence#integrity"
                  className="py-2.5 flex items-center justify-between gap-2 hover:opacity-80"
                >
                  <div className="min-w-0">
                    <p className="font-body text-body-sm text-pure-white truncate">{t.title}</p>
                    <p className="font-mono text-mono-sm text-text-secondary">
                      {t.company_id || "MARKET"}
                    </p>
                  </div>
                  <span className="font-mono text-mono-sm text-pure-white shrink-0">
                    {t.severity.toUpperCase()}
                  </span>
                </Link>
              ))
            ) : (
              <p className="py-2 text-body-sm text-text-secondary">No active integrity alerts.</p>
            )}
          </div>
        </article>

        {/* Recently Researched Companies (Raised Silver Card) */}
        <article className="rounded-card bg-surface-raised text-on-surface-raised border border-pure-white/30 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-sm text-on-surface-raised">
              Recently Researched
            </h2>
            <span className="font-mono text-mono-sm text-text-muted-light">AI READY</span>
          </div>
          <div className="flex flex-col gap-2.5">
            {companies.length > 0 ? (
              companies.slice(0, 2).map((c) => (
                <Link
                  key={c.company_id}
                  href={`/company-analysis?company_id=${encodeURIComponent(c.company_id)}`}
                  className="p-3 rounded-widget bg-surface text-pure-white flex items-center justify-between hover:bg-surface-charcoal transition-colors"
                >
                  <span className="font-mono text-mono-md">{c.code}</span>
                  <span className="font-mono text-mono-sm text-text-secondary">
                    {c.last_researched_at ? "ANALYSED" : "INSPECT →"}
                  </span>
                </Link>
              ))
            ) : (
              <p className="font-body text-body-sm text-text-muted-light">
                Load dataset to research companies.
              </p>
            )}
          </div>
        </article>
      </section>
    </StitchShell>
  );
}
