"use client";

import Link from "next/link";
import { ArrowRight, Building2, CheckCircle2, ChevronRight, Clock, Edit, User, Zap } from "lucide-react";
import { PLATFORM_META, PLATFORM_ORDER } from "@/libs/platforms/meta";
import { CAMPAIGNS_PATH, CAMPAIGN_TABS, PLATFORM_KIND } from "@/libs/sales/stages";
import { AgentSwitch } from "./CampaignAgent";

const STATUS = {
  draft: { label: "Draft", dot: "bg-slate-400" },
  active: { label: "Active", dot: "bg-emerald-500" },
  paused: { label: "Paused", dot: "bg-amber-400" },
  completed: { label: "Completed", dot: "bg-sky-500" },
};

export function campaignPlatforms(campaign) {
  const sources = Array.isArray(campaign?.sources) && campaign.sources.length ? campaign.sources : ["linkedin"];
  return PLATFORM_ORDER.filter((id) => sources.includes(id));
}

/** The funnel: each stage is a link to the tab where that work happens. */
export function Funnel({ stages, activeTab, onSelect }) {
  const top = stages[0]?.count || 0;
  return (
    <ol className="grid grid-cols-3 gap-2 md:grid-cols-6" aria-label="Campaign funnel">
      {stages.map((s, i) => {
        const active = s.tab === activeTab;
        const share = top ? Math.round((s.count / top) * 100) : 0;
        return (
          <li key={s.key} className="relative">
            <button
              type="button"
              onClick={() => onSelect(s.tab)}
              className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${active ? "border-primary bg-primary/5" : "border-base-300 bg-base-100 hover:border-primary/40"}`}
            >
              <p className="truncate text-[11px] font-medium text-base-content/55">{s.label}</p>
              <p className="text-xl font-semibold tabular-nums leading-tight">{s.count}</p>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-base-200">
                <div className="h-full rounded-full bg-primary/70" style={{ width: `${i === 0 ? (top ? 100 : 0) : share}%` }} />
              </div>
            </button>
            {i < stages.length - 1 && <ChevronRight className="absolute -right-2 top-1/2 z-[1] hidden h-4 w-4 -translate-y-1/2 text-base-content/25 md:block" />}
          </li>
        );
      })}
    </ol>
  );
}

const NEXT_TONE = {
  action: { box: "border-primary/30 bg-primary/5", icon: Zap, iconTone: "text-primary" },
  waiting: { box: "border-base-300 bg-base-200/40", icon: Clock, iconTone: "text-base-content/50" },
  done: { box: "border-success/30 bg-success/5", icon: CheckCircle2, iconTone: "text-success" },
};

/** "What next": the single most useful thing to do in this campaign. */
export function NextStep({ next, activeTab, onSelect, tabs = CAMPAIGN_TABS }) {
  if (!next) return null;
  const tone = NEXT_TONE[next.tone] || NEXT_TONE.action;
  const Icon = tone.icon;
  const tab = tabs.find((t) => t.key === next.tab);
  return (
    <div className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-2.5 ${tone.box}`}>
      <Icon className={`h-4 w-4 shrink-0 ${tone.iconTone}`} />
      <p className="min-w-[14rem] flex-1 text-sm">
        <span className="text-xs font-semibold uppercase tracking-wide text-base-content/50">Next · </span>
        <span className="font-semibold">{next.title}</span>
        {next.detail && <span className="text-base-content/65"> — {next.detail}</span>}
      </p>
      {tab && next.tab !== activeTab && (
        <button type="button" className="btn btn-sm btn-primary gap-1 !normal-case" onClick={() => onSelect(next.tab)}>
          {tab.label} <ArrowRight className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

/** Numbered tabs: Overview, the steps 1–7 in order, then Activity. Badges count work waiting in a tab. */
export function WorkspaceTabs({ activeTab, badges = {}, onSelect, tabs = CAMPAIGN_TABS, label = "Campaign steps" }) {
  return (
    <nav className="-mx-1 overflow-x-auto border-b border-base-300" aria-label={label}>
      <div role="tablist" className="flex min-w-max px-1">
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
              className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2 pb-2.5 pt-1 text-sm font-medium transition-colors ${active ? "border-primary text-primary" : "border-transparent text-base-content/60 hover:text-base-content"}`}
            >
              {t.step && (
                <span className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${active ? "bg-primary text-primary-content" : "bg-base-300 text-base-content/70"}`}>{t.step}</span>
              )}
              {t.label}
              {badge > 0 && (
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${t.key === "overview" ? "bg-warning text-warning-content" : "bg-primary/15 text-primary"}`}>{badge}</span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function PlatformTabs({ platforms, value, onChange, counts = {} }) {
  if (platforms.length < 2) return null;
  return (
    <div role="tablist" className="tabs tabs-boxed w-fit bg-base-200">
      {platforms.map((id) => {
        const meta = PLATFORM_META[id];
        const KindIcon = PLATFORM_KIND[id] === "company" ? Building2 : User;
        return (
          <button key={id} type="button" role="tab" aria-selected={value === id} className={`tab gap-2 ${value === id ? "tab-active" : ""}`} onClick={() => onChange(id)}>
            <span className={`inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold text-white ${meta.accent}`}>{meta.initials}</span>
            {meta.label}
            <span className="hidden items-center gap-1 text-xs opacity-60 sm:inline-flex">
              <KindIcon className="h-3 w-3" />
              {counts[id] ?? 0}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Top of the campaign workspace: name and status, the agent, the funnel and the next step. */
export default function CampaignHeader({ summary, activeTab, onSelect, onEdit, onAgentChanged, onLaunchAgent, onReview }) {
  const { campaign } = summary;
  const status = STATUS[campaign.status] || STATUS.draft;
  return (
    <div className="space-y-4">
      <nav className="flex items-center gap-1 text-xs text-base-content/55" aria-label="Breadcrumb">
        <Link href={CAMPAIGNS_PATH} className="hover:text-primary">Campaigns</Link>
        <ChevronRight className="h-3 w-3" />
        <span className="truncate text-base-content/80">{campaign.name}</span>
      </nav>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold leading-tight">{campaign.name}</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-base-200 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-base-content/60">
              <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} /> {status.label}
            </span>
            <button type="button" className="btn btn-ghost btn-xs gap-1" onClick={onEdit}><Edit className="h-3 w-3" /> Edit</button>
          </div>
          {campaign.description && <p className="mt-1 line-clamp-2 text-sm text-base-content/65">{campaign.description}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {campaignPlatforms(campaign).map((p) => {
              const meta = PLATFORM_META[p];
              return (
                <span key={p} className="inline-flex items-center gap-1.5 rounded-full border border-base-300 py-0.5 pl-0.5 pr-2 text-xs">
                  <span className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-bold text-white ${meta.accent}`}>{meta.initials}</span>
                  {meta.shortLabel || meta.label}
                  <span className="tabular-nums text-base-content/50">{summary.byPlatform?.[p] || 0}</span>
                </span>
              );
            })}
          </div>
        </div>
        <AgentSwitch agent={summary.agent} onChanged={onAgentChanged} onLaunch={onLaunchAgent} onReview={onReview} />
      </header>

      <Funnel stages={summary.funnel} activeTab={activeTab} onSelect={onSelect} />
      <NextStep next={summary.next} activeTab={activeTab} onSelect={onSelect} />
    </div>
  );
}
