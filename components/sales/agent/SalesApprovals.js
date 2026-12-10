"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { campaignHref } from "@/libs/sales/stages";
import { AlertTriangle, BookOpen, Building2, CalendarCheck, CalendarClock, Check, CheckCircle2, ChevronDown, Inbox, Linkedin, Loader2, Mail, MessageSquareReply, RefreshCw, Target, User, X } from "lucide-react";
import { CONTROL, CONTROL_OFF, CONTROL_ON, IconChip, TABLE_PANEL } from "@/components/ui/dashboard";
import { INTENT_LABELS } from "@/libs/sales/conversation/status";
import { salesKeys, useReloadOn, useSalesData } from "@/components/sales/salesQueries";

const ACTION_ICON = { send_email: Mail, send_invite: Linkedin, send_linkedin_message: Linkedin, send_reply: MessageSquareReply, send_follow_up: Mail };
const EMAIL_ACTIONS = ["send_email", "send_reply", "send_follow_up"];
// Inputs in the approval editor: the same height and border as the dashboard controls
const FIELD =
  "w-full rounded-lg border bg-base-100 px-3 text-sm outline-none transition-colors placeholder:text-base-content/40 focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200";
const PILL = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold";
const fitTone = (score) => (score >= 70 ? "bg-success/10 text-success" : score >= 50 ? "bg-warning/10 text-warning" : "bg-error/10 text-error");
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || "").trim());

function ApprovalCard({ item, onDone, showCampaign = true }) {
  const { message } = item;
  const [draft, setDraft] = useState({ recipient: message?.recipient || "", subject: message?.subject || "", content: message?.content || "" });
  const [saved, setSaved] = useState(message); // what the database holds (changes when regenerated)
  const [busy, setBusy] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [needsAddress, setNeedsAddress] = useState(false);
  const recipientRef = useRef(null);
  // A reply or follow-up in a LinkedIn conversation goes to their profile, not an email address
  const isEmailAction = EMAIL_ACTIONS.includes(item.action) && message?.channel !== "linkedin";
  const isConversation = message?.kind === "conversation";
  const dirty = saved && (draft.recipient !== (saved.recipient || "") || draft.subject !== (saved.subject || "") || draft.content !== (saved.content || ""));
  const missingAddress = isEmailAction && !isEmail(draft.recipient);
  // First messages can be rewritten; replies and follow-ups carry the meeting times offered, so they're edited by hand
  const canRegenerate = Boolean(message) && !isConversation && Boolean(item.lead?.id);
  const Icon = ACTION_ICON[item.action] || Mail;
  const LeadIcon = item.lead.source === "linkedin" ? User : Building2;

  const regenerate = async () => {
    setRegenerating(true);
    try {
      const res = await fetch("/api/sales/messages/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: item.lead.id, channel: saved?.channel }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not rewrite the message");
      const m = data.message;
      setSaved({ ...saved, recipient: m.recipient, subject: m.subject, content: m.content });
      // An address you typed is kept when the AI still has none
      setDraft((d) => ({ recipient: m.recipient || d.recipient, subject: m.subject || "", content: m.content || "" }));
      toast.success("Rewritten: check it, then approve");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRegenerating(false);
    }
  };

  const decide = async (decision) => {
    if (decision === "approve" && missingAddress) {
      setNeedsAddress(true);
      recipientRef.current?.focus();
      toast.error("Add the email address to send it to, then approve");
      return;
    }
    if (decision === "approve" && !draft.content.trim()) {
      toast.error("The message is empty");
      return;
    }
    setBusy(true);
    try {
      // Edits go into the message first, so what is approved is exactly what gets sent
      if (decision === "approve" && dirty) {
        // Replies and follow-ups live in the lead's thread; first emails on the Messages step
        const res = await fetch(isConversation ? `/api/sales/conversations/drafts/${message.id}` : `/api/sales/messages/${message.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(isConversation ? { toAddress: draft.recipient, subject: draft.subject, body: draft.content } : draft),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not save the message");
      }
      const res = await fetch(`/api/agents/actions/${item.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save your decision");
      toast.success(decision === "approve" ? "Approved: the agent sends it in a moment" : "Rejected: it won't be sent");
      onDone(item.id);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const name = item.lead.source === "linkedin" ? item.lead.name : item.lead.company || item.lead.name;
  const hasContext = Boolean(item.conversation?.theyWrote || item.conversation?.slots?.length || item.conversation?.plan === "confirm" || item.conversation?.passages?.length);
  const warned = item.escalations.length > 0;

  return (
    <article className={`${TABLE_PANEL} ${warned ? "border-warning/40" : ""}`}>
      <header className="flex flex-wrap items-start gap-3 border-b border-base-300 bg-base-200/60 px-5 py-3.5 [[data-theme=reachly-dark]_&]:bg-base-300/30">
        <IconChip icon={LeadIcon} />
        <div className="min-w-[12rem] flex-1">
          <h3 className="flex flex-wrap items-center gap-2 text-[15px] font-bold tracking-tight">
            <span className="truncate">{name}</span>
            <span className={`${PILL} bg-primary/[0.08] text-primary`}><Icon className="h-3 w-3" aria-hidden="true" /> {item.actionLabel}</span>
          </h3>
          {showCampaign && item.campaignId ? (
            <Link href={campaignHref(item.campaignId)} className="mt-0.5 inline-flex items-center gap-1 text-xs text-base-content/60 hover:text-primary">
              <Target className="h-3 w-3" aria-hidden="true" /> {item.campaignName}
            </Link>
          ) : null}
        </div>
        {item.fit && (
          <div className="max-w-xs text-right">
            <span className={`${PILL} ${fitTone(item.fit.score)} tabular-nums`}>Fit {item.fit.score}</span>
            {item.fit.reason && <p className="mt-1 line-clamp-2 text-xs text-base-content/60">{item.fit.reason}</p>}
          </div>
        )}
      </header>

      {warned && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-warning/20 bg-warning/[0.06] px-5 py-2">
          <AlertTriangle className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
          <span className="mr-1 text-xs font-semibold text-warning">Check before sending:</span>
          {item.escalations.map((e) => (
            <span key={e.key} className={`${PILL} border border-warning/30 bg-base-100 text-warning [[data-theme=reachly-dark]_&]:bg-base-200`}>{e.label}</span>
          ))}
        </div>
      )}

      <div className={`grid gap-5 px-5 py-4 ${hasContext ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : ""}`}>
        {hasContext && (
          <div className="min-w-0 space-y-3">
            {item.conversation?.theyWrote && (
              <div className="rounded-xl border border-base-300 bg-base-200/50 p-4 text-sm [[data-theme=reachly-dark]_&]:bg-base-300/20">
                <p className="mb-1.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-base-content/60">
                  <MessageSquareReply className="h-3.5 w-3.5" aria-hidden="true" /> They wrote
                  {item.conversation.intent && <span className={`${PILL} bg-base-300/70 text-base-content/70`}>{INTENT_LABELS[item.conversation.intent] || item.conversation.intent}</span>}
                </p>
                <p className="line-clamp-6 whitespace-pre-line leading-relaxed text-base-content/85">{item.conversation.theyWrote}</p>
              </div>
            )}
            {item.conversation?.slots?.length > 0 && (
              <p className="flex items-start gap-2 text-xs text-base-content/70"><CalendarClock className="mt-px h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" /> Offers {item.conversation.slots.length} meeting times; the meeting is listed once they pick one.</p>
            )}
            {item.conversation?.plan === "confirm" && (
              <p className="flex items-start gap-2 text-xs font-medium text-success"><CalendarCheck className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Approving books the meeting and sends a calendar invite.</p>
            )}
            {item.conversation?.passages?.length > 0 && (
              <details className="group rounded-xl border border-base-300 text-xs">
                <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 font-medium text-base-content/70 hover:text-primary">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">From your knowledge base: {item.conversation.passages.map((p) => p.title).join(", ")}</span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <ul className="space-y-1.5 border-t border-base-300 p-3">
                  {item.conversation.passages.map((p) => (
                    <li key={p.id} className="rounded-lg bg-base-200/50 p-2.5 [[data-theme=reachly-dark]_&]:bg-base-300/20"><span className="font-semibold">{p.title}</span><p className="mt-0.5 whitespace-pre-line text-base-content/70">{p.excerpt}</p></li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}

        {message ? (
          <div className="min-w-0 space-y-3">
            <div className="grid gap-x-3 gap-y-1.5 sm:grid-cols-[4.5rem_minmax(0,1fr)] sm:items-center">
              <label htmlFor={`to-${item.id}`} className="text-xs font-semibold text-base-content/60">{isEmailAction ? "To" : "LinkedIn"}</label>
              <div>
                <input
                  id={`to-${item.id}`}
                  ref={recipientRef}
                  className={`${FIELD} h-9 ${needsAddress && missingAddress ? "border-error" : "border-base-300"}`}
                  placeholder={isEmailAction ? "name@company.com" : ""}
                  aria-label={isEmailAction ? "To (email address)" : "To (LinkedIn profile)"}
                  value={draft.recipient}
                  onChange={(e) => setDraft({ ...draft, recipient: e.target.value })}
                />
                {needsAddress && missingAddress && <p className="mt-1 text-xs text-error">Type the address this email goes to</p>}
              </div>
              {isEmailAction && (
                <>
                  <label htmlFor={`subject-${item.id}`} className="text-xs font-semibold text-base-content/60">Subject</label>
                  <input id={`subject-${item.id}`} className={`${FIELD} h-9 border-base-300`} value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
                </>
              )}
            </div>
            <textarea
              aria-label="Message"
              className={`${FIELD} min-h-[10rem] resize-y border-base-300 py-2.5 leading-relaxed`}
              value={draft.content}
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
            />
          </div>
        ) : (
          <p className="text-sm text-base-content/70">{item.summary}</p>
        )}
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-base-300 px-5 py-3">
        {canRegenerate && (
          <button className={`${CONTROL} ${CONTROL_OFF} h-8 px-3 text-xs disabled:opacity-50`} disabled={busy || regenerating} onClick={regenerate} title="Ask the AI to write this message again">
            {regenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Regenerate
          </button>
        )}
        {dirty && <span className="text-xs text-base-content/50">Edited: your changes are saved when you approve</span>}
        <div className="ml-auto flex flex-wrap gap-2">
          <button className={`${CONTROL} h-8 border-base-300 bg-base-100 px-3 text-xs text-base-content/70 hover:border-error/40 hover:text-error disabled:opacity-50 [[data-theme=reachly-dark]_&]:bg-base-200`} disabled={busy || regenerating} onClick={() => decide("reject")}>
            <X className="h-3.5 w-3.5" /> Don&apos;t send
          </button>
          <button className={`${CONTROL} ${CONTROL_ON} h-8 px-3 text-xs disabled:opacity-50`} disabled={busy || regenerating} onClick={() => decide("approve")} title={missingAddress ? "Add an email address first" : ""}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} {dirty ? "Save & approve" : "Approve"}
          </button>
        </div>
      </footer>
    </article>
  );
}

/** The sales agent's requests waiting for a decision: one campaign's (`campaignId`) or every campaign's. */
export default function SalesApprovals({ onCountChange, campaignId = null, showCampaign = !campaignId, refreshKey = 0 }) {
  const [bulkBusy, setBulkBusy] = useState(false);
  const [filter, setFilter] = useState("all");

  // What waits for you, cached (docs/ai-hiring/21 §11); re-read when the campaign page asks (refreshKey)
  const [data, setData, reload, inboxQuery] = useSalesData(salesKeys.approvals(campaignId), `/api/sales/agent/inbox${campaignId ? `?campaign=${campaignId}` : ""}`);
  useReloadOn(refreshKey, reload);
  const failed = inboxQuery.isError;
  const items = useMemo(() => (data ? data.items || [] : failed ? [] : null), [data, failed]);
  const load = useCallback(() => reload().catch(() => {}), [reload]);

  // The page's tab badge follows the list (told after rendering, not while updating the list)
  useEffect(() => {
    if (items) onCountChange?.(items.length);
  }, [items, onCountChange]);

  // A decided item leaves the cached list too, so it stays gone when you come back
  const removeItem = (id) => setData((prev) => (prev ? { ...prev, items: (prev.items || []).filter((i) => i.id !== id) } : prev));

  const clean = (items || []).filter((i) => i.escalations.length === 0);
  const approveClean = async () => {
    setBulkBusy(true);
    try {
      const res = await fetch("/api/agents/actions/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: clean.map((i) => i.id), decision: "approve" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(`Approved ${data.decided}`);
      await load();
    } catch (err) {
      toast.error(err.message || "Could not approve");
    } finally {
      setBulkBusy(false);
    }
  };

  if (!items) {
    return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }
  if (!items.length) {
    return (
      <div className={`flex flex-col items-center px-6 py-12 text-center ${TABLE_PANEL}`}>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-success/10 text-success"><CheckCircle2 className="h-5 w-5" aria-hidden="true" /></span>
        <p className="mt-4 text-lg font-bold tracking-tight">Nothing waiting for you</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-base-content/70">When the agent wants to send something in Semi-auto, or something needs a look, it shows up here.</p>
      </div>
    );
  }

  const warned = items.length - clean.length;
  const shown = filter === "warned" ? items.filter((i) => i.escalations.length > 0) : filter === "clean" ? clean : items;
  const FILTERS = [
    ["all", "All", items.length],
    ["warned", "Needs a look", warned],
    ["clean", "Ready to send", clean.length],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Filter approvals" className="flex flex-wrap gap-1.5">
          {FILTERS.map(([key, label, count]) => (
            <button
              key={key}
              role="tab"
              aria-selected={filter === key}
              className={`${CONTROL} ${filter === key ? CONTROL_ON : CONTROL_OFF}`}
              onClick={() => setFilter(key)}
            >
              {label}
              <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${filter === key ? "bg-primary-content/20" : "bg-base-200 text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-300"}`}>{count}</span>
            </button>
          ))}
        </div>
        {clean.length > 0 && (
          <button className={`${CONTROL} ${CONTROL_ON} ml-auto disabled:opacity-50`} disabled={bulkBusy} onClick={approveClean}>
            {bulkBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Approve {clean.length} without warnings
          </button>
        )}
      </div>
      {shown.length === 0 ? (
        <div className={`flex items-center justify-center gap-2 px-6 py-10 text-sm text-base-content/70 ${TABLE_PANEL}`}>
          <Inbox className="h-4 w-4" aria-hidden="true" /> Nothing in this view.
        </div>
      ) : (
        shown.map((item) => <ApprovalCard key={item.id} item={item} onDone={removeItem} showCampaign={showCampaign} />)
      )}
    </div>
  );
}
