"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { CalendarCheck, Hand, Inbox, Loader2, MailCheck, MessagesSquare, RefreshCw, Search, Send } from "lucide-react";
import ConversationThread, { Avatar } from "@/components/sales/conversations/ConversationThread";
import { PLATFORM_META } from "@/libs/platforms/meta";
import { IconChip, SELECT, SURFACE, TABLE_PANEL } from "@/components/ui/dashboard";
import { CLOSED_STATUSES, CONVERSATION_STATUS, conversationLabel } from "@/libs/sales/conversation/status";
import { useQuery } from "@tanstack/react-query";
import { campaignKeys } from "@/app/dashboard/campaigns/hooks/queryKeys";
import { campaignApi } from "@/app/dashboard/campaigns/hooks/api";
import { SALES_STALE_MS, salesKeys, useSalesData } from "@/components/sales/salesQueries";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "needs_you", label: "Needs you" },
  { key: "replied", label: "Replied" },
  { key: "meetings", label: "Meetings" },
  { key: "waiting", label: "Waiting" },
  { key: "closed", label: "Closed" },
];

function matches(c, filter) {
  if (filter === "needs_you") return c.needsYou;
  if (filter === "replied") return ![CONVERSATION_STATUS.AWAITING_REPLY, CONVERSATION_STATUS.NO_RESPONSE].includes(c.status);
  if (filter === "meetings") return [CONVERSATION_STATUS.MEETING_PROPOSED, CONVERSATION_STATUS.MEETING_BOOKED].includes(c.status);
  if (filter === "waiting") return c.status === CONVERSATION_STATUS.AWAITING_REPLY;
  if (filter === "closed") return CLOSED_STATUSES.includes(c.status) && c.status !== CONVERSATION_STATUS.MEETING_BOOKED;
  return true;
}

const STATUS_DOT = {
  awaiting_reply: "bg-base-content/30",
  replied: "bg-info",
  in_conversation: "bg-info",
  meeting_proposed: "bg-warning",
  meeting_booked: "bg-success",
  not_interested: "bg-base-content/20",
  unsubscribed: "bg-base-content/20",
  no_response: "bg-base-content/20",
};

function ago(d) {
  if (!d) return "";
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  if (m < 60 * 24) return `${Math.round(m / 60)}h`;
  if (m < 60 * 24 * 7) return `${Math.round(m / 1440)}d`;
  return new Date(d).toLocaleDateString([], { day: "numeric", month: "short" });
}

/** A number tile (as on Home and Jobs) that also filters the inbox. */
function Stat({ icon, label, value, tone = "", active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`p-5 text-left ${SURFACE} ${active ? "!border-primary ring-1 ring-primary/30" : ""}`}
    >
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0 truncate text-[15px] font-bold tracking-tight text-base-content">{label}</span>
        <IconChip icon={icon} size="sm" />
      </span>
      <span className={`mt-3 block text-2xl font-semibold leading-none tabular-nums ${tone || "text-base-content/80"}`}>{value}</span>
    </button>
  );
}

/** One conversation in the list: who, when, where they came from and where it stands. */
function ConversationItem({ c, selected, onSelect }) {
  const s = conversationLabel(c.status);
  const name = c.company || c.name || "Unknown";
  const platform = PLATFORM_META[c.source]?.label;
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? "true" : undefined}
        className={`relative flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${selected ? "bg-primary/[0.07]" : "hover:bg-base-200/60 [[data-theme=reachly-dark]_&]:hover:bg-base-300/30"}`}
      >
        {selected && <span className="absolute inset-y-0 left-0 w-0.5 bg-primary" aria-hidden />}
        <Avatar name={name} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className={`min-w-0 flex-1 truncate text-sm ${c.needsYou ? "font-bold" : "font-semibold"}`}>{name}</span>
            <span className="shrink-0 text-[11px] tabular-nums text-base-content/60">{ago(c.lastMessage?.at)}</span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-base-content/70">
            {platform && <span className="shrink-0 font-medium text-base-content/80">{platform}</span>}
            {platform && <span className="text-base-content/40" aria-hidden="true">·</span>}
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[c.status] || "bg-base-content/30"}`} aria-hidden="true" />
            <span className="min-w-0 truncate">{s.label}</span>
            {c.needsYou && <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-warning" title="Needs you" />}
          </div>
        </div>
      </button>
    </li>
  );
}

/**
 * Replies from leads, with the thread of the selected one (?lead= in the address).
 * With `campaignId` it shows that campaign only (campaign workspace); without it, every campaign,
 * with a campaign filter (the Inbox page).
 */
export default function ConversationsInbox({ campaignId: fixedCampaignId = null }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selected = searchParams.get("lead");
  const campaignId = fixedCampaignId || searchParams.get("campaign") || "";
  // The campaign filter's list: the same cached campaign list as the Campaigns page
  const campaignsQuery = useQuery({ queryKey: campaignKeys.lists(), queryFn: campaignApi.fetchCampaigns, staleTime: SALES_STALE_MS, enabled: !fixedCampaignId });
  const campaigns = useMemo(() => campaignsQuery.data || [], [campaignsQuery.data]);
  const [filter, setFilter] = useState("all");
  const [query, setQueryText] = useState("");
  const [syncing, setSyncing] = useState(false);

  // The conversations, cached (docs/ai-hiring/21 §11), and read again every 20 s: replies arrive in the
  // background. A failed refresh (server restarting, network blip) keeps what's on screen and the next
  // one tries again, instead of showing a runtime error.
  const [data, , reload] = useSalesData(salesKeys.conversations(campaignId), `/api/sales/conversations${campaignId ? `?campaign=${campaignId}` : ""}`, {
    refetchInterval: 20000,
  });
  const load = useCallback(() => reload().catch(() => {}), [reload]);

  const setQuery = useCallback((changes) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([k, v]) => (v ? params.set(k, v) : params.delete(k)));
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }, [pathname, router, searchParams]);

  const sync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/sales/conversations/sync", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      toast.success(json.skipped ? `Not checked: ${json.skipped}` : json.replies ? `${json.replies} new repl${json.replies === 1 ? "y" : "ies"}` : "No new replies");
      await load();
    } catch (err) {
      toast.error(err.message || "Could not check the mailbox");
    } finally {
      setSyncing(false);
    }
  };

  const all = useMemo(() => data?.conversations || [], [data]);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.key, all.filter((c) => matches(c, f.key)).length])), [all]);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((c) => matches(c, filter)).filter((c) => !q || [c.company, c.name, c.lastMessage?.preview, c.campaignName].some((v) => String(v || "").toLowerCase().includes(q)));
  }, [all, filter, query]);

  // Open the first conversation (the one that needs you, if any) instead of an empty pane
  useEffect(() => {
    if (!data || selected || !all.length) return;
    const first = all.find((c) => c.needsYou) || all[0];
    setQuery({ lead: first.leadId });
  }, [data, selected, all, setQuery]);

  const inbox = data?.inbox;
  const sentCount = all.length;
  const repliedCount = counts.replied;

  return (
    <div className="space-y-6">
      {/* Overview: each tile filters the inbox */}
      {data && <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat icon={Send} label="Contacted" value={sentCount} active={filter === "all"} onClick={() => setFilter("all")} />
        <Stat icon={Hand} label="Needs you" value={counts.needs_you} tone={counts.needs_you ? "text-warning" : ""} active={filter === "needs_you"} onClick={() => setFilter("needs_you")} />
        <Stat icon={MessagesSquare} label="Replied" value={sentCount ? `${repliedCount} · ${Math.round((repliedCount / sentCount) * 100)}%` : 0} active={filter === "replied"} onClick={() => setFilter("replied")} />
        <Stat icon={CalendarCheck} label="Meetings" value={counts.meetings} tone={counts.meetings ? "text-success" : ""} active={filter === "meetings"} onClick={() => setFilter("meetings")} />
      </div>}

      {/* Toolbar: which conversations on the left; the mailbox and "check now" together on the right */}
      <div className="flex flex-wrap items-center gap-3">
        {!fixedCampaignId && (
          <select className={`${SELECT} w-full sm:w-60`} aria-label="Campaign" value={campaignId} onChange={(e) => setQuery({ campaign: e.target.value, lead: null })}>
            <option value="">All campaigns</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        <label className="flex h-9 w-full items-center gap-2 rounded-lg border border-base-300 bg-base-100 px-3 text-sm transition-colors focus-within:border-primary/50 sm:w-72 [[data-theme=reachly-dark]_&]:bg-base-200">
          <Search className="h-4 w-4 shrink-0 text-base-content/60" aria-hidden="true" />
          <input className="min-w-0 grow bg-transparent outline-none placeholder:text-base-content/50" placeholder="Search company or message" aria-label="Search conversations" value={query} onChange={(e) => setQueryText(e.target.value)} />
        </label>
        <span className="hidden flex-1 sm:block" />
        {inbox && (
          <div
            className={`flex h-9 items-stretch overflow-hidden rounded-lg border text-xs font-medium ${inbox.configured ? "border-base-300 bg-base-100 text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-200" : "border-warning/40 bg-warning/10 text-warning"}`}
            title={inbox.configured ? `Replies are read from ${inbox.address} every 2 minutes` : undefined}
          >
            <span className="flex min-w-0 items-center gap-2 px-3">
              {inbox.configured ? (
                <>
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-success" aria-hidden="true" />
                  <MailCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{inbox.address}</span>
                  {inbox.lastSyncAt && <span className="hidden shrink-0 text-base-content/60 md:inline">· checked {ago(inbox.lastSyncAt) === "now" ? "just now" : `${ago(inbox.lastSyncAt)} ago`}</span>}
                </>
              ) : (
                <>
                  <MailCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  No mailbox set up: replies can&apos;t be read
                </>
              )}
            </span>
            <button
              type="button"
              className={`flex w-9 shrink-0 items-center justify-center border-l transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${inbox.configured ? "border-base-300 hover:bg-base-200 hover:text-primary" : "border-warning/30"}`}
              title="Check for replies now"
              aria-label="Check for replies now"
              disabled={syncing || inbox.configured === false}
              onClick={sync}
            >
              {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            </button>
          </div>
        )}
      </div>

      {!data ? (
        <div className="flex justify-center py-16"><span className="loading loading-spinner loading-md text-primary" /></div>
      ) : !all.length ? (
        <div className={`flex flex-col items-center px-6 py-14 text-center ${SURFACE}`}>
          <IconChip icon={Inbox} size="lg" />
          <p className="mt-4 text-lg font-bold tracking-tight">No conversations yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-base-content/70">Once a company has been emailed, its thread shows up here. Their replies arrive within a couple of minutes, and the agent answers them from your knowledge base.</p>
        </div>
      ) : (
        <div className={`grid ${TABLE_PANEL} lg:h-[calc(100vh-17rem)] lg:min-h-[34rem] lg:grid-cols-[22rem_minmax(0,1fr)]`}>
          {/* List */}
          <aside className="flex min-h-0 flex-col border-b border-base-300 lg:border-b-0 lg:border-r">
            <div role="tablist" aria-label="Filter conversations" className="grid grid-cols-3 gap-1.5 border-b border-base-300 bg-base-200/60 p-3 [[data-theme=reachly-dark]_&]:bg-base-300/30">
              {FILTERS.map((f) => {
                const active = filter === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(f.key)}
                    className={`inline-flex h-8 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-2 text-xs font-semibold transition-colors ${active ? "border-primary bg-primary text-primary-content" : "border-base-300 bg-base-100 text-base-content/80 hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200"}`}
                  >
                    {f.label}
                    {counts[f.key] > 0 && <span className={`tabular-nums ${active ? "opacity-80" : f.key === "needs_you" ? "text-warning" : "text-base-content/60"}`}>{counts[f.key]}</span>}
                  </button>
                );
              })}
            </div>
            <ul className="min-h-0 flex-1 divide-y divide-base-300 overflow-y-auto max-lg:max-h-80">
              {list.length === 0 && <li className="p-6 text-center text-sm text-base-content/70">{query ? "No match." : "Nothing here."}</li>}
              {list.map((c) => (
                <ConversationItem key={c.leadId} c={c} selected={selected === c.leadId} onSelect={() => setQuery({ lead: c.leadId })} />
              ))}
            </ul>
          </aside>

          {/* Thread */}
          <section className="flex min-h-[28rem] min-w-0 flex-col lg:min-h-0">
            {selected ? (
              <ConversationThread key={selected} leadId={selected} onChanged={load} />
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center text-center text-base-content/70">
                <IconChip icon={MessagesSquare} size="lg" />
                <p className="mt-3 text-sm">Choose a conversation.</p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
