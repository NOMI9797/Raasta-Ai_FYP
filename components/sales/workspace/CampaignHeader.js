"use client";

import { ArrowRight, Building2, CheckCircle2, Clock, Edit, User, Zap } from "lucide-react";
import { PLATFORM_META, PLATFORM_ORDER } from "@/libs/platforms/meta";
import { CAMPAIGN_TABS, PLATFORM_KIND } from "@/libs/sales/stages";
import { AgentSwitch } from "./CampaignAgent";
import { usePageCrumb } from "@/components/layout/PageCrumbs";

import { CONTROL, CONTROL_OFF, CONTROL_ON } from "@/components/ui/dashboard";
import { WorkspaceFunnel, WorkspaceTabs as StepTabs } from "@/components/ui/workspace";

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

/** The funnel: each stage is a tile that opens the tab where that work happens (same tiles as a job's). */
export function Funnel({ stages, activeTab, onSelect }) {
  return <WorkspaceFunnel stages={stages} activeTab={activeTab} onSelect={onSelect} label="Campaign funnel" />;
}

const NEXT_TONE = {
  action: { icon: Zap, iconTone: "bg-primary/[0.08] text-primary" },
  waiting: { icon: Clock, iconTone: "bg-base-200 text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-300/40" },
  done: { icon: CheckCircle2, iconTone: "bg-success/10 text-success" },
};

/** "What next": the single most useful thing to do in this campaign. */
export function NextStep({ next, activeTab, onSelect, tabs = CAMPAIGN_TABS }) {
  if (!next) return null;
  const tone = NEXT_TONE[next.tone] || NEXT_TONE.action;
  const Icon = tone.icon;
  const tab = tabs.find((t) => t.key === next.tab);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-base-300 bg-base-100 px-4 py-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone.iconTone}`}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <p className="min-w-[14rem] flex-1 text-sm">
        <span className="font-semibold text-base-content/60">Next: </span>
        <span className="font-semibold">{next.title}</span>
        {next.detail && <span className="text-base-content/70"> · {next.detail}</span>}
      </p>
      {tab && next.tab !== activeTab && (
        <button type="button" className={`${CONTROL} ${CONTROL_ON}`} onClick={() => onSelect(next.tab)}>
          {tab.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** Overview, the steps 1–7 in order, then Activity, as pill tabs (same as a job's). Badges count work waiting in a tab. */
export function WorkspaceTabs({ activeTab, badges = {}, onSelect, tabs = CAMPAIGN_TABS, label = "Campaign steps" }) {
  return <StepTabs activeTab={activeTab} badges={badges} onSelect={onSelect} tabs={tabs} label={label} />;
}

/** Platform switch inside a step (LinkedIn people, Rozee.pk and Indeed companies), with each one's lead count. */
export function PlatformTabs({ platforms, value, onChange, counts = {} }) {
  if (platforms.length < 2) return null;
  return (
    <div role="tablist" aria-label="Platform" className="flex flex-wrap gap-2">
      {platforms.map((id) => {
        const meta = PLATFORM_META[id];
        const KindIcon = PLATFORM_KIND[id] === "company" ? Building2 : User;
        const active = value === id;
        return (
          <button key={id} type="button" role="tab" aria-selected={active} className={`${CONTROL} ${active ? CONTROL_ON : CONTROL_OFF}`} onClick={() => onChange(id)}>
            <span className={`inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold text-white ${meta.accent}`}>{meta.initials}</span>
            {meta.label}
            <span className={`hidden items-center gap-1 text-xs tabular-nums sm:inline-flex ${active ? "opacity-80" : "text-base-content/60"}`}>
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
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${status.badge}`}>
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
          {campaign.description && <span className="min-w-0 max-w-xl truncate text-sm text-base-content/70" title={campaign.description}>{campaign.description}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={`${CONTROL} ${CONTROL_OFF}`} onClick={onEdit}>
            <Edit className="h-4 w-4" aria-hidden="true" /> Edit
          </button>
          <AgentSwitch agent={summary.agent} onChanged={onAgentChanged} onLaunch={onLaunchAgent} onReview={onReview} />
        </div>
      </header>

      <Funnel stages={summary.funnel} activeTab={activeTab} onSelect={onSelect} />
      <NextStep next={summary.next} activeTab={activeTab} onSelect={onSelect} />
    </div>
  );
}
