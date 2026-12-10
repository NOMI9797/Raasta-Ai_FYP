"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  AlertTriangle, Bot, CalendarCheck, Check, Clock, Inbox, Loader2, Mail, MailCheck, MessagesSquare, Pencil, Send, X,
} from "lucide-react";
import { salesKeys, useSalesData } from "@/components/sales/salesQueries";
import { useDialog } from "@/components/ui/DialogProvider";
import { CONTROL, CONTROL_OFF, CONTROL_ON, IconChip, SURFACE, TABLE_HEAD_ROW, TABLE_PANEL, TABLE_ROW } from "@/components/ui/dashboard";
import { OUTREACH_FILTERS, OUTREACH_STATUS } from "@/libs/sales/outreach-status";
import { campaignHref, stageHref } from "@/libs/sales/stages";

const STATUS_STYLE = {
  not_written: { label: "Not written", tone: "bg-base-200 text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300/40" },
  needs_address: { label: "Needs an address", tone: "bg-warning/10 text-warning" },
  not_approved: { label: "Draft", tone: "bg-base-200 text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300/40" },
  ready: { label: "Ready to send", tone: "bg-primary/10 text-primary" },
  failed: { label: "Failed", tone: "bg-error/10 text-error" },
  waiting: { label: "Waiting for reply", tone: "bg-info/10 text-info" },
  replied: { label: "Replied", tone: "bg-info/15 text-info" },
  meeting: { label: "Meeting booked", tone: "bg-success/10 text-success" },
  closed: { label: "Closed", tone: "bg-base-200 text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300/40" },
};
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || "").trim());
const day = (d, opts = {}) => (d ? new Date(d).toLocaleDateString([], { day: "numeric", month: "short", ...opts }) : "");

// A number tile (as on Home and Jobs)
function Stat({ icon, label, value, sub, tone = "" }) {
  return (
    <div className={`p-5 ${SURFACE}`}>
      <p className="flex items-start justify-between gap-3">
        <span className="min-w-0 truncate text-[15px] font-bold tracking-tight text-base-content">{label}</span>
        <IconChip icon={icon} size="sm" />
      </p>
      <p className={`mt-3 text-2xl font-semibold leading-none tabular-nums ${tone || "text-base-content/80"}`}>{value}</p>
      {sub && <p className="mt-2 truncate text-xs text-base-content/60">{sub}</p>}
    </div>
  );
}

/** The email address of one company, editable in place. */
function AddressCell({ row, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(row.message?.recipient || row.foundEmails[0] || "");
  const [busy, setBusy] = useState(false);
  const sent = ["waiting", "replied", "meeting", "closed"].includes(row.status);

  if (!row.message || row.message.channel !== "email") return <span className="text-xs text-base-content/60">{row.message ? "LinkedIn message" : "—"}</span>;
  if (!editing) {
    return (
      <div className="group flex items-center gap-1 min-w-0">
        <span className={`truncate text-sm ${row.message.recipient ? "" : "text-warning"}`}>{row.message.recipient || "No address yet"}</span>
        {!sent && (
          <button className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-base-content/60 opacity-70 transition-colors hover:bg-base-200 hover:text-base-content group-hover:opacity-100" title="Change the address" aria-label="Change the address" onClick={() => setEditing(true)}><Pencil className="h-3 w-3" /></button>
        )}
      </div>
    );
  }
  const save = async () => {
    if (!isEmail(value)) return toast.error("That isn't a valid email address");
    setBusy(true);
    try {
      // Keep an approved email approved when only the address changes
      const res = await fetch(`/api/sales/messages/${row.message.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient: value.trim(), ...(row.message.status === "approved" ? { status: "approved" } : {}) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save");
      setEditing(false);
      onSaved();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center gap-1">
      <input autoFocus list={`emails-${row.leadId}`} className="h-8 w-48 rounded-lg border border-base-300 bg-base-100 px-2.5 text-sm outline-none transition-colors focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200" value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
      {row.foundEmails.length > 0 && <datalist id={`emails-${row.leadId}`}>{row.foundEmails.map((e) => <option key={e} value={e} />)}</datalist>}
      <button className={`${CONTROL} ${CONTROL_ON} h-8 w-8 justify-center px-0 disabled:opacity-50`} aria-label="Save the address" disabled={busy} onClick={save}>{busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}</button>
      <button className={`${CONTROL} ${CONTROL_OFF} h-8 w-8 justify-center px-0`} aria-label="Cancel" onClick={() => setEditing(false)}><X className="h-3 w-3" /></button>
    </div>
  );
}

function NextStep({ row, campaignId, platform }) {
  const messagesHref = stageHref("messages", { campaignId, platform });
  switch (row.status) {
    case "not_written":
      return <Link href={messagesHref} className="link link-primary text-xs">Write it in Messages</Link>;
    case "needs_address":
      return <span className="text-xs text-warning">Add an email address</span>;
    case "not_approved":
      return <Link href={messagesHref} className="link link-primary text-xs">Review in Messages</Link>;
    case "failed":
      return <span className="text-xs text-error" title={row.error}>{row.error?.slice(0, 60) || "Sending failed"}</span>;
    case "waiting":
      return row.nextFollowUpAt
        ? <span className="flex items-center gap-1 text-xs text-base-content/60"><Clock className="h-3 w-3" /> Follow-up {day(row.nextFollowUpAt)}</span>
        : <span className="text-xs text-base-content/60">No more follow-ups</span>;
    case "replied":
    case "closed":
      return <Link href={campaignHref(campaignId, "conversations", { lead: row.leadId })} className="link link-primary text-xs inline-flex items-center gap-1"><MessagesSquare className="h-3 w-3" /> Open conversation</Link>;
    case "meeting":
      return (
        <Link href={campaignHref(campaignId, "meetings")} className="link link-success text-xs inline-flex items-center gap-1">
          <CalendarCheck className="h-3 w-3" />
          {row.meeting?.startAt ? new Date(row.meeting.startAt).toLocaleString("en-GB", { timeZone: row.meeting.timezone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Meeting"}
        </Link>
      );
    default:
      return null;
  }
}

/** Outreach › Indeed / Rozee.pk: every company of the campaign, sending and tracking first emails. */
export default function CompanyOutreachBoard({ campaignId, platform }) {
  const { confirm } = useDialog();
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(new Set());
  const [sending, setSending] = useState(false);

  // The outreach list, cached per campaign and platform (docs/ai-hiring/21 §11)
  const [data, , reload, outreachQuery] = useSalesData(salesKeys.outreach(campaignId, platform), `/api/sales/outreach?campaign=${campaignId}&platform=${platform}`, {
    enabled: Boolean(campaignId && platform),
  });
  const loadError = outreachQuery.error;
  useEffect(() => {
    if (loadError) toast.error(loadError.message || "Could not load outreach");
  }, [loadError]);
  const load = useCallback(() => reload().catch(() => {}), [reload]);

  useEffect(() => {
    setSelected(new Set());
  }, [campaignId, platform]);

  const companies = useMemo(() => data?.companies || [], [data]);
  const counts = useMemo(() => Object.fromEntries(OUTREACH_FILTERS.map((f) => [f.key, f.statuses ? companies.filter((c) => f.statuses.includes(c.status)).length : companies.length])), [companies]);
  const shown = useMemo(() => {
    const f = OUTREACH_FILTERS.find((x) => x.key === filter);
    return f?.statuses ? companies.filter((c) => f.statuses.includes(c.status)) : companies;
  }, [companies, filter]);
  const sendable = (c) => [OUTREACH_STATUS.READY, OUTREACH_STATUS.NOT_APPROVED, OUTREACH_STATUS.FAILED].includes(c.status) && c.message?.channel === "email" && isEmail(c.message?.recipient);
  const ready = companies.filter((c) => c.status === OUTREACH_STATUS.READY && isEmail(c.message?.recipient));

  const send = async (rows, { label }) => {
    if (!rows.length) return;
    const drafts = rows.filter((r) => r.status !== OUTREACH_STATUS.READY).length;
    const left = data.limit.left;
    const ok = await confirm({
      title: label,
      message: [
        `${rows.length} email${rows.length === 1 ? "" : "s"} will be sent now${drafts ? ` (${drafts} not approved yet: sending approves ${drafts === 1 ? "it" : "them"})` : ""}.`,
        rows.length > left ? `Only ${left} more can go today (daily limit ${data.limit.limit}); the rest stay ready for tomorrow.` : "",
        data.email?.testRecipient ? `Test mode: they all go to ${data.email.testRecipient}.` : "",
      ].filter(Boolean).join(" "),
      confirmText: "Send",
    });
    if (!ok) return;
    setSending(true);
    try {
      const res = await fetch("/api/sales/outreach/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, messageIds: rows.map((r) => r.message.id) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not send");
      const parts = [`${json.sent.length} sent`];
      if (json.deferred.length) parts.push(`${json.deferred.length} left for tomorrow (daily limit)`);
      if (json.failed.length) parts.push(`${json.failed.length} failed`);
      (json.failed.length ? toast.error : toast.success)(parts.join(" · "));
      setSelected(new Set());
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  if (!data) return <div className="flex justify-center py-16"><span className="loading loading-spinner loading-md text-primary" /></div>;

  const { stats, limit, agent, email } = data;
  const toggle = (id) => setSelected((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });
  const shownSendable = shown.filter(sendable);
  const allShownSelected = shownSendable.length > 0 && shownSendable.every((c) => selected.has(c.leadId));
  const selectedRows = companies.filter((c) => selected.has(c.leadId) && sendable(c));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <Stat icon={Send} label="Ready to send" value={stats.ready} tone={stats.ready ? "text-primary" : ""} />
        <Stat icon={Mail} label="Sent today" value={`${limit.sentToday} / ${limit.limit}`} sub={`${limit.left} left today`} />
        <Stat icon={Inbox} label="Waiting for reply" value={stats.waiting} />
        <Stat icon={MessagesSquare} label="Replied" value={stats.replied} sub={stats.sent ? `${Math.round((stats.replied / stats.sent) * 100)}% of ${stats.sent} sent` : null} />
        <Stat icon={CalendarCheck} label="Meetings" value={stats.meetings} tone={stats.meetings ? "text-success" : ""} />
      </div>

      {(email?.testRecipient || agent) && (
        <div className="space-y-2">
          {email?.testRecipient && (
            <div className="flex items-center gap-2.5 rounded-xl border border-info/30 bg-info/10 px-4 py-2.5 text-sm">
              <MailCheck className="h-4 w-4 text-info" /> <span><span className="font-semibold">Test mode:</span> every email goes to {email.testRecipient}, not to the companies.</span>
            </div>
          )}
          {agent && (
            <div className="flex items-center gap-2.5 rounded-xl border border-base-300 bg-base-100 px-4 py-2.5 text-sm text-base-content/80 [[data-theme=reachly-dark]_&]:bg-base-200">
              <Bot className="h-4 w-4 text-primary" />
              <span className="flex-1">The Sales agent is working this campaign ({agent.mode === "autopilot" ? "Auto" : "Semi-auto"}, {agent.status}). Its emails show here too; anything you send here, it won&apos;t send again.</span>
              <Link href={campaignHref(campaignId)} className={`${CONTROL} ${CONTROL_OFF} h-8 px-3 text-xs`}>Open agent</Link>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" className="flex flex-wrap gap-2">
          {OUTREACH_FILTERS.filter((f) => f.key === "all" || counts[f.key] > 0).map((f) => (
            <button
              key={f.key}
              role="tab"
              onClick={() => setFilter(f.key)}
              className={`${CONTROL} ${filter === f.key ? CONTROL_ON : CONTROL_OFF}`}
            >
              {f.label} <span className={`tabular-nums ${filter === f.key ? "opacity-80" : "text-base-content/60"}`}>{counts[f.key]}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          {selectedRows.length > 0 && (
            <button className={`${CONTROL} ${CONTROL_OFF} disabled:opacity-50`} disabled={sending} onClick={() => send(selectedRows, { label: `Send ${selectedRows.length} selected?` })}>
              <Send className="h-4 w-4" /> Send selected ({selectedRows.length})
            </button>
          )}
          <button className={`${CONTROL} ${CONTROL_ON} disabled:opacity-50`} disabled={sending || !ready.length || !limit.left} onClick={() => send(ready, { label: `Send all ${ready.length} approved emails?` })} title={!limit.left ? "Today's email limit is used up" : ""}>
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send all approved{ready.length ? ` (${ready.length})` : ""}
          </button>
        </div>
      </div>

      {companies.length === 0 ? (
        <div className={`flex flex-col items-center px-6 py-12 text-center ${SURFACE}`}>
          <IconChip icon={Mail} size="lg" />
          <p className="mt-4 text-lg font-bold tracking-tight">No companies yet</p>
          <p className="mt-1 text-sm text-base-content/70">Find companies that are hiring, research them and write their emails first.</p>
          <Link href={stageHref("find", { campaignId, platform })} className={`${CONTROL} ${CONTROL_OFF} mt-5`}>Find leads</Link>
        </div>
      ) : (
        <div className={`overflow-x-auto ${TABLE_PANEL}`}>
          <table className="table table-sm">
            <thead>
              <tr className={TABLE_HEAD_ROW}>
                <th className="w-8">
                  <input type="checkbox" className="checkbox checkbox-xs" disabled={!shownSendable.length} checked={allShownSelected}
                    onChange={() => setSelected(allShownSelected ? new Set() : new Set(shownSendable.map((c) => c.leadId)))} />
                </th>
                <th>Company</th>
                <th>Send to</th>
                <th>Subject</th>
                <th>Status</th>
                <th>Sent</th>
                <th>Next step</th>
                <th className="w-20" />
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && <tr><td colSpan={8} className="py-8 text-center text-sm text-base-content/70">Nothing here.</td></tr>}
              {shown.map((row) => {
                const style = STATUS_STYLE[row.status] || { label: row.status, tone: "bg-base-200 text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300/40" };
                return (
                  <tr key={row.leadId} className={TABLE_ROW}>
                    <td><input type="checkbox" className="checkbox checkbox-xs" disabled={!sendable(row)} checked={selected.has(row.leadId)} onChange={() => toggle(row.leadId)} /></td>
                    <td className="max-w-[14rem]">
                      <p className="truncate font-medium">{row.company}</p>
                      <p className="truncate text-xs text-base-content/60">
                        {row.jobTitle}{row.fit != null && <span className={`ml-1.5 ${row.fit >= 70 ? "text-success" : row.fit >= 50 ? "text-warning" : "text-error"}`}>· Fit {row.fit}</span>}
                      </p>
                    </td>
                    <td className="max-w-[15rem]"><AddressCell row={row} onSaved={load} /></td>
                    <td className="max-w-[16rem]"><p className="truncate text-sm text-base-content/80" title={row.message?.preview || ""}>{row.message?.subject || <span className="text-base-content/60">—</span>}</p></td>
                    <td>
                      <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${style.tone}`}>{style.label}</span>
                      {row.waitingForAgentApproval && <p className="mt-0.5 flex items-center gap-1 text-[11px] text-warning"><AlertTriangle className="h-3 w-3" /> Agent is asking you</p>}
                    </td>
                    <td className="whitespace-nowrap text-xs text-base-content/60">
                      {row.sentAt ? day(row.sentAt) : "—"}
                      {row.followUpsSent > 0 && <p className="text-[11px]">+{row.followUpsSent} follow-up{row.followUpsSent === 1 ? "" : "s"}</p>}
                    </td>
                    <td><NextStep row={row} campaignId={campaignId} platform={platform} /></td>
                    <td className="text-right">
                      {sendable(row) && (
                        <button className={`${CONTROL} ${CONTROL_ON} h-8 px-3 text-xs disabled:opacity-50`} disabled={sending || !limit.left} onClick={() => send([row], { label: `Send to ${row.company}?` })}>
                          <Send className="h-3 w-3" /> Send
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
