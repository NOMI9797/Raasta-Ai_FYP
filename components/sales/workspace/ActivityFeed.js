"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bot, Building2, Hand, History, Loader2, UserRound, XCircle } from "lucide-react";
import { campaignHref } from "@/libs/sales/stages";
import { salesKeys, useReloadOn, useSalesData } from "@/components/sales/salesQueries";

// The feed is shared: a campaign's timeline (the default below) and a job's (components/hiring/JobWorkspace).

export const ACTORS = {
  agent: { label: "Agent", icon: Bot, tone: "bg-primary/10 text-primary" },
  you: { label: "You", icon: UserRound, tone: "bg-base-200 text-base-content/70" },
  lead: { label: "Lead", icon: Building2, tone: "bg-info/10 text-info" },
};
const FILTERS = [
  { key: "all", label: "Everything" },
  { key: "agent", label: "Agent" },
  { key: "you", label: "You" },
  { key: "lead", label: "Leads" },
  { key: "pending", label: "Waiting for you" },
];

/** Where a campaign's timeline comes from and how its events are drawn and linked. */
function campaignSource(campaignId) {
  return {
    url: `/api/sales/campaigns/${campaignId}/activity`,
    actors: ACTORS,
    filters: FILTERS,
    href: (e) => campaignHref(campaignId, e.tab, e.tab === "conversations" && e.leadId ? { lead: e.leadId } : {}),
    emptyText: "Adding leads, writing and sending messages, replies and the agent's work all show up here.",
  };
}

function dayLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86400000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function Event({ e, source }) {
  const actor = source.actors[e.actor] || source.actors.you;
  const pending = e.status === "pending";
  const failed = e.status === "failed";
  const Icon = pending ? Hand : actor.icon;
  const href = source.href(e);
  return (
    <li className="group flex gap-3 py-2.5">
      <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${pending ? "bg-warning/15 text-warning" : actor.tone}`} title={actor.label}>
        <Icon className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm leading-snug ${pending ? "font-medium" : ""}`}>
          {e.text}
          {failed && <span className="ml-1.5 inline-flex items-center gap-0.5 text-xs text-error"><XCircle className="h-3 w-3" /> failed</span>}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-base-content/50">
          <span>{actor.label}</span>
          {e.approvedByYou && <span className="text-success">approved by you</span>}
          {e.rejectedByYou && <span>skipped by you</span>}
          {pending && <span className="text-warning">waiting for your approval</span>}
          <span>{timeOf(e.at)}</span>
        </p>
      </div>
      {e.tab && e.tab !== "activity" && (
        <Link href={href} className="btn btn-ghost btn-xs self-center opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100" aria-label="Open">
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </li>
  );
}

/**
 * What happened in a campaign, newest first: your work, the agent's work and the leads' answers.
 * `compact` shows the latest few without filters (Overview); otherwise the full timeline (Activity tab).
 */
const EMPTY_FEED = { events: [], totals: {} };

export default function ActivityFeed({ campaignId, source: given = null, compact = false, limit = compact ? 8 : 300, refreshKey = 0, live = false }) {
  const source = useMemo(() => given || campaignSource(campaignId), [given, campaignId]);
  const [filter, setFilter] = useState("all");

  // The timeline, cached (docs/ai-hiring/21 §11); followed every 15 s while the agent works, and re-read
  // when the page asks (refreshKey). A failed first read shows an empty timeline, a failed refresh keeps it.
  const [cached, , reload, feedQuery] = useSalesData(salesKeys.activity(source.url, limit), `${source.url}?limit=${limit}`, {
    refetchInterval: live ? 15000 : false,
  });
  useReloadOn(refreshKey, reload);
  const data = cached || (feedQuery.isError ? EMPTY_FEED : null);

  const shown = useMemo(() => {
    const events = data?.events || [];
    if (filter === "pending") return events.filter((e) => e.status === "pending");
    if (filter === "all") return events;
    return events.filter((e) => e.actor === filter && e.status !== "pending");
  }, [data, filter]);

  const groups = useMemo(() => {
    const out = [];
    for (const e of shown) {
      const label = dayLabel(e.at);
      if (!out.length || out[out.length - 1].label !== label) out.push({ label, events: [] });
      out[out.length - 1].events.push(e);
    }
    return out;
  }, [shown]);

  if (!data) return <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>;

  const totals = data.totals || {};
  const counts = { all: data.events.length, ...totals, pending: totals.pending || 0 };

  if (!data.events.length) {
    return (
      <div className="rounded-xl border border-dashed border-base-300 bg-base-100 p-8 text-center">
        <History className="mx-auto h-7 w-7 opacity-40" />
        <p className="mt-2 text-sm font-medium">Nothing has happened yet</p>
        <p className="mt-1 text-xs text-base-content/55">{source.emptyText}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {!compact && (
        <div className="flex flex-wrap gap-1">
          {source.filters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${filter === f.key ? "bg-primary text-primary-content" : "bg-base-200 text-base-content/70 hover:bg-base-300"}`}
            >
              {f.label} <span className="tabular-nums opacity-70">{counts[f.key] || 0}</span>
            </button>
          ))}
        </div>
      )}
      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-base-300 bg-base-100 p-6 text-center text-sm text-base-content/50">Nothing here.</p>
      ) : (
        groups.map((g) => (
          <section key={g.label}>
            <h4 className="sticky top-0 z-[1] bg-base-100 py-1 [[data-theme=reachly-dark]_&]:bg-base-200 text-[11px] font-semibold uppercase tracking-wider text-base-content/45">{g.label}</h4>
            <ul className="divide-y divide-base-200">
              {g.events.map((e) => <Event key={e.id} e={e} source={source} />)}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
