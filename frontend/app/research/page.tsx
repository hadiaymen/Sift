"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Play, RefreshCw, Search } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, CompanyDetail, CompanySummary } from "@/lib/api";
import { Card, EmptyState, ErrorBanner, PageHeader, StatusBadge } from "@/components/ui";

export default function ResearchDeskPage() {
  const [search, setSearch] = useState("");
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [detail, setDetail] = useState<CompanyDetail | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRunId, setLastRunId] = useState<string | null>(null);

  const fetchCompanies = useCallback(async (q?: string) => {
    try {
      const res = await api.companies(q);
      setCompanies(res.companies);
      if (!selectedId && res.companies.length > 0) {
        setSelectedId(res.companies[0].company_id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load companies.");
    }
  }, [selectedId]);

  useEffect(() => {
    fetchCompanies(search);
  }, [fetchCompanies, search]);

  const loadDetail = useCallback(async (cid: string) => {
    if (!cid) return;
    try {
      const res = await api.companyDetail(cid);
      setDetail(res);
      if (res.research_sessions.length > 0) {
        setLastRunId(res.research_sessions[0].research_id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load company details.");
    }
  }, []);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const handleRunResearch = async (forceRerun: boolean) => {
    if (!selectedId) return;
    try {
      setRunning(true);
      setError(null);
      const res = await api.runResearch(selectedId, 30, forceRerun);
      setLastRunId(res.research_id);
      await loadDetail(selectedId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Research workflow failed.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Research Desk"
        subtitle="Browse anonymised companies, inspect scoped market records, and execute the 5-agent research workflow."
      />
      {error && <ErrorBanner message={error} />}

      {companies.length === 0 ? (
        <EmptyState
          title="No companies available"
          description="Load a dataset or synthetic fixtures from the Overview Dashboard to begin researching companies."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-4">
            <label htmlFor="company-search" className="block text-xs font-medium text-[#929AA3]">
              Search by Company Code or Sector
            </label>
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#929AA3]" aria-hidden="true" />
              <input
                id="company-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="e.g. COMP_ALPHA"
                className="w-full rounded-md border border-[#272D32] bg-[#0B0D0F] py-2 pl-8 pr-3 text-sm text-[#F4F5F6] placeholder-[#929AA3]"
              />
            </div>

            <ul className="mt-4 max-h-[460px] space-y-2 overflow-y-auto">
              {companies.map((c) => {
                const active = c.company_id === selectedId;
                return (
                  <li key={c.company_id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(c.company_id)}
                      className={`w-full rounded-md border p-3 text-left transition-colors ${
                        active
                          ? "border-[#38B67A]/60 bg-[#191E22]"
                          : "border-[#272D32] bg-[#0B0D0F] hover:bg-[#191E22]/60"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-semibold text-[#F4F5F6]">{c.code}</span>
                        {c.is_fixture === 1 && (
                          <span className="text-[10px] uppercase tracking-wider text-[#E5B65C]">Fixture</span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-[#929AA3]">
                        {c.sector} · {c.price_count} prices · {c.doc_count} docs
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>

          <div className="space-y-6 lg:col-span-8">
            {detail && (
              <>
                <Card>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-mono text-lg font-bold text-[#F4F5F6]">{detail.company.code}</h2>
                        <StatusBadge status="info" label={detail.company.sector} />
                      </div>
                      <p className="mt-1 text-xs text-[#929AA3]">{detail.company.description}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleRunResearch(false)}
                        disabled={running}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#38B67A] px-3 py-2 text-xs font-semibold text-[#0B0D0F] hover:bg-[#38B67A]/90 disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{running ? "Running Agents..." : "Run Research"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRunResearch(true)}
                        disabled={running}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#272D32] bg-[#191E22] px-3 py-2 text-xs font-medium text-[#F4F5F6] hover:bg-[#272D32] disabled:opacity-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Force Rerun</span>
                      </button>
                    </div>
                  </div>

                  {detail.market_records.length > 0 && (
                    <div className="mt-5 h-56 w-full" aria-label={`Price history chart for ${detail.company.code}`}>
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={detail.market_records}>
                          <CartesianGrid stroke="#272D32" strokeDasharray="3 3" />
                          <XAxis dataKey="trade_date" stroke="#929AA3" fontSize={11} />
                          <YAxis stroke="#929AA3" fontSize={11} domain={["auto", "auto"]} />
                          <Tooltip
                            contentStyle={{ backgroundColor: "#121518", borderColor: "#272D32", fontSize: "12px" }}
                          />
                          <Line type="monotone" dataKey="close_price" name="Close Price" stroke="#38B67A" strokeWidth={2} dot={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </Card>

                <Card>
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#F4F5F6]">Completed Research Sessions</h3>
                    {lastRunId && (
                      <Link
                        href={`/debate?research_id=${encodeURIComponent(lastRunId)}`}
                        className="text-xs font-medium text-blue-400 hover:underline"
                      >
                        Inspect Agent Debate →
                      </Link>
                    )}
                  </div>
                  {detail.research_sessions.length === 0 ? (
                    <p className="text-xs text-[#929AA3]">No research sessions run yet for this company.</p>
                  ) : (
                    <ul className="space-y-3">
                      {detail.research_sessions.map((s) => (
                        <li key={s.research_id} className="rounded border border-[#272D32] bg-[#191E22] p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-xs text-[#929AA3]">{s.research_id}</span>
                            <div className="flex items-center gap-2">
                              <StatusBadge
                                status={s.ai_executed ? "positive" : "warning"}
                                label={s.ai_executed ? "AI Executed" : "Deterministic"}
                              />
                              <Link
                                href={`/debate?research_id=${encodeURIComponent(s.research_id)}`}
                                className="text-xs text-blue-400 hover:underline"
                              >
                                View Debate
                              </Link>
                            </div>
                          </div>
                          <p className="mt-2 text-xs text-[#F4F5F6]">{s.summary}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
