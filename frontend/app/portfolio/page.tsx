"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, BriefcaseBusiness, CheckCircle2 } from "lucide-react";
import { api, CompanySummary, PortfolioSummary } from "@/lib/api";
import { Card, ErrorBanner, PageHeader, StatusBadge } from "@/components/ui";

const formatRupees = (value: number) =>
  `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

export default function PaperPortfolioPage() {
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tradeCompany, setTradeCompany] = useState("");
  const [tradeAction, setTradeAction] = useState<"buy" | "sell">("buy");
  const [tradeQty, setTradeQty] = useState("50");
  const [capitalInput, setCapitalInput] = useState("1000000");
  const [maxPosPct, setMaxPosPct] = useState("25");
  const [maxSecPct, setMaxSecPct] = useState("40");
  const [maxDdPct, setMaxDdPct] = useState("15");

  const load = useCallback(async () => {
    try {
      setError(null);
      const [summary, companyResult] = await Promise.all([api.portfolio(), api.companies()]);
      setPortfolio(summary);
      setCapitalInput(String(summary.initial_capital));
      setMaxPosPct(String(summary.limits.max_position_weight * 100));
      setMaxSecPct(String(summary.limits.max_sector_weight * 100));
      setMaxDdPct(String(summary.limits.max_drawdown_pct * 100));
      setCompanies(companyResult.companies);
      if (!tradeCompany && companyResult.companies.length > 0) {
        setTradeCompany(companyResult.companies[0].company_id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load paper portfolio.");
    }
  }, [tradeCompany]);

  useEffect(() => {
    load();
  }, [load]);

  const handleTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tradeCompany) return;
    try {
      setError(null);
      setPortfolio(await api.tradePortfolio({
        company_id: tradeCompany,
        action: tradeAction,
        quantity: Number(tradeQty),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Trade rejected by risk engine.");
    }
  };

  const handleConfigure = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      setPortfolio(await api.configurePortfolio({
        name: "SIFT Paper Desk",
        initial_capital: Number(capitalInput),
        max_position_weight: Number(maxPosPct) / 100,
        max_sector_weight: Number(maxSecPct) / 100,
        max_drawdown_pct: Number(maxDdPct) / 100,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to configure portfolio.");
    }
  };

  return (
    <div>
      <PageHeader
        title="Practice Portfolio"
        subtitle="Explore investment decisions without real money."
        actions={
          <span role="note" className="inline-flex items-center gap-2 rounded-full border border-[#8EB69B]/35 bg-[#235347] px-4 py-2 text-xs font-medium text-[#DAF1DE]">
            <BriefcaseBusiness className="h-4 w-4 text-[#8EB69B]" aria-hidden="true" />
            Simulated paper portfolio · No real trades
          </span>
        }
      />
      {error && <ErrorBanner message={error} />}

      {portfolio && (
        <div className="flex flex-col gap-6">
          {portfolio.warnings.length > 0 && (
            <div className="rounded-2xl border border-[#FBBF24]/30 bg-[#FBBF24]/10 p-4 text-sm text-[#FBBF24]">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                Risk warnings
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5">
                {portfolio.warnings.map((warning, index) => <li key={index}>{warning}</li>)}
              </ul>
            </div>
          )}

          <section aria-label="Portfolio summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Virtual portfolio value", value: formatRupees(portfolio.total_value), detail: `${(portfolio.total_return_pct * 100).toFixed(2)}% overall performance`, tone: "text-[#DAF1DE]" },
              { label: "Available virtual cash", value: formatRupees(portfolio.cash_balance), detail: `${(portfolio.cash_weight * 100).toFixed(1)}% available`, tone: "text-[#DAF1DE]" },
              { label: "How much it has fallen", value: `${(portfolio.current_drawdown_pct * 100).toFixed(2)}%`, detail: `Maximum allowed: ${(portfolio.limits.max_drawdown_pct * 100).toFixed(0)}%`, tone: portfolio.current_drawdown_pct > 0.08 ? "text-[#F87171]" : "text-[#DAF1DE]" },
              { label: "Risk level", value: portfolio.warnings.length > 0 ? "Review" : "Within limits", detail: `${portfolio.positions.length} active holdings`, tone: portfolio.warnings.length > 0 ? "text-[#FBBF24]" : "text-[#4ADE80]" },
            ].map((item) => (
              <article key={item.label} className="liquid-glass flex min-h-36 flex-col justify-between rounded-[28px] border border-[#8EB69B]/20 p-5 sm:p-6">
                <span className="text-sm text-[#8EB69B]">{item.label}</span>
                <div>
                  <p className={`mt-3 text-2xl font-bold tabular-nums sm:text-3xl ${item.tone}`}>{item.value}</p>
                  <p className="mt-1 text-xs text-[#8EB69B]">{item.detail}</p>
                </div>
              </article>
            ))}
          </section>

          <section className="grid grid-cols-1 gap-5 rounded-[32px] bg-[#DAF1DE] p-5 text-[#051F20] shadow-2xl sm:p-7 lg:grid-cols-12">
            <div className="flex flex-col gap-6 lg:col-span-7">
              <div>
                <h2 className="mb-4 text-xl font-semibold">Current holdings</h2>
                {portfolio.positions.length === 0 ? (
                  <p className="rounded-2xl bg-[#C5E6CB]/70 p-4 text-sm text-[#235347]">
                    No open positions. Your portfolio is currently held in virtual cash.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {portfolio.positions.map((position) => {
                      const overLimit = position.weight > portfolio.limits.max_position_weight;
                      return (
                        <article
                          key={position.position_id}
                          className={`flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center ${
                            overLimit ? "bg-[#051F20] text-[#DAF1DE]" : "bg-[#C5E6CB]/75 text-[#051F20]"
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold">{position.company_id}</span>
                              {overLimit && <StatusBadge status="warning" label="Above position limit" />}
                            </div>
                            <p className={`mt-1 text-xs ${overLimit ? "text-[#8EB69B]" : "text-[#235347]"}`}>
                              {position.quantity} virtual units · {position.sector} · {(position.weight * 100).toFixed(1)}% allocation
                            </p>
                          </div>
                          <div className="sm:text-right">
                            <p className="font-semibold tabular-nums">{formatRupees(position.market_value)}</p>
                            <p className={`mt-1 text-xs tabular-nums ${position.unrealized_pnl_pct >= 0 ? "text-[#15803D]" : "text-[#B91C1C]"}`}>
                              {position.unrealized_pnl_pct >= 0 ? "+" : ""}{(position.unrealized_pnl_pct * 100).toFixed(2)}%
                            </p>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <h2 className="mb-3 text-xl font-semibold">Portfolio history</h2>
                {portfolio.snapshots.length === 0 ? (
                  <p className="rounded-2xl bg-[#C5E6CB]/70 p-4 text-sm text-[#235347]">No portfolio snapshots are available yet.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {portfolio.snapshots.slice(-4).reverse().map((snapshot) => (
                      <li key={snapshot.snapshot_date} className="flex items-center justify-between gap-3 rounded-xl bg-[#C5E6CB]/70 px-4 py-3 text-sm text-[#235347]">
                        <span>{snapshot.snapshot_date}</span>
                        <span className="font-mono tabular-nums">{formatRupees(snapshot.total_value)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <form onSubmit={handleTrade} className="rounded-[24px] bg-[#051F20] p-5 text-[#DAF1DE]">
                <h3 className="mb-4 text-lg font-semibold">Practice a transaction</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="trade-company" className="mb-1.5 block text-xs text-[#8EB69B]">Company</label>
                    <select
                      id="trade-company"
                      value={tradeCompany}
                      onChange={(e) => setTradeCompany(e.target.value)}
                      className="w-full rounded-xl border border-[#8EB69B]/25 bg-[#0B2B26] px-3 py-2.5 text-sm text-[#DAF1DE]"
                    >
                      {companies.map((company) => (
                        <option key={company.company_id} value={company.company_id}>{company.code} · {company.sector}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="trade-action" className="mb-1.5 block text-xs text-[#8EB69B]">Action</label>
                    <select
                      id="trade-action"
                      value={tradeAction}
                      onChange={(e) => setTradeAction(e.target.value as "buy" | "sell")}
                      className="w-full rounded-xl border border-[#8EB69B]/25 bg-[#0B2B26] px-3 py-2.5 text-sm text-[#DAF1DE]"
                    >
                      <option value="buy">Buy</option>
                      <option value="sell">Sell</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="trade-qty" className="mb-1.5 block text-xs text-[#8EB69B]">Quantity</label>
                    <input
                      id="trade-qty"
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={tradeQty}
                      onChange={(e) => setTradeQty(e.target.value)}
                      className="w-full rounded-xl border border-[#8EB69B]/25 bg-[#0B2B26] px-3 py-2.5 text-sm text-[#DAF1DE]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={!tradeCompany}
                  className="mt-4 w-full rounded-full bg-[#DAF1DE] py-3 text-sm font-semibold text-[#051F20] transition-transform hover:-translate-y-0.5 disabled:opacity-50"
                >
                  Execute simulated order
                </button>
              </form>
            </div>

            <aside className="flex flex-col gap-5 rounded-[24px] border border-[#8EB69B]/20 bg-[#051F20] p-5 text-[#DAF1DE] lg:col-span-5 lg:p-6">
              <div>
                <h2 className="text-xl font-semibold">Allocation &amp; risk limits</h2>
                <p className="mt-1 text-sm text-[#8EB69B]">Current position weights against configured caps</p>
              </div>
              {portfolio.positions.length === 0 ? (
                <p className="text-sm text-[#8EB69B]">Position allocations will appear here after a practice trade.</p>
              ) : (
                <div className="flex flex-col gap-4">
                  {portfolio.positions.map((position) => (
                    <div key={position.position_id}>
                      <div className="mb-1.5 flex justify-between gap-2 text-xs">
                        <span>{position.company_id}</span>
                        <span className="font-mono text-[#8EB69B]">
                          {(position.weight * 100).toFixed(1)}% / {(portfolio.limits.max_position_weight * 100).toFixed(0)}% max
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`${position.company_id} allocation`}
                        aria-valuenow={position.weight * 100}
                        aria-valuemin={0}
                        aria-valuemax={portfolio.limits.max_position_weight * 100}
                        className="h-2 overflow-hidden rounded-full bg-[#163832]"
                      >
                        <div
                          className={`h-full rounded-full ${position.weight > portfolio.limits.max_position_weight ? "bg-[#FBBF24]" : "bg-[#4ADE80]"}`}
                          style={{ width: `${Math.min(position.weight / portfolio.limits.max_position_weight, 1) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2 border-t border-[#8EB69B]/15 pt-4 text-sm">
                {portfolio.warnings.length > 0 ? (
                  <AlertTriangle className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-[#4ADE80]" aria-hidden="true" />
                )}
                <span>{portfolio.warnings.length > 0 ? `${portfolio.warnings.length} risk warnings` : "No active risk warnings"}</span>
              </div>

              <form onSubmit={handleConfigure} className="border-t border-[#8EB69B]/15 pt-4">
                <h3 className="mb-3 font-semibold">Configure risk limits</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cfg-cap" className="mb-1 block text-xs text-[#8EB69B]">Virtual capital (₹)</label>
                    <input id="cfg-cap" type="number" min="1000" value={capitalInput} onChange={(e) => setCapitalInput(e.target.value)} className="w-full rounded-xl border border-[#8EB69B]/25 bg-[#0B2B26] px-3 py-2 text-sm text-[#DAF1DE]" />
                  </div>
                  <div>
                    <label htmlFor="cfg-pos" className="mb-1 block text-xs text-[#8EB69B]">Max position (%)</label>
                    <input id="cfg-pos" type="number" min="1" max="100" value={maxPosPct} onChange={(e) => setMaxPosPct(e.target.value)} className="w-full rounded-xl border border-[#8EB69B]/25 bg-[#0B2B26] px-3 py-2 text-sm text-[#DAF1DE]" />
                  </div>
                  <div>
                    <label htmlFor="cfg-sec" className="mb-1 block text-xs text-[#8EB69B]">Max sector (%)</label>
                    <input id="cfg-sec" type="number" min="1" max="100" value={maxSecPct} onChange={(e) => setMaxSecPct(e.target.value)} className="w-full rounded-xl border border-[#8EB69B]/25 bg-[#0B2B26] px-3 py-2 text-sm text-[#DAF1DE]" />
                  </div>
                  <div>
                    <label htmlFor="cfg-dd" className="mb-1 block text-xs text-[#8EB69B]">Max drawdown (%)</label>
                    <input id="cfg-dd" type="number" min="1" max="100" value={maxDdPct} onChange={(e) => setMaxDdPct(e.target.value)} className="w-full rounded-xl border border-[#8EB69B]/25 bg-[#0B2B26] px-3 py-2 text-sm text-[#DAF1DE]" />
                  </div>
                </div>
                <button type="submit" className="mt-3 w-full rounded-full border border-[#8EB69B]/30 px-4 py-2.5 text-sm font-medium text-[#DAF1DE] transition-colors hover:bg-[#163832]">
                  Apply configuration
                </button>
              </form>
            </aside>
          </section>

          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-[#DAF1DE]">Stress testing</h2>
                <p className="mt-1 text-sm text-[#8EB69B]">Estimated portfolio impacts under deterministic scenarios</p>
              </div>
              <StatusBadge
                status="info"
                label={`Annual volatility: ${portfolio.volatility_annualized !== null ? `${(portfolio.volatility_annualized * 100).toFixed(1)}%` : "Insufficient observations"}`}
              />
            </div>
            {portfolio.stress_scenarios.length === 0 ? (
              <p className="text-sm text-[#8EB69B]">Stress estimates will appear once the portfolio has market exposure.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {portfolio.stress_scenarios.map((scenario) => (
                  <article key={scenario.scenario} className="rounded-2xl border border-[#8EB69B]/20 bg-[#051F20]/70 p-4">
                    <h3 className="text-sm font-medium text-[#DAF1DE]">{scenario.scenario}</h3>
                    <p className="mt-2 text-lg font-semibold tabular-nums text-[#F87171]">{formatRupees(scenario.estimated_impact)}</p>
                    <p className="mt-1 text-xs text-[#8EB69B]">Estimated value after shock: {formatRupees(scenario.post_shock_value)}</p>
                  </article>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
