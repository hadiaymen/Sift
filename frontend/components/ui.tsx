import React from "react";
import { AlertTriangle, CheckCircle2, HelpCircle, Info, ShieldAlert, XCircle } from "lucide-react";

export function Card({
  children,
  className = "",
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-lg border border-[#272D32] bg-[#121518] p-4 ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 border-b border-[#272D32] pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#F4F5F6]">{title}</h1>
        <p className="mt-1 text-sm text-[#929AA3]">{subtitle}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "neutral" | "positive" | "negative" | "warning";
}) {
  const toneColor =
    tone === "positive"
      ? "text-[#38B67A]"
      : tone === "negative"
        ? "text-[#E36B6B]"
        : tone === "warning"
          ? "text-[#E5B65C]"
          : "text-[#F4F5F6]";

  return (
    <Card>
      <div className="text-xs font-medium uppercase tracking-wider text-[#929AA3]">{label}</div>
      <div className={`mt-2 text-2xl font-semibold tabular-nums ${toneColor}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-[#929AA3]">{hint}</div>}
    </Card>
  );
}

/**
 * Accessible status badge that always pairs an icon with explicit text (never color alone).
 */
export function StatusBadge({
  status,
  label,
}: {
  status: "positive" | "negative" | "warning" | "info" | "neutral";
  label: string;
}) {
  const styles = {
    positive: "border-[#38B67A]/40 bg-[#38B67A]/10 text-[#38B67A]",
    negative: "border-[#E36B6B]/40 bg-[#E36B6B]/10 text-[#E36B6B]",
    warning: "border-[#E5B65C]/40 bg-[#E5B65C]/10 text-[#E5B65C]",
    info: "border-blue-400/40 bg-blue-400/10 text-blue-400",
    neutral: "border-[#272D32] bg-[#191E22] text-[#929AA3]",
  }[status];

  const Icon = {
    positive: CheckCircle2,
    negative: XCircle,
    warning: AlertTriangle,
    info: Info,
    neutral: HelpCircle,
  }[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium ${styles}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center py-10 text-center">
      <ShieldAlert className="mb-3 h-8 w-8 text-[#929AA3]" aria-hidden="true" />
      <h2 className="text-sm font-medium text-[#F4F5F6]">{title}</h2>
      <p className="mt-1 max-w-md text-xs text-[#929AA3]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="mb-4 flex items-center gap-2 rounded-lg border border-[#E36B6B]/50 bg-[#E36B6B]/10 px-4 py-3 text-sm text-[#E36B6B]"
    >
      <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
