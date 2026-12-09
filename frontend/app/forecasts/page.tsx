"use client";

import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ExplanationModeContext } from "@/components/AppShell";
import { api, BrierEvaluation, ForecastItem, ModelForecast } from "@/lib/api";
import { Card, EmptyState, ErrorBanner, PageHeader, StatusBadge } from "@/components/ui";

const OUTCOMES = [
  { key: "prob_outperform", label: "Positive outcome", description: "Relative performance above benchmark", color: "#4ADE80" },
  { key: "prob_neutral", label: "Neutral outcome", description: "Performance near the benchmark", color: "#8EB69B" },
  { key: "prob_underperform", label: "Negative outcome", description: "Relative performance below benchmark", color: "#FBBF24" },
] as const;

export default function ForecastCentrePage() {
  const [forecasts, setForecasts] = useState<ForecastItem[]>([]);
  const [modelForecasts, setModelForecasts] = useState<ModelForecast[]>([]);
  const [brier, setBrier] = useState<BrierEvaluation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const explanationMode = useContext(ExplanationModeContext);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [forecastResult, evaluation, modelResult] = await Promise.all([
        api.forecasts(),
        api.brierEvaluation(),
        api.modelForecasts(),
      ]);
      setForecasts(forecastResult.forecasts);
      setBrier(evaluation);
      setModelForecasts(modelResult.forecasts);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load forecasts.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const currentForecast = useMemo(
    () => forecasts.find((forecast) => forecast.is_active) ?? forecasts[0] ?? null,
    [forecasts]
  );
  const currentModelForecast = useMemo(() => {
    if (!currentForecast) return null;
    const candidates = modelForecasts.filter(
      (forecast) => forecast.company_id === currentForecast.company_id
    );
    if (candidates.length === 0) return null;
    const requestedSessions = (currentForecast.horizon_days * 252) / 365;
    return candidates.reduce((closest, candidate) =>
      Math.abs(candidate.horizon_sessions - requestedSessions) <
      Math.abs(closest.horizon_sessions - requestedSessions)
        ? candidate
        : closest
    );
  }, [currentForecast, modelForecasts]);
  const totalProbability = currentForecast
    ? currentForecast.prob_outperform + currentForecast.prob_neutral + currentForecast.prob_underperform
    : 0;

  const handleResolve = async (
    forecastId: string,
    actualClass: "outperform" | "neutral" | "underperform"
  ) => {
    try {
      setResolvingId(forecastId);
      setError(null);
      await api.resolveForecast({ forecast_id: forecastId, actual_class: actualClass });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to resolve forecast outcome.");
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Market Forecasts"
        subtitle={
          explanationMode === "simple"
            ? "A data-based estimate of possible price direction—not a promise."
            : "Chronologically validated multinomial probabilities from verified, non-synthetic OHLCV history."
        }
        actions={
          currentForecast && (
            <>
              <span className="rounded-full border border-[#8EB69B]/25 bg-[#163832] px-4 py-2 font-mono text-xs text-[#DAF1DE]">
                {currentForecast.company_id}
              </span>
              <span className="rounded-full bg-[#DAF1DE] px-4 py-2 text-xs font-semibold text-[#051F20]">
                Horizon: {currentForecast.horizon_days} days
              </span>
            </>
          )
        }
      />
      {error && <ErrorBanner message={error} />}

      {currentForecast && (
        <div className="flex flex-col gap-6">
          <section aria-label="Outcome probabilities totaling 100%" className="liquid-glass flex flex-col gap-5 rounded-[32px] border border-[#8EB69B]/20 p-5 sm:p-7">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-xl font-semibold text-[#DAF1DE]">Possible return outlook</h2>
                <p className="mt-1 text-sm text-[#8EB69B]">
                  {explanationMode === "simple"
                    ? "The model estimates whether the price may rise, stay near its current range, or fall. It cannot guarantee what will happen."
                    : "Three-class model probabilities for rise, stable, and fall outcomes; they do not estimate return magnitude."}
                </p>
              </div>
              <span className="font-mono text-sm tabular-nums text-[#8EB69B]">
                Total: {(totalProbability * 100).toFixed(0)}%
              </span>
            </div>

            <div
              role="img"
              aria-label={`${(currentForecast.prob_outperform * 100).toFixed(0)}% positive, ${(currentForecast.prob_neutral * 100).toFixed(0)}% neutral, ${(currentForecast.prob_underperform * 100).toFixed(0)}% negative outcome probability`}
              className="flex h-6 w-full gap-1 overflow-hidden rounded-full bg-[#051F20] p-1"
            >
              <span className="h-full rounded-full bg-[#4ADE80]" style={{ width: `${currentForecast.prob_outperform * 100}%` }} />
              <span className="h-full rounded-full bg-[#8EB69B]" style={{ width: `${currentForecast.prob_neutral * 100}%` }} />
              <span className="h-full rounded-full bg-[#FBBF24]" style={{ width: `${currentForecast.prob_underperform * 100}%` }} />
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {OUTCOMES.map((outcome) => {
                const probability = currentForecast[outcome.key];
                return (
                  <article key={outcome.key} className="flex flex-col justify-between gap-2 rounded-[24px] border border-[#8EB69B]/20 bg-[#051F20]/80 p-5">
                    <span className="text-sm font-medium" style={{ color: outcome.color }}>{outcome.label}</span>
                    <p className="text-3xl font-bold tabular-nums text-[#DAF1DE]">
                      {(probability * 100).toFixed(1)}%
                    </p>
                    <p className="text-xs leading-5 text-[#8EB69B]">{outcome.description}</p>
                  </article>
                );
              })}
            </div>
          </section>

          {explanationMode === "technical" && currentModelForecast && (
            <Card className="liquid-glass flex flex-col gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#DAF1DE]">Model validation and data provenance</h2>
                <p className="mt-1 text-xs text-[#8EB69B]">
                  {currentModelForecast.model_name} v{currentModelForecast.model_version} ·{" "}
                  {currentModelForecast.exchange}:{currentModelForecast.symbol}
                </p>
              </div>
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl bg-[#051F20]/50 p-3">
                  <dt className="text-xs text-[#8EB69B]">Source data through</dt>
                  <dd className="mt-1 text-[#DAF1DE]">{currentModelForecast.source_max_timestamp}</dd>
                </div>
                <div className="rounded-xl bg-[#051F20]/50 p-3">
                  <dt className="text-xs text-[#8EB69B]">Target session estimate</dt>
                  <dd className="mt-1 text-[#DAF1DE]">
                    {currentModelForecast.target_date} · {currentModelForecast.horizon_sessions} sessions
                  </dd>
                </div>
                <div className="rounded-xl bg-[#051F20]/50 p-3">
                  <dt className="text-xs text-[#8EB69B]">Holdout test Brier score</dt>
                  <dd className="mt-1 font-mono text-[#DAF1DE]">
                    {currentModelForecast.test_brier_score?.toFixed(4) ?? "Unavailable"}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#051F20]/50 p-3">
                  <dt className="text-xs text-[#8EB69B]">Test calibration error</dt>
                  <dd className="mt-1 font-mono text-[#DAF1DE]">
                    {currentModelForecast.test_calibration_error?.toFixed(4) ?? "Unavailable"}
                  </dd>
                </div>
              </dl>
              <p className="text-xs leading-5 text-[#8EB69B]">
                Forecast dates use the imported exchange calendar when available; otherwise the date is a weekday estimate.
              </p>
            </Card>
          )}

          <section className="grid grid-cols-1 gap-5 rounded-[32px] bg-[#DAF1DE] p-5 text-[#051F20] shadow-2xl sm:p-7 lg:grid-cols-12">
            <div className="flex flex-col justify-between gap-5 lg:col-span-7">
              <div>
                <h2 className="text-xl font-semibold text-[#051F20]">Why the data suggests this outlook</h2>
                <p className="mt-3 text-sm leading-6 text-[#163832]">{currentForecast.rationale}</p>
                {currentForecast.uncertainty_note && (
                  <p className="mt-3 rounded-2xl border border-[#235347]/15 bg-[#C5E6CB]/70 p-4 text-sm leading-6 text-[#235347]">
                    Uncertainty: {currentForecast.uncertainty_note}
                  </p>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <article className="rounded-2xl border border-[#235347]/15 bg-[#C5E6CB]/70 p-4">
                  <span className="text-xs text-[#235347]">Forecast directional accuracy</span>
                  <p className="mt-2 text-3xl font-bold tabular-nums text-[#051F20]">
                    {brier?.directional_accuracy !== null && brier?.directional_accuracy !== undefined
                      ? `${(brier.directional_accuracy * 100).toFixed(1)}%`
                      : "—"}
                  </p>
                  <p className="mt-1 text-xs text-[#235347]">
                    {brier?.resolved_count ?? 0} resolved outcomes
                  </p>
                </article>
                <article className="rounded-2xl border border-[#235347]/15 bg-[#C5E6CB]/70 p-4">
                  <span className="text-xs text-[#235347]">Mean Brier score</span>
                  <p className="mt-2 text-3xl font-bold tabular-nums text-[#051F20]">
                    {brier?.mean_brier_score !== null && brier?.mean_brier_score !== undefined
                      ? brier.mean_brier_score.toFixed(3)
                      : "—"}
                  </p>
                  <p className="mt-1 text-xs text-[#235347]">Lower scores indicate better calibration</p>
                </article>
              </div>
            </div>

            <aside className="flex flex-col gap-3 rounded-[24px] border border-[#8EB69B]/20 bg-[#051F20] p-5 text-[#DAF1DE] lg:col-span-5">
              <div>
                <h2 className="text-xl font-semibold">Forecast history</h2>
                <p className="mt-1 text-sm text-[#8EB69B]">Resolve actual outcomes to evaluate calibration.</p>
              </div>
              <ul className="flex flex-col gap-2">
                {forecasts.slice(0, 5).map((forecast) => (
                  <li key={forecast.forecast_id} className="rounded-2xl bg-[#163832]/85 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-[#DAF1DE]">{forecast.company_id} · {forecast.horizon_days}-day forecast</p>
                        <p className="mt-1 font-mono text-xs text-[#8EB69B]">
                          {(forecast.prob_outperform * 100).toFixed(0)}% Positive · v{forecast.version}
                        </p>
                      </div>
                      {forecast.actual_class ? (
                        <StatusBadge status="positive" label={`Resolved: ${forecast.actual_class}`} />
                      ) : forecast.is_active ? (
                        <StatusBadge status="info" label="Active" />
                      ) : (
                        <StatusBadge status="neutral" label="Unresolved" />
                      )}
                    </div>
                    {!forecast.outcome_id && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {(["outperform", "neutral", "underperform"] as const).map((actualClass) => (
                          <button
                            key={actualClass}
                            type="button"
                            disabled={resolvingId === forecast.forecast_id}
                            onClick={() => handleResolve(forecast.forecast_id, actualClass)}
                            className="rounded-full border border-[#8EB69B]/25 px-3 py-1.5 text-xs capitalize text-[#DAF1DE] transition-colors hover:bg-[#235347] disabled:opacity-50"
                          >
                            {actualClass}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </aside>
          </section>
        </div>
      )}

      {forecasts.length === 0 && (
        <EmptyState
          title="No validated forecasts available"
          description={
            explanationMode === "simple"
              ? "SIFT needs a confirmed company symbol and enough real price history before it can estimate possible price direction. It will not make a guess from synthetic or limited data."
              : "A forecast requires an operator-verified exchange mapping and enough non-synthetic price history for chronological train/validation/test splits and walk-forward backtesting."
          }
        />
      )}

      {brier && forecasts.length === 0 && brier.resolved_count > 0 && (
        <Card className="mt-5">
          <p className="text-sm text-[#8EB69B]">There are {brier.resolved_count} resolved forecast outcomes in the evaluation history.</p>
        </Card>
      )}
    </div>
  );
}
