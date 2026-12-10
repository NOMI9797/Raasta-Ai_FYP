"use client";

import { IconChip, TABLE_PANEL } from "@/components/ui/dashboard";

// Pieces shared by the Hiring and Sales analytics: a panel with a header strip, and one bar of a breakdown.

/** A white panel with a tinted header (title, optional hint and action), like the other dashboard panels. */
export function Panel({ id, title, hint, icon, action, className = "", bodyClassName = "p-5", children }) {
  return (
    <section id={id} className={`scroll-mt-4 ${TABLE_PANEL} ${className}`} aria-label={title}>
      <header className="flex items-center gap-3 border-b border-base-300 bg-base-200/60 px-5 py-3 [[data-theme=reachly-dark]_&]:bg-base-300/30">
        {icon && <IconChip icon={icon} size="sm" />}
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold tracking-tight">{title}</h2>
          {hint && <p className="truncate text-xs text-base-content/60">{hint}</p>}
        </div>
        {action}
      </header>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

// Bar colours by meaning: the brand colour for counts, the status colours only for outcomes
export const BAR_TONE = {
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
  muted: "bg-base-content/30",
};

/**
 * One row of a breakdown: label (and a small note) on the left, the number and its share on the right,
 * and a thin bar under them. `share` is 0-100 of the bar's length.
 */
export function BarRow({ label, note, value, extra, share, tone = "primary", icon: Icon }) {
  const width = Math.max(0, Math.min(100, share || 0));
  return (
    <li className="group">
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="flex min-w-0 items-center gap-2">
          {Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-base-content/40" aria-hidden="true" />}
          <span className="truncate font-medium text-base-content/85">{label}</span>
          {note && <span className="truncate text-xs text-base-content/50">{note}</span>}
        </span>
        <span className="shrink-0 tabular-nums">
          <span className="font-semibold text-base-content">{value}</span>
          {extra && <span className="ml-2 text-xs text-base-content/50">{extra}</span>}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-base-200 [[data-theme=reachly-dark]_&]:bg-base-300/60">
        <div className={`h-full rounded-full transition-all duration-500 ${BAR_TONE[tone] || BAR_TONE.primary}`} style={{ width: `${width}%` }} />
      </div>
    </li>
  );
}

/** "2026-11-27" → "27 Nov" (read as a calendar day, so no time-zone shift). */
export function shortDay(iso) {
  const [y, m, d] = String(iso || "").split("-").map(Number);
  if (!y || !m || !d) return iso || "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d} ${months[m - 1]}`;
}
