"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Database, Upload } from "lucide-react";
import { api, DashboardData } from "@/lib/api";
import {
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/ui";

export default function OverviewDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await api.dashboard();
      setData(res);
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

  return (
    <div>
      <PageHeader
        title="Overview Dashboard"
        subtitle="Live desk telemetry across anonymised entities, verified research, threats, and paper portfolio."
        actions={
          <>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#272D32] bg-[#191E22] px-3 py-1.5 text-xs font-medium text-[#F4F5F6] hover:bg-[#272D32]">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload Dataset (CSV/JSON/TXT/PDF)</span>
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
              className="inline-flex items-center gap-2 rounded-md border border-[#272D32] bg-[#121518] px-3 py-1.5 text-xs font-medium text-[#929AA3] hover:bg-[#191E22] hover:text-[#F4F5F6] disabled:opacity-50"
            >
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Load Synthetic Fixtures</span>
            </button>
          </>
        }
      />

      {error && <ErrorBanner message={error} />}
      {busyMsg && (
        <div className="mb-4 rounded-md border border-blue-400/30 bg-blue-400/10 px-4 py-2 text-xs text-blue-300">
          {busyMsg}
        </div>
      )}

      {data && !data.llm_status.configured && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-[#E5B65C]/40 bg-[#E5B65C]/10 px-4 py-3 text-xs text-[#E5B65C]">
          <span>
            AI Provider Status: <strong>Not Configured</strong>. SIFT is running deterministic quantitative, filing-extraction, and security-verification engines only. Set <code>SIFT_LLM_PROVIDER</code> and credentials in <code>.env</code> to enable live LLM reasoning.
          </span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i} className="h-24 animate-pulse" />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard label="Companies in Dataset" value={data.total_companies} />
            <StatCard label="Completed Analyses" value={data.completed_analyses} />
            <StatCard label="Active Forecasts" value={data.active_forecasts} />
            <StatCard
              label="Avg Forecast Confidence"
              value={
                data.average_forecast_confidence !== null
                  ? `${(data.average_forecast_confidence * 100).toFixed(1)}%`
                  : "—"
              }
              hint="Model confidence (distinct from probability)"
            />
            <StatCard
              label="Paper Portfolio Value"
              value={`₹${data.portfolio_value.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`}
              tone="positive"
            />
            <StatCard
              label="Portfolio Drawdown"
              value={`${(data.portfolio_drawdown_pct * 100).toFixed(2)}%`}
              tone={data.portfolio_drawdown_pct > 0.1 ? "negative" : "neutral"}
            />
          </div>

          {data.total_companies === 0 ? (
            <div className="mt-6">
              <EmptyState
                title="No dataset loaded"
                description="Upload an anonymised market dataset (CSV, JSON, TXT, or PDF) or load clearly labelled synthetic test fixtures to begin."
              />
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#F4F5F6]">Latest Agent Reports</h2>
                  <Link href="/research" className="text-xs text-blue-400 hover:underline">
                    Open Research Desk
                  </Link>
                </div>
                {data.latest_reports.length === 0 ? (
                  <p className="text-xs text-[#929AA3]">No completed research sessions yet. Select a company in the Research Desk.</p>
                ) : (
                  <ul className="space-y-3">
                    {data.latest_reports.map((r) => (
                      <li key={r.research_id} className="rounded border border-[#272D32] bg-[#191E22] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-[#F4F5F6]">{r.company_id}</span>
                          <StatusBadge
                            status={r.ai_executed ? "positive" : "warning"}
                            label={r.ai_executed ? "LLM Executed" : "Deterministic"}
                          />
                        </div>
                        <p className="mt-1.5 text-xs text-[#929AA3] line-clamp-2">{r.summary}</p>
                        {r.prob_outperform !== null && (
                          <div className="mt-2 flex gap-3 text-[11px] text-[#929AA3]">
                            <span>Outperform: {(r.prob_outperform * 100).toFixed(0)}%</span>
                            <span>Neutral: {((r.prob_neutral || 0) * 100).toFixed(0)}%</span>
                            <span>Underperform: {((r.prob_underperform || 0) * 100).toFixed(0)}%</span>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#F4F5F6]">Recent Threat Alerts</h2>
                  <Link href="/threats" className="text-xs text-blue-400 hover:underline">
                    Open Threat Monitor
                  </Link>
                </div>
                {data.recent_threats.length === 0 ? (
                  <p className="text-xs text-[#929AA3]">No active threat alerts detected.</p>
                ) : (
                  <ul className="space-y-3">
                    {data.recent_threats.map((t) => (
                      <li key={t.threat_id} className="rounded border border-[#272D32] bg-[#191E22] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#F4F5F6]">{t.title}</span>
                          <StatusBadge
                            status={t.severity === "critical" || t.severity === "high" ? "negative" : "warning"}
                            label={t.severity.toUpperCase()}
                          />
                        </div>
                        <p className="mt-1 text-xs text-[#929AA3]">{t.explanation}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card className="lg:col-span-2">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#F4F5F6]">Recent Market Signals</h2>
                  <Link href="/shock-lab" className="text-xs text-blue-400 hover:underline">
                    Open Market Shock Lab
                  </Link>
                </div>
                {data.recent_signals.length === 0 ? (
                  <p className="text-xs text-[#929AA3]">No market feed signals ingested yet.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {data.recent_signals.map((s) => (
                      <div key={s.feed_id} className="rounded border border-[#272D32] bg-[#191E22] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs text-[#929AA3]">{s.company_id || "MARKET"}</span>
                          <StatusBadge
                            status={s.trust_status === "flagged" ? "negative" : "warning"}
                            label={s.trust_status.toUpperCase()}
                          />
                        </div>
                        <div className="mt-1 text-xs font-medium text-[#F4F5F6]">{s.headline}</div>
                        <div className="mt-1 text-[11px] text-[#929AA3]">
                          Source: {s.source_identifier} {s.is_fixture ? "· [SYNTHETIC FIXTURE]" : ""}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
