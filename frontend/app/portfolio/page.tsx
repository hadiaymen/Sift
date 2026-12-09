"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { api, CompanySummary, PortfolioSummary } from "@/lib/api";
import {
  Card,
  ErrorBanner,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/ui";

const SECTOR_COLORS = ["#38B67A", "#60A5FA", "#E5B65C", "#E36B6B", "#A78BFA"];

export default function PaperPortfolioPage() {
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Trade form
  const [tradeCompany, setTradeCompany] = useState("");
  const [tradeAction, setTradeAction] = useState<"buy" | "sell">("buy");
  const [tradeQty, setTradeQty] = useState("50");

  // Risk config form
  const [capitalInput, setCapitalInput] = useState("1000000");
  const [maxPosPct, setMaxPosPct] = useState("25");
  const [maxSecPct, setMaxSecPct] = useState("40");
  const [maxDdPct, setMaxDdPct] = useState("15");

  const load = useCallback(async () => {
    try {
      setError(null);
      const [pf, comps] = await Promise.all([api.portfolio(), api.companies()]);
      setPortfolio(pf);
      setCompanies(comps.companies);
      if (!tradeCompany && comps.companies.length > 0) {
        setTradeCompany(comps.companies[0].company_id);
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
      const res = await api.tradePortfolio({
        company_id: tradeCompany,
        action: tradeAction,
        quantity: Number(tradeQty),
      });
      setPortfolio(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Trade rejected by risk engine.");
    }
  };

  const handleConfigure = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      const res = await api.configurePortfolio({
        name: "SIFT Paper Desk",
        initial_capital: Number(capitalInput),
        max_position_weight: Number(maxPosPct) / 100,
        max_sector_weight: Number(maxSecPct) / 100,
        max_drawdown_pct: Number(maxDdPct) / 100,
      });
      setPortfolio(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to configure portfolio.");
    }
  };

  return (
    <div>
      <PageHeader
        title="Paper Portfolio"
        subtitle="Simulated virtual capital engine with deterministic backend risk limits. No real-money brokerage execution."
      />
      {error && <ErrorBanner message={error} />}

      {portfolio && (
        <div className="space-y-6">
          {portfolio.warnings.length > 0 && (
            <div className="rounded-lg border border-[#E5B65C]/50 bg-[#E5B65C]/10 p-4 text-xs text-[#E5B65C]">
              <div className="font-semibold">Risk Warnings</div>
              <ul className="mt-1 list-disc pl-4">
                {portfolio.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Portfolio Value"
              value={`₹${portfolio.total_value.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`}
              tone="positive"
            />
            <StatCard
              label="Cash Balance"
              value={`₹${portfolio.cash_balance.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`}
              hint={`Weight: ${(portfolio.cash_weight * 100).toFixed(1)}%`}
            />
            <StatCard
              label="Current Drawdown"
              value={`${(portfolio.current_drawdown_pct * 100).toFixed(2)}%`}
              hint={`Limit: ${(portfolio.limits.max_drawdown_pct * 100).toFixed(0)}%`}
              tone={portfolio.current_drawdown_pct > 0.08 ? "negative" : "neutral"}
            />
            <StatCard
              label="Total Return"
              value={`${(portfolio.total_return_pct * 100).toFixed(2)}%`}
              tone={portfolio.total_return_pct >= 0 ? "positive" : "negative"}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Execute Simulated Trade */}
            <Card className="lg:col-span-6">
              <h2 className="mb-3 text-sm font-semibold text-[#F4F5F6]">Simulate Paper Order</h2>
              <form onSubmit={handleTrade} className="space-y-3">
                <div>
                  <label htmlFor="trade-company" className="block text-xs text-[#929AA3]">
                    Company Code
                  </label>
                  <select
                    id="trade-company"
                    value={tradeCompany}
                    onChange={(e) => setTradeCompany(e.target.value)}
                    className="mt-1 w-full rounded border border-[#272D32] bg-[#0B0D0F] px-3 py-2 text-sm text-[#F4F5F6]"
                  >
                    {companies.map((c) => (
                      <option key={c.company_id} value={c.company_id}>
                        {c.code} ({c.sector})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="trade-action" className="block text-xs text-[#929AA3]">
                      Action
                    </label>
                    <select
                      id="trade-action"
                      value={tradeAction}
                      onChange={(e) => setTradeAction(e.target.value as "buy" | "sell")}
                      className="mt-1 w-full rounded border border-[#272D32] bg-[#0B0D0F] px-3 py-2 text-sm text-[#F4F5F6]"
                    >
                      <option value="buy">Buy (Long)</option>
                      <option value="sell">Sell (Reduce)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="trade-qty" className="block text-xs text-[#929AA3]">
                      Quantity (Units)
                    </label>
                    <input
                      id="trade-qty"
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={tradeQty}
                      onChange={(e) => setTradeQty(e.target.value)}
                      className="mt-1 w-full rounded border border-[#272D32] bg-[#0B0D0F] px-3 py-2 text-sm text-[#F4F5F6]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!tradeCompany}
                  className="w-full rounded-md bg-[#38B67A] py-2 text-xs font-semibold text-[#0B0D0F] hover:bg-[#38B67A]/90 disabled:opacity-50"
                >
                  Execute Simulated Order
                </button>
              </form>
            </Card>

            {/* Configure Risk Limits */}
            <Card className="lg:col-span-6">
              <h2 className="mb-3 text-sm font-semibold text-[#F4F5F6]">Configure Capital &amp; Risk Limits</h2>
              <form onSubmit={handleConfigure} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cfg-cap" className="block text-xs text-[#929AA3]">
                      Initial Virtual Capital (₹)
                    </label>
                    <input
                      id="cfg-cap"
                      type="number"
                      min="1000"
                      value={capitalInput}
                      onChange={(e) => setCapitalInput(e.target.value)}
                      className="mt-1 w-full rounded border border-[#272D32] bg-[#0B0D0F] px-3 py-2 text-sm text-[#F4F5F6]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-pos" className="block text-xs text-[#929AA3]">
                      Max Position Weight (%)
                    </label>
                    <input
                      id="cfg-pos"
                      type="number"
                      min="1"
                      max="100"
                      value={maxPosPct}
                      onChange={(e) => setMaxPosPct(e.target.value)}
                      className="mt-1 w-full rounded border border-[#272D32] bg-[#0B0D0F] px-3 py-2 text-sm text-[#F4F5F6]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-sec" className="block text-xs text-[#929AA3]">
                      Max Sector Weight (%)
                    </label>
                    <input
                      id="cfg-sec"
                      type="number"
                      min="1"
                      max="100"
                      value={maxSecPct}
                      onChange={(e) => setMaxSecPct(e.target.value)}
                      className="mt-1 w-full rounded border border-[#272D32] bg-[#0B0D0F] px-3 py-2 text-sm text-[#F4F5F6]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-dd" className="block text-xs text-[#929AA3]">
                      Max Drawdown Limit (%)
                    </label>
                    <input
                      id="cfg-dd"
                      type="number"
                      min="1"
                      max="100"
                      value={maxDdPct}
                      onChange={(e) => setMaxDdPct(e.target.value)}
                      className="mt-1 w-full rounded border border-[#272D32] bg-[#0B0D0F] px-3 py-2 text-sm text-[#F4F5F6]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-md border border-[#272D32] bg-[#191E22] py-2 text-xs font-medium text-[#F4F5F6] hover:bg-[#272D32]"
                >
                  Reset &amp; Apply Limits
                </button>
              </form>
            </Card>
          </div>

          {/* Positions & Sector Exposure */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <h2 className="mb-3 text-sm font-semibold text-[#F4F5F6]">Open Paper Positions</h2>
              {portfolio.positions.length === 0 ? (
                <p className="text-xs text-[#929AA3]">No open positions. Portfolio is 100% cash.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#272D32] text-[#929AA3]">
                      <tr>
                        <th className="py-2 pr-3">Company</th>
                        <th className="py-2 pr-3">Sector</th>
                        <th className="py-2 pr-3 text-right">Qty</th>
                        <th className="py-2 pr-3 text-right">Price</th>
                        <th className="py-2 pr-3 text-right">Value</th>
                        <th className="py-2 text-right">Weight</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#272D32]">
                      {portfolio.positions.map((p) => (
                        <tr key={p.position_id}>
                          <td className="py-2 pr-3 font-mono font-semibold">{p.company_id}</td>
                          <td className="py-2 pr-3 text-[#929AA3]">{p.sector}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{p.quantity}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">₹{p.current_price.toFixed(2)}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">₹{p.market_value.toLocaleString("en-IN")}</td>
                          <td className="py-2 text-right tabular-nums">{(p.weight * 100).toFixed(1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card className="lg:col-span-4">
              <h2 className="mb-3 text-sm font-semibold text-[#F4F5F6]">Sector Exposure</h2>
              {portfolio.sector_exposure.length === 0 ? (
                <p className="text-xs text-[#929AA3]">No sector allocation yet.</p>
              ) : (
                <div className="h-48 w-full" aria-label="Sector exposure pie chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={portfolio.sector_exposure}
                        dataKey="market_value"
                        nameKey="sector"
                        cx="50%"
                        cy="50%"
                        outerRadius={70}
                      >
                        {portfolio.sector_exposure.map((_, idx) => (
                          <Cell key={idx} fill={SECTOR_COLORS[idx % SECTOR_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: "#121518", borderColor: "#272D32", fontSize: "12px" }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          {/* Stress Testing */}
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F4F5F6]">Deterministic Stress Scenarios</h2>
              <StatusBadge
                status="info"
                label={`Volatility: ${portfolio.volatility_annualized !== null ? `${(portfolio.volatility_annualized * 100).toFixed(1)}%` : "Insufficient obs."}`}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {portfolio.stress_scenarios.map((s) => (
                <div key={s.scenario} className="rounded border border-[#272D32] bg-[#0B0D0F] p-3">
                  <div className="text-xs font-medium text-[#F4F5F6]">{s.scenario}</div>
                  <div className="mt-1 text-sm font-semibold text-[#E36B6B]">
                    ₹{s.estimated_impact.toLocaleString("en-IN")}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#929AA3]">
                    Post-shock value: ₹{s.post_shock_value.toLocaleString("en-IN")}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
