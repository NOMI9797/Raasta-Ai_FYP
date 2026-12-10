"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Bot, Building2, CalendarCheck, CalendarClock, CalendarX, CheckCircle2, ClipboardCheck, ExternalLink, History, Mail, MessagesSquare, Search, Settings2, User, Video } from "lucide-react";
import { campaignHref } from "@/libs/sales/stages";
import MeetingSettings from "@/components/sales/meetings/MeetingSettings";
import { useDialog } from "@/components/ui/DialogProvider";
import { salesKeys, useSalesData } from "@/components/sales/salesQueries";
import { CONTROL, CONTROL_OFF, CONTROL_ON, IconChip, MetricTile, SELECT, TABLE_PANEL } from "@/components/ui/dashboard";

// Status pills in the dashboard style (as a job's or a campaign's status)
const STATUS = {
  proposed: ["Times offered", "bg-warning/10 text-warning", "bg-warning"],
  confirmed: ["Booked", "bg-success/10 text-success", "bg-success"],
  completed: ["Held", "bg-info/10 text-info", "bg-info"],
  no_show: ["No-show", "bg-base-200 text-base-content/70", "bg-base-content/40"],
  cancelled: ["Cancelled", "bg-base-200 text-base-content/70", "bg-base-content/40"],
};

function fmt(d, tz) {
  return new Date(d).toLocaleString("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

// Month, day, weekday and time of a date in the meeting's own time zone (for the calendar block)
function dateParts(d, tz) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: tz, month: "short", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false })
      .formatToParts(new Date(d))
      .map((p) => [p.type, p.value])
  );
  return { month: parts.month, day: parts.day, weekday: parts.weekday, time: `${parts.hour}:${parts.minute}` };
}

function slotLabel(d, tz) {
  const p = dateParts(d, tz);
  return `${p.weekday} ${p.day} ${p.month}, ${p.time}`;
}

// The small calendar page on the left of each row: the booked date, or the number of times offered
function DateBlock({ meeting }) {
  if (meeting.startAt && meeting.status !== "proposed") {
    const p = dateParts(meeting.startAt, meeting.timezone);
    const muted = ["cancelled", "no_show"].includes(meeting.status);
    return (
      <div className={`flex w-16 shrink-0 flex-col self-start overflow-hidden rounded-xl border text-center ${muted ? "border-base-300 opacity-70" : "border-primary/20"}`}>
        <span className={`py-0.5 text-[10px] font-bold uppercase tracking-wider ${muted ? "bg-base-200 text-base-content/60" : "bg-primary/[0.08] text-primary"}`}>{p.month}</span>
        <span className="pt-1 text-xl font-bold leading-none tabular-nums text-base-content">{p.day}</span>
        <span className="pb-1.5 pt-1 text-[11px] font-medium tabular-nums text-base-content/60">{p.time}</span>
      </div>
    );
  }
  const count = (meeting.proposedSlots || []).length;
  return (
    <div className="flex w-16 shrink-0 flex-col items-center justify-center gap-1 self-start rounded-xl border border-dashed border-warning/40 bg-warning/[0.06] py-2 text-center">
      <CalendarClock className="h-5 w-5 text-warning" aria-hidden="true" />
      <span className="text-[11px] font-semibold leading-tight text-base-content/70">{count} {count === 1 ? "time" : "times"}</span>
    </div>
  );
}

function MeetingRow({ meeting, onChanged, showCampaign = true }) {
  const { confirm } = useDialog();
  const [notes, setNotes] = useState(meeting.notes || "");
  const [busy, setBusy] = useState(false);
  const [badge, tone, dot] = STATUS[meeting.status] || [meeting.status, "bg-base-200 text-base-content/70", "bg-base-content/40"];
  const past = meeting.endAt && new Date(meeting.endAt) < new Date();
  const Icon = meeting.lead?.source === "linkedin" ? User : Building2;

  const update = async (changes, success) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/sales/meetings/${meeting.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(changes) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(data.emailed ? `${success}; the client was told${data.emailed.redirected ? ` (test: sent to ${data.emailed.to})` : ""}` : success);
      onChanged();
    } catch (err) {
      toast.error(err.message || "Could not update the meeting");
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    const tell = meeting.status === "confirmed";
    const ok = await confirm({
      title: "Cancel this meeting?",
      message: tell ? "The client gets a short email in the same thread and the calendar invite is withdrawn." : "The offered times are withdrawn.",
      confirmText: "Cancel meeting",
      tone: "warning",
    });
    if (!ok) return;
    const message = tell
      ? `Hi${meeting.attendeeName ? ` ${meeting.attendeeName}` : ""},\n\nUnfortunately I need to cancel our call on ${fmt(meeting.startAt, meeting.timezone)}. Sorry for the change; I'll be in touch shortly to find another time that works.\n\nThanks for understanding.`
      : "";
    update({ status: "cancelled", message }, "Meeting cancelled");
  };

  const name = meeting.lead?.company || meeting.lead?.name || meeting.title;
  const booked = meeting.startAt && meeting.status !== "proposed";
  const canNote = ["confirmed", "completed", "no_show"].includes(meeting.status);
  const notesChanged = notes !== (meeting.notes || "");
  const SMALL = `${CONTROL} h-8 px-3 text-xs disabled:opacity-50`;

  return (
    <li className="flex gap-4 px-5 py-4 transition-colors hover:bg-base-200/40 [[data-theme=reachly-dark]_&]:hover:bg-base-300/20">
      <DateBlock meeting={meeting} />

      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1">
            <h3 className="flex flex-wrap items-center gap-2 text-[15px] font-bold tracking-tight">
              <Icon className="h-4 w-4 shrink-0 text-base-content/50" aria-hidden="true" />
              <span className="truncate">{name}</span>
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" /> {badge}
              </span>
            </h3>
            <p className="mt-0.5 truncate text-xs text-base-content/60">
              {meeting.title}
              {showCampaign && meeting.campaignName ? ` · ${meeting.campaignName}` : ""}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {meeting.lead && (
              <Link href={meeting.campaignId ? campaignHref(meeting.campaignId, "conversations", { lead: meeting.lead.id }) : `/dashboard/sales/conversations?lead=${meeting.lead.id}`} className={`${SMALL} ${CONTROL_OFF}`}>
                <MessagesSquare className="h-3.5 w-3.5" /> Conversation
              </Link>
            )}
            {meeting.status === "confirmed" && past && (
              <>
                <button className={`${SMALL} ${CONTROL_OFF}`} disabled={busy} onClick={() => update({ status: "no_show" }, "Marked as no-show")}><CalendarX className="h-3.5 w-3.5" /> They didn&apos;t show</button>
                <button className={`${SMALL} ${CONTROL_ON}`} disabled={busy} onClick={() => update({ status: "completed" }, "Marked as held")}><CheckCircle2 className="h-3.5 w-3.5" /> Meeting held</button>
              </>
            )}
            {["proposed", "confirmed"].includes(meeting.status) && (
              <button className={`${SMALL} border-base-300 bg-base-100 text-base-content/70 hover:border-error/40 hover:text-error [[data-theme=reachly-dark]_&]:bg-base-200`} disabled={busy} onClick={cancel}>Cancel</button>
            )}
          </div>
        </div>

        <dl className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-base-content/70">
          {booked && (
            <div className="inline-flex items-center gap-1.5">
              <dt className="sr-only">When</dt>
              <CalendarCheck className="h-3.5 w-3.5 text-base-content/40" aria-hidden="true" />
              <dd className="font-medium text-base-content/80">{fmt(meeting.startAt, meeting.timezone)} <span className="font-normal text-base-content/50">({meeting.timezone})</span></dd>
            </div>
          )}
          {meeting.attendeeEmail && (
            <div className="inline-flex min-w-0 items-center gap-1.5">
              <dt className="sr-only">With</dt>
              <Mail className="h-3.5 w-3.5 text-base-content/40" aria-hidden="true" />
              <dd className="truncate">{meeting.attendeeName ? `${meeting.attendeeName} · ` : ""}{meeting.attendeeEmail}</dd>
            </div>
          )}
          {meeting.location && (
            <div className="inline-flex items-center gap-1.5">
              <dt className="sr-only">Link</dt>
              <Video className="h-3.5 w-3.5 text-base-content/40" aria-hidden="true" />
              <dd><a href={meeting.location} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline">Meeting link <ExternalLink className="h-3 w-3" /></a></dd>
            </div>
          )}
          <div className="inline-flex items-center gap-1.5">
            <dt className="sr-only">Booked by</dt>
            <Bot className="h-3.5 w-3.5 text-base-content/40" aria-hidden="true" />
            <dd>Booked by {meeting.bookedBy === "agent" ? "the agent" : "you"}</dd>
          </div>
          {meeting.outcome && (
            <div className="inline-flex items-center gap-1.5">
              <dt className="sr-only">Outcome</dt>
              <dd>{meeting.outcome}</dd>
            </div>
          )}
        </dl>

        {!booked && (meeting.proposedSlots || []).length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-base-content/60">Waiting for them to pick one of:</span>
            {meeting.proposedSlots.map((s) => (
              <span key={s.start} className="rounded-md border border-base-300 bg-base-100 px-2 py-0.5 text-xs font-medium tabular-nums text-base-content/80 [[data-theme=reachly-dark]_&]:bg-base-200">{slotLabel(s.start, meeting.timezone)}</span>
            ))}
          </div>
        )}

        {canNote && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <textarea
              aria-label="Notes from the call"
              className="min-h-[2.5rem] w-full flex-1 resize-y rounded-lg border border-base-300 bg-base-100 px-3 py-2 text-sm outline-none transition-colors placeholder:text-base-content/40 focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200"
              rows={notesChanged || notes ? 2 : 1}
              placeholder="Notes from the call: what they need, next steps…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            {notesChanged && <button className={`${SMALL} ${CONTROL_ON} shrink-0`} disabled={busy} onClick={() => update({ notes }, "Notes saved")}>Save notes</button>}
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * Meetings leads agreed to: offered times, booked calls and how they went.
 * With `campaignId`, that campaign's meetings only (campaign workspace); without it, every campaign.
 */
export default function MeetingsBoard({ campaignId = null }) {
  const [showSettings, setShowSettings] = useState(false);
  // Filters on the meetings already loaded (nothing is fetched again)
  const [query, setQuery] = useState("");
  const [view, setView] = useState("all");
  const [campaign, setCampaign] = useState("all");

  // The meetings, cached (docs/ai-hiring/21 §11): coming back shows them at once and refreshes them
  const [data, , reload, meetingsQuery] = useSalesData(salesKeys.meetings(campaignId), `/api/sales/meetings${campaignId ? `?campaign=${campaignId}` : ""}`);
  const loadError = meetingsQuery.error;
  useEffect(() => {
    if (loadError) toast.error(loadError.message || "Could not load meetings");
  }, [loadError]);
  const load = useCallback(() => reload().catch(() => {}), [reload]);

  if (!data) return <div className="flex justify-center py-16"><span className="loading loading-spinner loading-md text-primary" /></div>;

  const now = new Date();
  const upcoming = data.meetings.filter((m) => m.status === "confirmed" && new Date(m.endAt) >= now).sort((a, b) => new Date(a.startAt) - new Date(b.startAt));
  const toConfirm = data.meetings.filter((m) => m.status === "confirmed" && new Date(m.endAt) < now);
  const offered = data.meetings.filter((m) => m.status === "proposed");
  const past = data.meetings.filter((m) => ["completed", "no_show", "cancelled"].includes(m.status));
  const s = data.settings;

  // Campaigns that have meetings (the campaign filter only shows on the all-campaigns page, with more than one)
  const campaigns = [...new Map(data.meetings.filter((m) => m.campaignId).map((m) => [m.campaignId, m.campaignName || "Campaign"])).entries()];
  const q = query.trim().toLowerCase();
  const matches = (m) =>
    (campaign === "all" || m.campaignId === campaign) &&
    (!q || [m.lead?.company, m.lead?.name, m.title, m.attendeeName, m.attendeeEmail, m.campaignName].some((v) => v && v.toLowerCase().includes(q)));
  const shown = (key, list) => (view === "all" || view === key ? list.filter(matches) : []);
  const lists = { upcoming: shown("upcoming", upcoming), toConfirm: shown("toConfirm", toConfirm), offered: shown("offered", offered), past: shown("past", past) };
  const nothingShown = Object.values(lists).every((l) => l.length === 0);
  const filtering = q || view !== "all" || campaign !== "all";

  const held = past.filter((m) => m.status === "completed").length;
  const missed = past.filter((m) => m.status === "no_show").length;
  const cancelled = past.filter((m) => m.status === "cancelled").length;
  const nextUp = upcoming[0];

  const section = (title, list, hint, icon) => list.length > 0 && (
    <section className={TABLE_PANEL} aria-label={title}>
      <header className="flex items-center gap-3 border-b border-base-300 bg-base-200/60 px-5 py-3 [[data-theme=reachly-dark]_&]:bg-base-300/30">
        <IconChip icon={icon} size="sm" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold tracking-tight">
            {title} <span className="ml-1 rounded-full bg-base-300/70 px-1.5 py-px text-[11px] font-semibold tabular-nums text-base-content/70">{list.length}</span>
          </h2>
          {hint && <p className="truncate text-xs text-base-content/60">{hint}</p>}
        </div>
      </header>
      <ul className="divide-y divide-base-300">{list.map((m) => <MeetingRow key={m.id} meeting={m} onChanged={load} showCampaign={!campaignId} />)}</ul>
    </section>
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricTile label="Upcoming" value={upcoming.length} icon={CalendarCheck} sub={nextUp ? `Next: ${slotLabel(nextUp.startAt, nextUp.timezone)}` : "Nothing booked yet"} />
        <MetricTile label="How did it go?" value={toConfirm.length} icon={ClipboardCheck} sub={toConfirm.length ? "Mark held or no-show" : "All up to date"} />
        <MetricTile label="Times offered" value={offered.length} icon={CalendarClock} sub="Waiting on the client" />
        <MetricTile label="Held" value={held} icon={CheckCircle2} sub={`${missed} no-show · ${cancelled} cancelled`} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[14rem] flex-1 sm:max-w-xs">
          <span className="sr-only">Search meetings</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-base-content/40" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search company, contact or email"
            className="h-9 w-full rounded-lg border border-base-300 bg-base-100 pl-9 pr-3 text-sm outline-none transition-colors placeholder:text-base-content/40 focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200"
          />
        </label>
        <select aria-label="Show" className={`${SELECT} w-auto`} value={view} onChange={(e) => setView(e.target.value)}>
          <option value="all">All meetings</option>
          <option value="upcoming">Upcoming ({upcoming.length})</option>
          <option value="toConfirm">How did it go? ({toConfirm.length})</option>
          <option value="offered">Times offered ({offered.length})</option>
          <option value="past">Past ({past.length})</option>
        </select>
        {!campaignId && campaigns.length > 1 && (
          <select aria-label="Campaign" className={`${SELECT} w-auto max-w-[14rem]`} value={campaign} onChange={(e) => setCampaign(e.target.value)}>
            <option value="all">All campaigns</option>
            {campaigns.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        )}
        {filtering && (
          <button className="h-9 px-2 text-sm font-semibold text-base-content/60 hover:text-primary" onClick={() => { setQuery(""); setView("all"); setCampaign("all"); }}>Clear</button>
        )}
        <button
          className={`${CONTROL} ${showSettings ? CONTROL_ON : CONTROL_OFF} relative ml-auto`}
          aria-expanded={showSettings}
          title={`${s.meetingMinutes} min meetings, ${s.timezone}${s.meetingLink ? "" : ". Add a meeting link so confirmations include it"}`}
          onClick={() => setShowSettings((v) => !v)}
        >
          <Settings2 className="h-4 w-4" /> {showSettings ? "Hide settings" : "Meeting settings"}
          {!s.meetingLink && !showSettings && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-warning ring-2 ring-base-100" aria-label="No meeting link set" />}
        </button>
      </div>
      {showSettings && <MeetingSettings onSaved={load} />}

      {data.meetings.length === 0 ? (
        <div className={`flex flex-col items-center px-6 py-14 text-center ${TABLE_PANEL}`}>
          <IconChip icon={CalendarCheck} size="lg" />
          <p className="mt-4 text-lg font-bold tracking-tight">No meetings yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-base-content/70">When a lead wants to talk, the agent offers your free times and books the one they pick. It shows up here.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {nothingShown && (
            <div className={`px-6 py-10 text-center text-sm text-base-content/70 ${TABLE_PANEL}`}>No meetings match these filters.</div>
          )}
          {section("Upcoming", lists.upcoming, "Booked calls, soonest first.", CalendarCheck)}
          {section("How did it go?", lists.toConfirm, "These meetings are over: mark whether they happened and add notes.", ClipboardCheck)}
          {section("Times offered", lists.offered, "Waiting for the client to choose a time.", CalendarClock)}
          {section("Past", lists.past, null, History)}
        </div>
      )}
    </div>
  );
}
