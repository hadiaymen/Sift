"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Briefcase,
  FileCheck2,
  FlaskConical,
  LayoutDashboard,
  Menu,
  MessageSquareMore,
  Search,
  ShieldAlert,
  TrendingUp,
  X,
} from "lucide-react";
import { api, HealthData } from "@/lib/api";
import { StatusBadge } from "@/components/ui";

const NAV_ITEMS = [
  { href: "/", label: "Overview Dashboard", icon: LayoutDashboard },
  { href: "/research", label: "Research Desk", icon: Search },
  { href: "/debate", label: "Agent Debate Room", icon: MessageSquareMore },
  { href: "/evidence", label: "Evidence Vault", icon: FileCheck2 },
  { href: "/threats", label: "Threat Monitor", icon: ShieldAlert },
  { href: "/forecasts", label: "Forecast Centre", icon: TrendingUp },
  { href: "/portfolio", label: "Paper Portfolio", icon: Briefcase },
  { href: "/shock-lab", label: "Market Shock Lab", icon: FlaskConical },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [health, setHealth] = useState<HealthData | null>(null);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
  }, [pathname]);

  const navContent = (
    <nav aria-label="Primary Navigation" className="flex flex-1 flex-col gap-1 px-3 py-4">
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              active
                ? "bg-[#191E22] text-[#F4F5F6] border border-[#272D32]"
                : "text-[#929AA3] hover:bg-[#191E22]/60 hover:text-[#F4F5F6]"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-[#0B0D0F] text-[#F4F5F6]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-[#38B67A] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#0B0D0F]"
      >
        Skip to main content
      </a>
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#272D32] bg-[#121518] lg:flex">
        <div className="border-b border-[#272D32] px-5 py-4">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#38B67A]" aria-hidden="true" />
            <span className="text-base font-bold tracking-wider text-[#F4F5F6]">SIFT</span>
          </div>
          <p className="mt-1 text-xs text-[#929AA3]">Find the signal. Question the noise.</p>
        </div>

        {navContent}

        <div className="border-t border-[#272D32] p-4 text-xs text-[#929AA3]">
          <div className="mb-2 font-medium text-[#F4F5F6]">System Status</div>
          {health ? (
            <div className="flex flex-col gap-2">
              <StatusBadge
                status={health.llm.configured ? "positive" : "warning"}
                label={
                  health.llm.configured
                    ? `AI: ${health.llm.provider} (${health.llm.model})`
                    : "AI: Unconfigured (Deterministic)"
                }
              />
              <StatusBadge
                status={health.dataset_loaded ? "info" : "neutral"}
                label={
                  health.dataset_loaded
                    ? health.fixture_count > 0
                      ? "Dataset: Synthetic Fixtures"
                      : "Dataset: Loaded"
                    : "Dataset: Empty"
                }
              />
            </div>
          ) : (
            <StatusBadge status="negative" label="Backend Offline" />
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 flex-col border-r border-[#272D32] bg-[#121518]">
            <div className="flex items-center justify-between border-b border-[#272D32] px-4 py-4">
              <span className="text-base font-bold tracking-wider">SIFT</span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
                className="rounded p-1 text-[#929AA3] hover:text-[#F4F5F6]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-[#272D32] bg-[#121518] px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#38B67A]" aria-hidden="true" />
            <span className="font-bold tracking-wider">SIFT</span>
          </div>
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setMobileOpen(true)}
            className="rounded border border-[#272D32] p-1.5 text-[#F4F5F6]"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
