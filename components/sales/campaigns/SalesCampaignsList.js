"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  ArrowRight, BarChart3, Bot, CalendarCheck, Edit, Loader2, MailCheck, MessagesSquare, MoreHorizontal, Plus, Search, Target, Trash2, Users,
} from "lucide-react";
import { useDialog } from "@/components/ui/DialogProvider";
import { CONTROL, CONTROL_OFF, CONTROL_ON, IconChip, MetricTile, SURFACE } from "@/components/ui/dashboard";
import CreateCampaignModal from "@/app/dashboard/campaigns/components/CreateCampaignModal";
import EditCampaignModal from "@/app/dashboard/campaigns/components/EditCampaignModal";
import { useCampaigns } from "@/app/dashboard/campaigns/hooks/useCampaigns";
import { PLATFORM_META } from "@/libs/platforms/meta";
import { campaignHref } from "@/libs/sales/stages";
import { salesKeys, useReloadOn, useSalesData } from "@/components/sales/salesQueries";

const STATUS = {
  draft: { label: "Draft", dot: "bg-base-content/40", badge: "bg-base-200 text-base-content/70" },
  active: { label: "Active", dot: "bg-success", badge: "bg-success/10 text-success" },
  paused: { label: "Paused", dot: "bg-warning", badge: "bg-warning/10 text-warning" },
  completed: { label: "Completed", dot: "bg-info", badge: "bg-info/10 text-info" },
};
const FILTERS = ["all", "active", "draft", "paused", "completed"];
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);


function PlatformChips({ sources, byPlatform }) {
  const list = [...new Set([...(sources || []), ...Object.keys(byPlatform || {})])];
  return (
    <div className="flex flex-wrap gap-1.5">
      {list.map((p) => {
        const meta = PLATFORM_META[p];
        if (!meta) return null;
        return (
          <span key={p} className="inline-flex items-center gap-1.5 rounded-full border border-base-300 py-0.5 pl-0.5 pr-2 text-[11px] font-medium text-base-content/80">
            <span className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-bold text-white ${meta.accent}`}>{meta.initials}</span>
            {meta.shortLabel || meta.label}
            {byPlatform?.[p] ? <span className="tabular-nums text-base-content/60">{byPlatform[p]}</span> : null}
          </span>
        );
      })}
    </div>
  );
}

function CampaignCard({ campaign, numbers, onOpen, onEdit, onDelete, deleting }) {
  const [menu, setMenu] = useState(false);
  const status = STATUS[campaign.status] || STATUS.draft;
  const n = numbers || { leads: Number(campaign.leadsCount) || 0, contacted: 0, replied: 0, meetings: 0, byPlatform: {} };
  const progress = pct(n.contacted, n.leads);

  const created = campaign.createdAt ? new Date(campaign.createdAt).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }) : null;
  const stages = [
    ["Leads", n.leads],
    ["Contacted", n.contacted],
    ["Replied", n.replied],
    ["Meetings", n.meetings],
  ];

  return (
    <article className={`group flex cursor-pointer flex-col ${SURFACE}`} onClick={() => onOpen(campaign)}>
      <div className="flex flex-1 flex-col p-4">
        {/* Which campaign: an initial tile, the name and status; the menu on the right */}
        <header className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-sm font-bold uppercase text-primary" aria-hidden="true">
            {(campaign.name || "?").trim().charAt(0)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="min-w-0 truncate text-[15px] font-bold leading-snug tracking-tight">
                <Link href={campaignHref(campaign.id, "overview")} onClick={(e) => e.stopPropagation()} className="transition-colors group-hover:text-primary">
                  {campaign.name}
                </Link>
              </h3>
              <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-[11px] font-semibold ${status.badge}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} aria-hidden="true" /> {status.label}
              </span>
            </div>
            {campaign.description && <p className="mt-0.5 line-clamp-2 text-xs text-base-content/70">{campaign.description}</p>}
          </div>
          <div className="relative -mr-1.5 -mt-0.5" onClick={(e) => e.stopPropagation()}>
            <button
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-base-content/60 transition-colors hover:bg-base-200 hover:text-base-content"
              aria-label={`Options for ${campaign.name}`}
              aria-haspopup="menu"
              aria-expanded={menu}
              onClick={() => setMenu((v) => !v)}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {menu && (
              <>
                <button className="fixed inset-0 z-10 cursor-default" aria-label="Close menu" onClick={() => setMenu(false)} />
                <ul role="menu" className="absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-xl border border-base-300 bg-base-100 py-1 text-sm shadow-lg [[data-theme=reachly-dark]_&]:bg-base-200">
                  <li><button role="menuitem" className="flex w-full items-center gap-2 px-3 py-2 hover:bg-base-200" onClick={() => { setMenu(false); onEdit(campaign); }}><Edit className="h-3.5 w-3.5" /> Edit</button></li>
                  <li><Link role="menuitem" className="flex items-center gap-2 px-3 py-2 hover:bg-base-200" href={campaignHref(campaign.id, "results")}><BarChart3 className="h-3.5 w-3.5" /> Results</Link></li>
                  <li><Link role="menuitem" className="flex items-center gap-2 px-3 py-2 hover:bg-base-200" href={campaignHref(campaign.id, "activity")}><Bot className="h-3.5 w-3.5" /> Activity</Link></li>
                  <li className="my-1 border-t border-base-300" />
                  <li>
                    <button role="menuitem" className="flex w-full items-center gap-2 px-3 py-2 text-error hover:bg-error/10" disabled={deleting} onClick={() => { setMenu(false); onDelete(campaign); }}>
                      {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} Delete
                    </button>
                  </li>
                </ul>
              </>
            )}
          </div>
        </header>

        <div className="mt-3">
          <PlatformChips sources={campaign.sources} byPlatform={n.byPlatform} />
        </div>

        {/* Outreach progress, then the campaign's funnel (the same row as a job card's) */}
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-xs text-base-content/70">
            <span className="font-medium">Outreach</span>
            <span className="tabular-nums">{n.leads ? `${n.contacted} of ${n.leads} contacted` : "No leads yet"}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-base-200 [[data-theme=reachly-dark]_&]:bg-base-300">
            <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="min-h-3 flex-1" />
        <dl className="grid grid-cols-4 gap-2 border-t border-base-300 pt-3">
          {stages.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dd className={`text-base font-bold leading-none tabular-nums ${value ? "text-base-content" : "text-base-content/40"}`}>{value}</dd>
              <dt className="mt-1 truncate text-[11px] font-medium text-base-content/70">{label}</dt>
            </div>
          ))}
        </dl>
      </div>

      <footer className="flex min-h-[44px] items-center gap-2 border-t border-base-300 px-4 py-2 text-xs text-base-content/70">
        {n.agent ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-primary">
            <Bot className="h-3.5 w-3.5" aria-hidden="true" /> Agent {n.agent.mode === "autopilot" ? "Auto" : "Semi-auto"} · {n.agent.status === "paused" ? "paused" : "working"}
          </span>
        ) : (
          created && <span>Created {created}</span>
        )}
        <span className="flex-1" />
        <span className="inline-flex items-center gap-1 font-semibold text-base-content/80 transition-colors group-hover:text-primary">
          Open <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </footer>
    </article>
  );
}

/** Every campaign with its real numbers; opening one shows its workspace. */
export default function SalesCampaignsList() {
  const router = useRouter();
  const { confirm } = useDialog();
  const { campaigns, loading, error, createCampaign, updateCampaign, deleteCampaign, refreshCampaigns } = useCampaigns();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");

  // Each campaign's numbers, cached (docs/ai-hiring/21 §11); read again when the campaign list changes
  const [overviewData, , reloadOverview, overviewQuery] = useSalesData(salesKeys.campaignsOverview, "/api/sales/campaigns/overview");
  const overviewFailed = overviewQuery.isError;
  const overview = useMemo(() => (overviewData ? overviewData.overview || {} : overviewFailed ? {} : null), [overviewData, overviewFailed]);
  // A campaign added or removed changes the numbers (a stable key: the list's ids, not the array itself)
  useReloadOn(campaigns.map((c) => c.id).join(","), reloadOverview);

  // Opening a campaign shows its workspace; a new one starts at finding leads
  const open = (campaign, { isNew = false } = {}) => router.push(campaignHref(campaign.id, isNew ? "find" : "overview"));

  const remove = async (campaign) => {
    const ok = await confirm({
      title: `Delete "${campaign.name}"?`,
      message: "This permanently deletes the campaign and everything in it. It cannot be undone.",
      items: ["The campaign", "All its leads and messages", "Its conversations and meetings"],
      confirmText: "Delete campaign",
      tone: "danger",
    });
    if (!ok) return;
    setDeletingId(campaign.id);
    try {
      await deleteCampaign(campaign.id, campaign.name);
    } catch {
      toast.error("Could not delete the campaign");
    } finally {
      setDeletingId(null);
    }
  };

  const totals = useMemo(() => {
    const all = Object.values(overview || {});
    const sum = (k) => all.reduce((a, o) => a + (o[k] || 0), 0);
    return { leads: sum("leads"), contacted: sum("contacted"), replied: sum("replied"), meetings: sum("meetings"), agents: all.filter((o) => o.agent).length };
  }, [overview]);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f, f === "all" ? campaigns.length : campaigns.filter((c) => c.status === f).length])), [campaigns]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return campaigns
      .filter((c) => filter === "all" || c.status === filter)
      .filter((c) => !q || [c.name, c.description].some((v) => String(v || "").toLowerCase().includes(q)));
  }, [campaigns, filter, query]);

  if (loading) return <div className="flex justify-center py-16"><span className="loading loading-spinner loading-md text-primary" /></div>;

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-error/30 bg-error/5 px-4 py-2.5 text-sm text-error">
          <span className="flex-1">{error.message || String(error)}</span>
          <button className={`${CONTROL} ${CONTROL_OFF}`} onClick={refreshCampaigns}>Try again</button>
        </div>
      )}

      {campaigns.length === 0 ? (
        <div className={`flex flex-col items-center px-6 py-14 text-center ${SURFACE}`}>
          <IconChip icon={Target} size="lg" />
          <p className="mt-4 text-lg font-bold tracking-tight">Create your first campaign</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-base-content/70">A campaign is who you want to reach and where: people on LinkedIn, or companies that are hiring on Indeed and Rozee.pk.</p>
          <button className={`${CONTROL} ${CONTROL_ON} mt-5`} onClick={() => setCreating(true)}><Plus className="h-4 w-4" aria-hidden="true" /> New campaign</button>
        </div>
      ) : (
        <>
          {/* Status filters on the left; search and the main action on the right (as on Jobs) */}
          <div className="flex flex-wrap items-center gap-3">
            <div role="tablist" aria-label="Filter campaigns by status" className="flex flex-wrap gap-2">
              {FILTERS.filter((f) => f === "all" || counts[f]).map((f) => (
                <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
                  className={`${CONTROL} capitalize ${filter === f ? CONTROL_ON : CONTROL_OFF}`}>
                  {f} <span className={`tabular-nums ${filter === f ? "opacity-80" : "text-base-content/60"}`}>{counts[f]}</span>
                </button>
              ))}
            </div>
            <span className="flex-1" />
            <label className="flex h-9 w-full items-center gap-2 rounded-lg border border-base-300 bg-base-100 px-3 text-sm transition-colors focus-within:border-primary/50 sm:w-64 [[data-theme=reachly-dark]_&]:bg-base-200">
              <Search className="h-4 w-4 text-base-content/60" aria-hidden="true" />
              <input className="grow bg-transparent outline-none placeholder:text-base-content/50" placeholder="Search campaigns" aria-label="Search campaigns" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <button className={`${CONTROL} ${CONTROL_ON}`} onClick={() => setCreating(true)}><Plus className="h-4 w-4" aria-hidden="true" /> New campaign</button>
          </div>

          <section aria-label="Sales numbers" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
            <MetricTile icon={Target} label="Campaigns" value={campaigns.length} sub={`${counts.active} active${totals.agents ? ` · ${totals.agents} with an agent` : ""}`} />
            <MetricTile icon={Users} label="Leads" value={totals.leads} loading={!overview} />
            <MetricTile icon={MailCheck} label="Contacted" value={totals.contacted} loading={!overview} sub={totals.leads ? `${pct(totals.contacted, totals.leads)}% of leads` : null} />
            <MetricTile icon={MessagesSquare} label="Replied" value={totals.replied} loading={!overview} sub={totals.contacted ? `${pct(totals.replied, totals.contacted)}% reply rate` : null} />
            <MetricTile icon={CalendarCheck} label="Meetings" value={totals.meetings} loading={!overview} />
          </section>

          {shown.length === 0 ? (
            <p className={`p-8 text-center text-sm text-base-content/70 ${SURFACE}`}>No campaign matches.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {shown.map((c) => (
                <CampaignCard key={c.id} campaign={c} numbers={overview?.[c.id]} onOpen={open} onEdit={setEditing} onDelete={remove} deleting={deletingId === c.id} />
              ))}
              <button type="button" onClick={() => setCreating(true)}
                className="flex min-h-[10rem] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-base-300 text-sm font-semibold text-base-content/70 transition-colors hover:border-primary/40 hover:bg-primary/[0.03] hover:text-primary">
                <IconChip icon={Plus} /> New campaign
              </button>
            </div>
          )}
        </>
      )}

      <CreateCampaignModal
        open={creating}
        onClose={() => setCreating(false)}
        onSubmit={async (data) => {
          try {
            const created = await createCampaign(data);
            setCreating(false);
            open(created, { isNew: true });
          } catch {
            // the hook already showed the error
          }
        }}
      />
      <EditCampaignModal
        open={Boolean(editing)}
        campaign={editing}
        onClose={() => setEditing(null)}
        onSubmit={async (id, data) => {
          try {
            await updateCampaign(id, data);
            setEditing(null);
          } catch {
            // the hook already showed the error
          }
        }}
      />
    </div>
  );
}
