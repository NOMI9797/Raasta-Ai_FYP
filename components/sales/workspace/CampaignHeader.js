"use client";

import { AlertTriangle, ArrowRight, Building2, CheckCircle2, Clock, Edit, User, Zap } from "lucide-react";
import { PLATFORM_META, PLATFORM_ORDER } from "@/libs/platforms/meta";
import { CAMPAIGN_TABS, PLATFORM_KIND } from "@/libs/sales/stages";
import { AgentSwitch } from "./CampaignAgent";
import { usePageCrumb } from "@/components/layout/PageCrumbs";

import { CONTROL, CONTROL_OFF, CONTROL_ON, TABLE_PANEL } from "@/components/ui/dashboard";

const STATUS = {
  draft: { label: "Draft", dot: "bg-base-content/40", badge: "bg-base-200 text-base-content/70" },
  active: { label: "Active", dot: "bg-success", badge: "bg-success/10 text-success" },
  paused: { label: "Paused", dot: "bg-warning", badge: "bg-warning/10 text-warning" },
  completed: { label: "Completed", dot: "bg-info", badge: "bg-info/10 text-info" },
};

export function campaignPlatforms(campaign) {
  const sources = Array.isArray(campaign?.sources) && campaign.sources.length ? campaign.sources : ["linkedin"];
  return PLATFORM_ORDER.filter((id) => sources.includes(id));
}

const NEXT_TONE = {
  action: { icon: Zap, iconTone: "bg-primary/[0.08] text-primary" },
  waiting: { icon: Clock, iconTone: "bg-base-200 text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-300/40" },
  done: { icon: CheckCircle2, iconTone: "bg-success/10 text-success" },
  alert: { icon: AlertTriangle, iconTone: "bg-warning/20 text-warning", strip: "border-l-[3px] border-l-warning bg-warning/[0.08] [[data-theme=reachly-dark]_&]:bg-warning/10" },
};

/** "What next": the single most useful thing to do in this campaign (its detail shows on hover). */
export function NextStep({ next, activeTab, onSelect, tabs = CAMPAIGN_TABS }) {
  if (!next) return null;
  const tone = NEXT_TONE[next.tone] || NEXT_TONE.action;
  const Icon = tone.icon;
  const tab = tabs.find((t) => t.key === next.tab);
  return (
    <div className={`flex items-center gap-3 border-t border-base-300 px-4 py-2.5 ${tone.strip || "bg-base-200/30 [[data-theme=reachly-dark]_&]:bg-base-300/10"}`} title={next.detail || undefined} role={next.tone === "alert" ? "alert" : undefined}>
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${tone.iconTone}`}>
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <p className="min-w-0 flex-1 truncate text-sm">
        <span className={`font-semibold ${next.tone === "alert" ? "text-warning" : "text-base-content/55"}`}>{next.tone === "alert" ? "Needs you: " : "Next: "}</span>
        <span className="font-semibold">{next.title}</span>
      </p>
      {tab && next.tab !== activeTab && (
        <button type="button" className={`${CONTROL} ${CONTROL_ON} h-8 px-3 text-xs`} onClick={() => onSelect(next.tab)}>
          {tab.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** The funnel as one strip of numbers (each opens its step), with the next step underneath. */
export function Funnel({ stages, activeTab, onSelect, next }) {
  const top = stages[0]?.count || 0;
  return (
    <section className={TABLE_PANEL} aria-label="Campaign funnel">
      <ol className="grid grid-cols-2 divide-base-300 sm:grid-cols-3 xl:grid-cols-6 xl:divide-x">
        {stages.map((s, i) => {
          const active = s.tab === activeTab;
          const share = i === 0 ? (top ? 100 : 0) : top ? Math.round((s.count / top) * 100) : 0;
          return (
            <li key={s.key}>
              <button
                type="button"
                onClick={() => onSelect(s.tab)}
                aria-current={active ? "step" : undefined}
                className={`relative w-full px-5 py-4 text-left transition-colors ${active ? "bg-primary/[0.05]" : "hover:bg-base-200/50 [[data-theme=reachly-dark]_&]:hover:bg-base-300/20"}`}
              >
                {active && <span className="absolute inset-x-0 top-0 h-0.5 bg-primary" aria-hidden="true" />}
                <p className={`truncate text-xs font-semibold ${active ? "text-primary" : "text-base-content/60"}`}>{s.label}</p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-semibold leading-none tabular-nums text-base-content/85">{s.count}</span>
                  {i > 0 && top > 0 && <span className="text-[11px] tabular-nums text-base-content/45">{share}%</span>}
                </div>
                <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-base-200 [[data-theme=reachly-dark]_&]:bg-base-300">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                </div>
              </button>
            </li>
          );
        })}
      </ol>
      <NextStep next={next} activeTab={activeTab} onSelect={onSelect} />
    </section>
  );
}

/** Overview, the steps 1–7 in order, then Activity, as an underlined tab bar. Badges count work waiting in a tab. */
export function WorkspaceTabs({ activeTab, badges = {}, onSelect, tabs = CAMPAIGN_TABS, label = "Campaign steps", aside = null }) {
  return (
    <div className="flex items-end gap-4 border-b border-base-300">
      <nav className="-mb-px min-w-0 flex-1 overflow-x-auto" aria-label={label}>
        <div role="tablist" className="flex min-w-max">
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
                className={`inline-flex h-11 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${
                  active ? "border-primary text-primary" : "border-transparent text-base-content/60 hover:border-base-300 hover:text-base-content"
                }`}
              >
                {t.step && (
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                      active ? "bg-primary text-primary-content" : "bg-base-200 text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-300/60"
                    }`}
                  >
                    {t.step}
                  </span>
                )}
                {t.label}
                {badge > 0 && (
                  <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums ${t.key === "overview" ? "bg-warning/15 text-warning" : "bg-primary/10 text-primary"}`}>
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
      {aside && <div className="mb-1.5 shrink-0">{aside}</div>}
    </div>
  );
}

/** Platform switch inside a step (LinkedIn people, Rozee.pk and Indeed companies), with each one's lead count. */
export function PlatformTabs({ platforms, value, onChange, counts = {} }) {
  if (platforms.length < 2) return null;
  return (
    <div role="tablist" aria-label="Platform" className="inline-flex gap-1 rounded-lg border border-base-300 bg-base-200/60 p-0.5 [[data-theme=reachly-dark]_&]:bg-base-300/30">
      {platforms.map((id) => {
        const meta = PLATFORM_META[id];
        const KindIcon = PLATFORM_KIND[id] === "company" ? Building2 : User;
        const active = value === id;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(id)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors ${
              active ? "bg-base-100 text-base-content shadow-sm [[data-theme=reachly-dark]_&]:bg-base-200" : "text-base-content/60 hover:text-base-content"
            }`}
          >
            <span className={`inline-flex h-5 w-5 items-center justify-center rounded text-[9px] font-bold text-white ${meta.accent}`}>{meta.initials}</span>
            {meta.shortLabel || meta.label}
            <span className="inline-flex items-center gap-0.5 tabular-nums text-base-content/50">
              <KindIcon className="h-3 w-3" aria-hidden="true" />
              {counts[id] ?? 0}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Top of the campaign workspace: status, where it reaches people, the agent, the funnel and the next step.
 *  The campaign's name is the page title in the top bar (as a job's is). */
export default function CampaignHeader({ summary, activeTab, onSelect, onEdit, onAgentChanged, onLaunchAgent, onReview }) {
  const { campaign } = summary;
  const status = STATUS[campaign.status] || STATUS.draft;
  usePageCrumb(campaign.name); // the top bar reads "Sales › Campaigns › <name>"
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${status.badge}`} title={campaign.description || undefined}>
            <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} aria-hidden="true" /> {status.label}
          </span>
          <span className="flex flex-wrap gap-1.5">
            {campaignPlatforms(campaign).map((p) => {
              const meta = PLATFORM_META[p];
              return (
                <span
                  key={p}
                  className="inline-flex items-center gap-1.5 rounded-full border border-base-300 bg-base-100 py-0.5 pl-0.5 pr-2.5 text-xs font-medium [[data-theme=reachly-dark]_&]:bg-base-200"
                >
                  <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold text-white ${meta.accent}`}>{meta.initials}</span>
                  {meta.shortLabel || meta.label}
                  <span className="tabular-nums text-base-content/60">{summary.byPlatform?.[p] || 0}</span>
                </span>
              );
            })}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={`${CONTROL} ${CONTROL_OFF}`} onClick={onEdit}>
            <Edit className="h-4 w-4" aria-hidden="true" /> Edit
          </button>
          <AgentSwitch agent={summary.agent} onChanged={onAgentChanged} onLaunch={onLaunchAgent} onReview={onReview} />
        </div>
      </header>

      <Funnel stages={summary.funnel} activeTab={activeTab} onSelect={onSelect} next={summary.next} />
    </div>
  );
}
