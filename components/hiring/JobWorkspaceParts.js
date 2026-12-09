"use client";

// The job workspace's own funnel, tabs and panels, in the dashboard design (white cards, hairline borders,
// one indigo accent): the same look as Home, Jobs, Candidates, Interviews and Decisions.
// The Sales campaign workspace keeps its own pieces (components/sales/workspace/).

import { ChevronRight } from "lucide-react";

const CARD = "rounded-2xl border border-base-300 bg-base-100 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200";

/** A white panel with a header row: an icon tile, a bold title and an optional action on the right. */
export function JobPanel({ title, icon: Icon, action, children, id }) {
  return (
    <section id={id} className={`scroll-mt-4 ${CARD}`}>
      <header className="flex items-center gap-2.5 border-b border-base-300 px-5 py-3.5">
        {Icon && (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/[0.08] text-primary">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
        <h2 className="flex-1 text-[15px] font-bold tracking-tight">{title}</h2>
        {action}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

/** The hiring funnel as number tiles; each opens its step. The bar shows the share of everyone who applied. */
export function JobFunnel({ stages, activeTab, onSelect }) {
  const top = stages[0]?.count || 0;
  return (
    <ol className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6" aria-label="Hiring funnel">
      {stages.map((s, i) => {
        const active = s.tab === activeTab;
        const share = i === 0 ? (top ? 100 : 0) : top ? Math.round((s.count / top) * 100) : 0;
        return (
          <li key={s.key} className="relative">
            <button
              type="button"
              onClick={() => onSelect(s.tab)}
              aria-current={active ? "step" : undefined}
              className={`w-full rounded-2xl border bg-base-100 p-4 text-left shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[0_6px_16px_-6px_rgba(16,24,40,0.10)] motion-reduce:transform-none [[data-theme=reachly-dark]_&]:bg-base-200 ${
                active ? "border-primary ring-1 ring-primary/30" : "border-base-300 hover:border-primary/30"
              }`}
            >
              <p className="truncate text-[15px] font-bold tracking-tight text-base-content">{s.label}</p>
              <p className="mt-2 text-2xl font-semibold leading-none tabular-nums text-base-content/80">{s.count}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-base-200 [[data-theme=reachly-dark]_&]:bg-base-300">
                <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
              </div>
            </button>
            {i < stages.length - 1 && (
              <ChevronRight className="absolute -right-3 top-1/2 z-[1] hidden h-4 w-4 -translate-y-1/2 text-base-content/30 xl:block" aria-hidden="true" />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Overview, the numbered steps, Board and Activity, as pill tabs. Badges count work waiting in a tab. */
export function JobTabs({ activeTab, badges = {}, onSelect, tabs, label = "Job steps" }) {
  return (
    <nav className="-mx-1 overflow-x-auto px-1 pb-1" aria-label={label}>
      <div role="tablist" className="flex min-w-max gap-2">
        {tabs.map((t) => {
          const active = t.key === activeTab;
          const badge = badges[t.key] || 0;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(t.key)}
              className={`inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                active
                  ? "border-primary bg-primary text-primary-content"
                  : "border-base-300 bg-base-100 text-base-content/80 hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200"
              }`}
            >
              {t.step && (
                <span
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                    active ? "bg-white/20" : "bg-base-200 text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300/50"
                  }`}
                >
                  {t.step}
                </span>
              )}
              {t.label}
              {badge > 0 && (
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs tabular-nums ${
                    active ? "bg-white/20" : t.key === "overview" ? "bg-warning/15 text-warning" : "bg-primary/10 text-primary"
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
