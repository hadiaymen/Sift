"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, BrierEvaluation, ForecastItem } from "@/lib/api";
import {
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/ui";

export default function ForecastCentrePage() {
  const [forecasts, setForecasts] = useState<ForecastItem[]>([]);
  const [brier, setBrier] = useState<BrierEvaluation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [fc, br] = await Promise.all([api.forecasts(), api.brierEvaluation()]);
      setForecasts(fc.forecasts);
      setBrier(br);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load forecasts.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleResolve = async (
    forecast_id: string,
    actual_class: "outperform" | "neutral" | "underperform"
  ) => {
    try {
      setResolvingId(forecast_id);
      setError(null);
      await api.resolveForecast({ forecast_id, actual_class });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to resolve forecast outcome.");
    } finally {
      setResolvingId(null);
    }
  };

  const chartData = forecasts.slice(0, 8).map((f) => ({
    name: `${f.company_id} v${f.version}`,
    Outperform: Math.round(f.prob_outperform * 100),
    Neutral: Math.round(f.prob_neutral * 100),
    Underperform: Math.round(f.prob_underperform * 100),
  }));

  return (
    <div>
      <PageHeader
        title="Forecast Centre"
        subtitle="Calibrated 3-class benchmark-relative probabilities (summing to 100%), immutable versions, and Brier score evaluation."
      />
      {error && <ErrorBanner message={error} />}

      {brier && (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="Resolved Forecasts" value={brier.resolved_count} />
          <StatCard
            label="Mean Multiclass Brier Score"
            value={brier.mean_brier_score !== null ? brier.mean_brier_score.toFixed(4) : "—"}
            hint="Lower is better (0.00 = perfect, 2.00 = worst)"
          />
          <StatCard
            label="Directional Accuracy"
            value={
              brier.directional_accuracy !== null
                ? `${(brier.directional_accuracy * 100).toFixed(1)}%`
                : "—"
            }
          />
        </div>
      )}

      {forecasts.length === 0 ? (
        <EmptyState
          title="No forecasts generated yet"
          description="Run a research workflow in the Research Desk to generate calibrated probability forecasts."
        />
      ) : (
        <div className="space-y-6">
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-[#F4F5F6]">
              Probability Distribution Across Active &amp; Recent Forecasts (%)
            </h2>
            <div className="h-64 w-full" aria-label="Forecast probabilities bar chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid stroke="#272D32" strokeDasharray="3 3" />
                  <XAxis dataKey="name" stroke="#929AA3" fontSize={11} />
                  <YAxis stroke="#929AA3" fontSize={11} domain={[0, 100]} />
                  <Tooltip contentStyle={{ backgroundColor: "#121518", borderColor: "#272D32", fontSize: "12px" }} />
                  <Bar dataKey="Outperform" stackId="a" fill="#38B67A" />
                  <Bar dataKey="Neutral" stackId="a" fill="#60A5FA" />
                  <Bar dataKey="Underperform" stackId="a" fill="#E36B6B" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="space-y-4">
            {forecasts.map((f) => (
              <Card key={f.forecast_id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#F4F5F6]">{f.company_id}</span>
                    <StatusBadge
                      status={f.is_active ? "info" : "neutral"}
                      label={`v${f.version} · ${f.horizon_days}d horizon`}
                    />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[#929AA3]">
                    <span>Confidence: {(f.confidence * 100).toFixed(0)}%</span>
                    {f.brier_score !== null && f.brier_score !== undefined && (
                      <StatusBadge status="positive" label={`Brier: ${f.brier_score.toFixed(4)}`} />
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-3 rounded border border-[#272D32] bg-[#0B0D0F] p-3 text-center">
                  <div>
                    <div className="text-[11px] text-[#929AA3]">P(Outperform)</div>
                    <div className="text-base font-semibold text-[#38B67A]">
                      {(f.prob_outperform * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#929AA3]">P(Neutral)</div>
                    <div className="text-base font-semibold text-blue-400">
                      {(f.prob_neutral * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#929AA3]">P(Underperform)</div>
                    <div className="text-base font-semibold text-[#E36B6B]">
                      {(f.prob_underperform * 100).toFixed(1)}%
                    </div>
                  </div>
                </div>

                <p className="mt-3 text-xs text-[#F4F5F6]">{f.rationale}</p>
                {f.uncertainty_note && (
                  <p className="mt-1 text-xs text-[#E5B65C]">Uncertainty: {f.uncertainty_note}</p>
                )}

                {!f.outcome_id && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#272D32] pt-3">
                    <span className="text-xs text-[#929AA3]">Resolve actual outcome for Brier evaluation:</span>
                    {(["outperform", "neutral", "underperform"] as const).map((cls) => (
                      <button
                        key={cls}
                        type="button"
                        disabled={resolvingId === f.forecast_id}
                        onClick={() => handleResolve(f.forecast_id, cls)}
                        className="rounded border border-[#272D32] bg-[#191E22] px-2.5 py-1 text-xs capitalize text-[#F4F5F6] hover:bg-[#272D32] disabled:opacity-50"
                      >
                        {cls}
                      </button>
                    ))}
                  </div>
                )}
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
