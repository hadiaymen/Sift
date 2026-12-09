"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Activity, ArrowRight, Database, FlaskConical, Search, Upload } from "lucide-react";
import {
  api,
  AgentHealth,
  BrierEvaluation,
  DashboardData,
  DataProviderHealth,
  FinancialNewsItem,
  IndiaMarketOverview,
} from "@/lib/api";
import { formatIstTimestamp } from "@/lib/format";
import { Card, ErrorBanner, StatusBadge } from "@/components/ui";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export default function OverviewDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [brier, setBrier] = useState<BrierEvaluation | null>(null);
  const [indiaMarket, setIndiaMarket] = useState<IndiaMarketOverview | null>(null);
  const [providers, setProviders] = useState<DataProviderHealth[]>([]);
  const [agents, setAgents] = useState<AgentHealth[]>([]);
  const [news, setNews] = useState<FinancialNewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [dashboard, evaluation, market, providerHealth, agentStatus, newsResult] = await Promise.all([
        api.dashboard(),
        api.brierEvaluation(),
        api.indiaMarketOverview(),
        api.providersHealth(),
        api.agentsStatus(),
        api.financialNews(),
      ]);
      setData(dashboard);
      setBrier(evaluation);
      setIndiaMarket(market);
      setProviders(providerHealth.providers);
      setAgents(agentStatus.agents);
      setNews(newsResult.articles);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleLoadFixtures = async () => {
    try {
      setBusyMsg("Loading synthetic test fixtures...");
      setError(null);
      await api.loadFixtures();
      await load();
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
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusyMsg(null);
      e.target.value = "";
    }
  };

  const marketMood = useMemo(() => {
    const reports = data?.latest_reports.filter(
      (report) => report.prob_outperform !== null && report.prob_underperform !== null
    ) ?? [];
    if (reports.length === 0) return "Awaiting data";
    const averageBias =
      reports.reduce(
        (sum, report) => sum + (report.prob_outperform ?? 0) - (report.prob_underperform ?? 0),
        0
      ) / reports.length;
    if (averageBias > 0.08) return "Positive";
    if (averageBias < -0.08) return "Cautious";
    return "Balanced";
  }, [data]);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-[-0.75px] text-[#DAF1DE] sm:text-[44px] sm:leading-[1.18]">
            Your financial intelligence
          </h1>
          <p className="mt-2 text-[15px] text-[#8EB69B]">Research. Understand. Decide.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/shock-lab"
            className="inline-flex items-center gap-2 rounded-full border border-[#8EB69B]/25 bg-[#235347]/80 px-5 py-2.5 text-sm font-medium text-[#DAF1DE] backdrop-blur-md transition-colors hover:border-[#8EB69B]/60"
          >
            <FlaskConical className="h-4 w-4" aria-hidden="true" />
            Market Shock Lab
          </Link>
          <Link
            href="/research"
            className="inline-flex items-center gap-2 rounded-full bg-[#DAF1DE] px-5 py-2.5 text-sm font-semibold text-[#051F20] transition-transform hover:-translate-y-0.5"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Start research
          </Link>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#8EB69B]/25 px-4 py-2.5 text-sm text-[#8EB69B] transition-colors hover:border-[#8EB69B]/60 hover:text-[#DAF1DE]">
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Upload data</span>
            <input
              type="file"
              accept=".csv,.json,.txt,.md,.pdf"
              onChange={handleFileUpload}
              className="sr-only"
            />
          </label>
        </div>
      </section>

      {error && <ErrorBanner message={error} />}
      {busyMsg && (
        <div role="status" className="rounded-2xl border border-[#8EB69B]/25 bg-[#0B2B26] px-4 py-3 text-sm text-[#DAF1DE]">
          {busyMsg}
        </div>
      )}

      {!data?.llm_status.configured && data && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-4 py-3 text-sm text-[#FBBF24]">
          <span>
            AI provider not configured. SIFT is using deterministic research engines.
          </span>
          <button
            type="button"
            onClick={handleLoadFixtures}
            disabled={Boolean(busyMsg)}
            className="inline-flex items-center gap-2 rounded-full border border-[#FBBF24]/30 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-[#FBBF24]/10 disabled:opacity-50"
          >
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            Load synthetic fixtures
          </button>
        </div>
      )}

      <section aria-label="Key intelligence summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Market Mood",
            value: loading ? "—" : marketMood,
            detail: "Derived from active forecast probabilities",
            icon: Activity,
          },
          {
            label: "Companies Tracked",
            value: loading ? "—" : data?.total_companies ?? 0,
            detail: "In the current research dataset",
            icon: Database,
          },
          {
            label: "Forecast Accuracy",
            value: loading
              ? "—"
              : brier?.directional_accuracy !== null && brier?.directional_accuracy !== undefined
                ? `${(brier.directional_accuracy * 100).toFixed(1)}%`
                : "—",
            detail: brier ? `Based on ${brier.resolved_count} resolved forecasts` : "No resolved forecasts yet",
            icon: Activity,
          },
          {
            label: "Active Alerts",
            value: loading ? "—" : data?.recent_threats.length ?? 0,
            detail: "Recent items requiring review",
            icon: FlaskConical,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <article
              key={item.label}
              className="liquid-glass flex min-h-40 flex-col justify-between gap-4 rounded-[28px] border border-[#8EB69B]/20 p-5 sm:p-6"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-medium text-[#8EB69B]">{item.label}</h2>
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#4ADE80]/10 text-[#4ADE80]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
              </div>
              <div>
                <p className="text-3xl font-bold tabular-nums text-[#DAF1DE] sm:text-[36px]">{item.value}</p>
                <p className="mt-1 text-xs leading-5 text-[#8EB69B]">{item.detail}</p>
              </div>
            </article>
          );
        })}
      </section>

      <section
        aria-label="Indian market data and providers"
        className="grid grid-cols-1 gap-5 xl:grid-cols-12"
      >
        <Card className="liquid-glass-elevated flex flex-col gap-5 xl:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-[#DAF1DE]">India Market Snapshot</h2>
              <p className="mt-1 text-sm text-[#8EB69B]">
                INR · Asia/Kolkata · feed freshness is shown per source
              </p>
            </div>
            <StatusBadge
              status={indiaMarket?.feed_type === "live" ? "positive" : "warning"}
              label={indiaMarket?.feed_type ?? "unavailable"}
            />
          </div>
          {indiaMarket?.latest_stock_bar ? (
            <div className="rounded-2xl border border-[#8EB69B]/20 bg-[#051F20]/65 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-[#DAF1DE]">
                  {indiaMarket.latest_stock_bar.company_name} · {indiaMarket.latest_stock_bar.exchange}
                </p>
                <span className="font-mono text-lg font-semibold tabular-nums text-[#DAF1DE]">
                  {inrFormatter.format(indiaMarket.latest_stock_bar.close_price)}
                </span>
              </div>
              <p className="mt-2 text-xs text-[#8EB69B]">
                {indiaMarket.latest_stock_bar.feed_type} · trade date{" "}
                {indiaMarket.latest_stock_bar.trade_date} · source timestamp{" "}
                {formatIstTimestamp(indiaMarket.latest_stock_bar.source_timestamp, "Time unavailable")}
              </p>
            </div>
          ) : (
            <p className="rounded-2xl border border-[#8EB69B]/15 bg-[#051F20]/50 p-4 text-sm text-[#8EB69B]">
              {indiaMarket?.message ?? "No market bars are available."}
            </p>
          )}
          <div>
            <h3 className="mb-2 text-sm font-medium text-[#8EB69B]">Exchange session</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(indiaMarket?.market_sessions ?? []).map((session) => (
                <div
                  key={session.exchange}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#8EB69B]/15 bg-[#051F20]/45 px-3 py-2"
                >
                  <span className="text-sm text-[#DAF1DE]">{session.exchange}</span>
                  <StatusBadge
                    status={session.is_open === true ? "positive" : session.is_open === false ? "neutral" : "warning"}
                    label={session.status.replace(/_/g, " ")}
                  />
                </div>
              ))}
            </div>
            {indiaMarket?.market_sessions.some((session) => !session.calendar_verified) && (
              <p className="mt-2 text-xs text-[#8EB69B]">
                Exchange hours remain unknown until an operator imports a complete official holiday calendar.
              </p>
            )}
          </div>
          <div>
            <h3 className="mb-2 text-sm font-medium text-[#8EB69B]">Sector performance</h3>
            {indiaMarket?.sector_performance.length ? (
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {indiaMarket.sector_performance.slice(0, 6).map((sector) => (
                  <li
                    key={sector.sector}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#051F20]/45 px-3 py-2 text-sm"
                  >
                    <span className="truncate text-[#DAF1DE]">{sector.sector}</span>
                    <span className="font-mono tabular-nums text-[#8EB69B]">
                      {(sector.average_daily_return * 100).toFixed(2)}%
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#8EB69B]">No non-synthetic sector bars are stored yet.</p>
            )}
          </div>
        </Card>

        <div className="flex flex-col gap-5 xl:col-span-5">
          <Card className="flex flex-col gap-4">
            <div>
              <h2 className="text-xl font-semibold text-[#DAF1DE]">Latest Financial News</h2>
              <p className="mt-1 text-xs leading-5 text-[#8EB69B]">
                Headlines only. GDELT seen times are not publisher publication times; records remain unverified.
              </p>
            </div>
            {news.length ? (
              <ul className="space-y-3">
                {news.slice(0, 4).map((article) => (
                  <li key={article.article_id} className="border-t border-[#8EB69B]/15 pt-3">
                    <a
                      href={article.canonical_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-medium leading-5 text-[#DAF1DE] hover:underline"
                    >
                      {article.headline}
                    </a>
                    <p className="mt-1 text-xs text-[#8EB69B]">
                      {article.publisher} · {article.provider_name} · {article.verification_state}
                    </p>
                    <p className="mt-1 text-xs text-[#8EB69B]">
                      Seen by provider: {formatIstTimestamp(article.provider_seen_at, "Time unavailable")}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl bg-[#051F20]/45 p-3 text-sm text-[#8EB69B]">
                No fresh, relevant news metadata is stored.
              </p>
            )}
          </Card>
          <Card className="flex flex-col gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[#DAF1DE]">Data Provider Health</h2>
              <p className="mt-1 text-xs text-[#8EB69B]">Credential and licensing limits are explicit.</p>
            </div>
            <ul className="space-y-2">
              {providers.map((provider) => (
                <li key={provider.provider_name} className="rounded-xl bg-[#051F20]/45 px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#DAF1DE]">{provider.provider_name}</span>
                    <StatusBadge
                      status={provider.status === "available" ? "positive" : provider.status === "unavailable" ? "negative" : "warning"}
                      label={provider.status.replace(/_/g, " ")}
                    />
                  </div>
                  <p className="mt-1 text-xs leading-5 text-[#8EB69B]">{provider.message}</p>
                </li>
              ))}
            </ul>
            <div className="border-t border-[#8EB69B]/15 pt-3">
              <h3 className="mb-2 text-sm font-medium text-[#8EB69B]">AI Agent Status</h3>
              <ul className="space-y-2">
                {agents.map((agent) => (
                  <li
                    key={agent.agent_name}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#051F20]/45 px-3 py-2"
                  >
                    <span className="text-sm capitalize text-[#DAF1DE]">
                      {agent.agent_name} · {agent.mode}
                    </span>
                    <StatusBadge
                      status={agent.status === "completed" ? "positive" : agent.status === "completed_with_fallback" ? "warning" : "neutral"}
                      label={agent.status}
                    />
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        </div>
      </section>

      {data && (
        <section aria-label="Recent research and market watch" className="liquid-glass-elevated grid grid-cols-1 gap-6 rounded-[32px] border border-[#8EB69B]/25 p-5 sm:p-7 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-7">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-[#DAF1DE]">Recent Research</h2>
                <p className="mt-1 text-sm text-[#8EB69B]">Latest multi-agent company analyses</p>
              </div>
              <Link href="/research" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-[#051F20] hover:underline">
                All research <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {data.latest_reports.length === 0 ? (
              <Card className="border-[#8EB69B]/20">
                <p className="text-sm text-[#8EB69B]">
                  {data.total_companies === 0
                    ? "Load a dataset or synthetic fixtures to start tracking research."
                    : "No completed research yet. Start an analysis from the Research Desk."}
                </p>
                {data.total_companies === 0 && (
                  <button
                    type="button"
                    onClick={handleLoadFixtures}
                    disabled={Boolean(busyMsg)}
                    className="mt-4 rounded-full bg-[#DAF1DE] px-4 py-2 text-sm font-semibold text-[#051F20] disabled:opacity-50"
                  >
                    Load synthetic fixtures
                  </button>
                )}
              </Card>
            ) : (
              <div className="flex flex-col gap-2">
                {data.latest_reports.slice(0, 4).map((report) => (
                  <Link
                    key={report.research_id}
                    href={`/debate?research_id=${encodeURIComponent(report.research_id)}`}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[#8EB69B]/20 bg-[#051F20]/75 p-4 transition-colors hover:border-[#8EB69B]/45 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-[#DAF1DE]">{report.company_id}</span>
                        <StatusBadge
                          status={report.status === "completed" ? "positive" : "warning"}
                          label={report.status}
                        />
                      </div>
                      <p className="mt-1 line-clamp-2 text-sm text-[#8EB69B]">{report.summary}</p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-[#8EB69B]">
                      View details <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-4 lg:col-span-5">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-[#DAF1DE]">Market Watch</h2>
                <p className="mt-1 text-sm text-[#8EB69B]">Key events and trust signals</p>
              </div>
              <Link href="/threats" className="text-sm font-medium text-[#051F20] hover:underline">View all</Link>
            </div>
            {data.recent_threats.length === 0 ? (
              <Card className="border-[#8EB69B]/20">
                <p className="text-sm text-[#8EB69B]">No active threat alerts detected.</p>
                {data.recent_signals.length > 0 && (
                  <ul className="mt-3 space-y-3">
                    {data.recent_signals.slice(0, 3).map((signal) => (
                      <li key={signal.feed_id} className="border-t border-[#8EB69B]/15 pt-3">
                        <p className="text-xs text-[#8EB69B]">{signal.company_id || "MARKET"} · {signal.trust_status}</p>
                        <p className="mt-1 text-sm text-[#DAF1DE]">{signal.headline}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            ) : (
              <div className="flex flex-col gap-2">
                {data.recent_threats.slice(0, 3).map((threat) => (
                  <article key={threat.threat_id} className="rounded-2xl border border-[#8EB69B]/20 bg-[#051F20]/75 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge
                        status={threat.severity === "critical" || threat.severity === "high" ? "negative" : "warning"}
                        label={threat.severity}
                      />
                      <span className="text-xs text-[#8EB69B]">
                        {threat.company_id || "MARKET"}
                      </span>
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-[#DAF1DE]">{threat.title}</h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#8EB69B]">{threat.explanation}</p>
                  </article>
                ))}
              </div>
            )}
            <Link href="/shock-lab" className="inline-flex items-center justify-between rounded-2xl border border-[#8EB69B]/20 bg-[#0B2B26] px-4 py-3 text-sm text-[#DAF1DE] transition-colors hover:border-[#8EB69B]/45">
              Test how new events shift research
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
