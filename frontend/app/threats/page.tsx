"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { api, ThreatAlert } from "@/lib/api";
import { Card, EmptyState, ErrorBanner, PageHeader, StatusBadge } from "@/components/ui";

export default function ThreatMonitorPage() {
  const [threats, setThreats] = useState<ThreatAlert[]>([]);
  const [severity, setSeverity] = useState("");
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await api.threats(undefined, severity || undefined);
      setThreats(res.threats);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load threat alerts.");
    }
  }, [severity]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <PageHeader
        title="Threat Monitor"
        subtitle="Prompt-injection isolation, unverified rumours, coordinated manipulation, and contradictory reports."
        actions={
          <select
            aria-label="Filter by threat severity"
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="rounded-md border border-[#272D32] bg-[#191E22] px-3 py-1.5 text-xs text-[#F4F5F6]"
          >
            <option value="">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        }
      />

      {error && <ErrorBanner message={error} />}

      {threats.length === 0 ? (
        <EmptyState
          title="No threat alerts detected"
          description="Incoming documents and market feed items are continuously scanned for prompt injection and manipulation."
        />
      ) : (
        <div className="space-y-4">
          {threats.map((t) => {
            const isOpen = inspectedId === t.threat_id;
            return (
              <Card key={t.threat_id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-[#929AA3]">{t.company_id || "MARKET"}</span>
                    <StatusBadge
                      status={t.severity === "critical" || t.severity === "high" ? "negative" : "warning"}
                      label={`${t.severity.toUpperCase()} · ${t.threat_type.replace("_", " ")}`}
                    />
                    {t.isolated === 1 && (
                      <span className="inline-flex items-center gap-1 text-xs text-[#38B67A]">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Isolated
                      </span>
                    )}
                  </div>
                  {t.raw_excerpt && (
                    <button
                      type="button"
                      onClick={() => setInspectedId(isOpen ? null : t.threat_id)}
                      className="rounded border border-[#272D32] bg-[#191E22] px-2.5 py-1 text-xs text-[#F4F5F6] hover:bg-[#272D32]"
                    >
                      {isOpen ? "Hide Safe Inspection" : "Inspect Source Safely"}
                    </button>
                  )}
                </div>

                <h2 className="mt-2 text-sm font-semibold text-[#F4F5F6]">{t.title}</h2>
                <p className="mt-1 text-xs text-[#929AA3]">{t.explanation}</p>

                {isOpen && t.raw_excerpt && (
                  <div className="mt-3 rounded border border-[#E5B65C]/40 bg-[#0B0D0F] p-3">
                    <div className="mb-1 text-[11px] font-semibold uppercase text-[#E5B65C]">
                      Sandboxed Plain-Text Excerpt (Non-Executable)
                    </div>
                    <pre className="whitespace-pre-wrap break-words font-mono text-xs text-[#929AA3]">
                      {t.raw_excerpt}
                    </pre>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
