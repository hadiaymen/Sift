"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, AgentRunFinding, ResearchSession } from "@/lib/api";
import { Card, EmptyState, ErrorBanner, PageHeader, StatusBadge } from "@/components/ui";

function DebateRoomContent() {
  const searchParams = useSearchParams();
  const initialId = searchParams.get("research_id") || "";

  const [sessions, setSessions] = useState<ResearchSession[]>([]);
  const [selectedId, setSelectedId] = useState<string>(initialId);
  const [session, setSession] = useState<ResearchSession | null>(null);
  const [agents, setAgents] = useState<AgentRunFinding[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.researchSessions()
      .then((res) => {
        setSessions(res.sessions);
        if (!selectedId && res.sessions.length > 0) {
          setSelectedId(res.sessions[0].research_id);
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load research sessions."));
  }, [selectedId]);

  const loadDebate = useCallback(async (rid: string) => {
    if (!rid) return;
    try {
      setError(null);
      const [det, ag] = await Promise.all([api.researchDetail(rid), api.researchAgents(rid)]);
      setSession(det.session);
      setAgents(ag.agents);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load agent debate.");
    }
  }, []);

  useEffect(() => {
    if (selectedId) loadDebate(selectedId);
  }, [selectedId, loadDebate]);

  return (
    <div>
      <PageHeader
        title="Agent Debate Room"
        subtitle="Independent findings from Quant, Fundamental, Sentiment, Integrity, and Judge agents — preserving disagreement."
        actions={
          sessions.length > 0 && (
            <select
              aria-label="Select research session"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="rounded-md border border-[#272D32] bg-[#191E22] px-3 py-1.5 text-xs text-[#F4F5F6]"
            >
              {sessions.map((s) => (
                <option key={s.research_id} value={s.research_id}>
                  {s.company_id} · {s.research_id}
                </option>
              ))}
            </select>
          )
        }
      />

      {error && <ErrorBanner message={error} />}

      {!session ? (
        <EmptyState
          title="No research debate available"
          description="Run a research workflow in the Research Desk to inspect the Bull/Bear debate and Judge Agent synthesis."
        />
      ) : (
        <div className="space-y-6">
          {/* Bull vs Bear */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card className="border-[#38B67A]/40">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#38B67A]">Bull Case</h2>
                <StatusBadge status="positive" label="Constructive Evidence" />
              </div>
              <p className="text-sm leading-relaxed text-[#F4F5F6]">{session.bull_thesis}</p>
            </Card>

            <Card className="border-[#E36B6B]/40">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#E36B6B]">Bear Case</h2>
                <StatusBadge status="negative" label="Risk & Downside" />
              </div>
              <p className="text-sm leading-relaxed text-[#F4F5F6]">{session.bear_thesis}</p>
            </Card>
          </div>

          {/* Judge Decision */}
          <Card className="bg-[#191E22]">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#F4F5F6]">Judge Agent Final Thesis</h2>
              <StatusBadge
                status={session.ai_executed ? "positive" : "warning"}
                label={session.ai_executed ? "LLM Synthesized" : "Deterministic Calibration"}
              />
            </div>
            <p className="text-sm text-[#F4F5F6]">{session.summary}</p>
            <p className="mt-2 text-xs text-[#929AA3]">{session.judge_decision}</p>
          </Card>

          {/* Individual Agent Findings */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {agents.map((ag) => (
              <Card key={ag.run_id}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#272D32] pb-2.5">
                  <div>
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-[#F4F5F6]">
                      {ag.agent_name} Agent
                    </h3>
                    <div className="text-xs text-[#929AA3]">{ag.agent_role}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      status={
                        ag.stance === "bullish" || ag.stance === "outperform" || ag.stance === "clear"
                          ? "positive"
                          : ag.stance === "bearish" || ag.stance === "underperform" || ag.stance === "alert"
                            ? "negative"
                            : "warning"
                      }
                      label={ag.stance.toUpperCase()}
                    />
                    <span className="text-xs text-[#929AA3]">
                      Conf: {(ag.confidence * 100).toFixed(0)}%
                    </span>
                  </div>
                </div>

                <p className="mt-3 text-xs text-[#F4F5F6]">{ag.summary}</p>

                {ag.arguments.length > 0 && (
                  <div className="mt-3">
                    <div className="text-[11px] font-semibold uppercase text-[#929AA3]">Key Arguments</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-[#F4F5F6]">
                      {ag.arguments.map((arg, idx) => (
                        <li key={idx}>{arg}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {ag.risks.length > 0 && (
                  <div className="mt-3">
                    <div className="text-[11px] font-semibold uppercase text-[#929AA3]">Risks & Uncertainties</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-[#E5B65C]">
                      {ag.risks.map((r, idx) => (
                        <li key={idx}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {ag.rebuttals.length > 0 && (
                  <div className="mt-3">
                    <div className="text-[11px] font-semibold uppercase text-[#929AA3]">Rebuttals</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-[#929AA3]">
                      {ag.rebuttals.map((reb, idx) => (
                        <li key={idx}>{reb}</li>
                      ))}
                    </ul>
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

export default function AgentDebateRoomPage() {
  return (
    <Suspense fallback={<div className="text-sm text-[#929AA3]">Loading debate room...</div>}>
      <DebateRoomContent />
    </Suspense>
  );
}
