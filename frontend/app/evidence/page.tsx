"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api, EvidenceClaim } from "@/lib/api";
import { Card, EmptyState, ErrorBanner, PageHeader, StatusBadge } from "@/components/ui";

export default function EvidenceVaultPage() {
  const [claims, setClaims] = useState<EvidenceClaim[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await api.evidence(undefined, statusFilter || undefined);
      setClaims(res.evidence);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load evidence vault.");
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const statusToTone = (s: EvidenceClaim["verification_status"]) => {
    if (s === "verified") return "positive" as const;
    if (s === "partially_supported") return "warning" as const;
    if (s === "contradicted") return "negative" as const;
    return "neutral" as const;
  };

  return (
    <div>
      <PageHeader
        title="Evidence Vault"
        subtitle="Independent citation verification. Unsupported claims are never presented as verified."
        actions={
          <select
            aria-label="Filter by verification status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-[#272D32] bg-[#191E22] px-3 py-1.5 text-xs text-[#F4F5F6]"
          >
            <option value="">All Statuses</option>
            <option value="verified">Verified</option>
            <option value="partially_supported">Partially Supported</option>
            <option value="unverified">Unverified</option>
            <option value="contradicted">Contradicted</option>
          </select>
        }
      />

      {error && <ErrorBanner message={error} />}

      {claims.length === 0 ? (
        <EmptyState
          title="No claims recorded"
          description="Run a research workflow in the Research Desk to generate and verify factual claims against indexed passages."
        />
      ) : (
        <div className="space-y-4">
          {claims.map((c) => (
            <Card key={c.claim_id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#F4F5F6]">{c.company_id}</span>
                  <span className="text-xs text-[#929AA3]">· {c.agent_name} agent</span>
                  <span className="font-mono text-[11px] text-[#929AA3]">({c.claim_id})</span>
                </div>
                <StatusBadge
                  status={statusToTone(c.verification_status)}
                  label={c.verification_status.replace("_", " ").toUpperCase()}
                />
              </div>

              <p className="mt-2 text-sm text-[#F4F5F6]">{c.claim_text}</p>
              <p className="mt-1 text-xs text-[#929AA3]">{c.verification_explanation}</p>

              <div className="mt-3 rounded border border-[#272D32] bg-[#0B0D0F] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#929AA3]">
                  <span>
                    Source: <strong className="text-[#F4F5F6]">{c.document_name}</strong>
                    {c.document_id ? ` (${c.document_id})` : ""}
                  </span>
                  <span>
                    {c.page_number ? `Page ${c.page_number}` : "Location: Indexed Passage"}
                    {c.passage_id ? ` · ${c.passage_id}` : ""}
                  </span>
                </div>
                {c.resolved && c.exact_passage ? (
                  <blockquote className="mt-2 border-l-2 border-[#38B67A]/60 pl-3 text-xs italic text-[#929AA3]">
                    &ldquo;{c.exact_passage}&rdquo;
                  </blockquote>
                ) : (
                  <div className="mt-2 text-xs text-[#E36B6B]">
                    Citation passage UNAVAILABLE — could not be resolved to an indexed dataset document.
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
