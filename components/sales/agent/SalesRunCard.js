"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  Activity, AlertTriangle, ArrowRight, Ban, Bot, CalendarCheck, CheckCircle2, ChevronDown, Circle, Clock, Eye, Hand, Loader2,
  Linkedin, MessagesSquare, Pause, Play, Square, UserPlus, Users, XCircle,
} from "lucide-react";
import { CONTROL, CONTROL_OFF, CONTROL_ON } from "@/components/ui/dashboard";
import { agentStuck, stuckReason } from "@/libs/sales/campaign-summary";
import { useDialog } from "@/components/ui/DialogProvider";
import { campaignHref } from "@/libs/sales/stages";

const MODE_LABEL = { assisted: "Semi-auto", autopilot: "Auto" };
const RUN_STATUS = {
  queued: { label: "Starting", dot: "bg-base-content/40", text: "text-base-content/70" },
  running: { label: "Working", dot: "bg-info animate-pulse", text: "text-info" },
  waiting: { label: "Active", dot: "bg-success", text: "text-success" },
  paused: { label: "Paused", dot: "bg-warning", text: "text-warning" },
  completed: { label: "Finished", dot: "bg-success", text: "text-success" },
  failed: { label: "Stopped (error)", dot: "bg-error", text: "text-error" },
  cancelled: { label: "Stopped", dot: "bg-base-content/40", text: "text-base-content/60" },
};
const ACTIVE = ["queued", "running", "waiting", "paused", "paused_at_checkpoint"];

const ACTION_ICON = {
  executed: <CheckCircle2 className="h-3.5 w-3.5 text-success shrink-0 mt-0.5" />,
  approved: <Clock className="h-3.5 w-3.5 text-info shrink-0 mt-0.5" />,
  pending: <Hand className="h-3.5 w-3.5 text-warning shrink-0 mt-0.5" />,
  rejected: <XCircle className="h-3.5 w-3.5 text-base-content/40 shrink-0 mt-0.5" />,
  failed: <AlertTriangle className="h-3.5 w-3.5 text-error shrink-0 mt-0.5" />,
  superseded: <Circle className="h-3.5 w-3.5 opacity-30 shrink-0 mt-0.5" />,
};

/** One line saying what the agent is doing. */
export function activityLine(run) {
  const r = run.results || {};
  const c = r.counts || {};
  const conv = r.conversations || {};
  if (run.status === "failed") return run.errorMessage || "Stopped after an error.";
  if (run.status === "cancelled") return run.errorMessage || "Stopped.";
  if (run.status === "completed") {
    return `Finished: ${c.done || 0} contacted, ${c.skipped || 0} skipped${conv.meetings ? `, ${conv.meetings} meeting${conv.meetings === 1 ? "" : "s"} booked` : ""}.`;
  }
  if (run.status === "paused") return "Paused. Nothing is sent or answered until you resume.";
  if (run.status === "queued") return "Starting…";
  const parts = [];
  const preparing = (c.research || 0) + (c.score || 0) + (c.write || 0);
  if (preparing) parts.push(`preparing ${preparing} lead${preparing === 1 ? "" : "s"}`);
  if (c.awaiting_acceptance) parts.push(`waiting for ${c.awaiting_acceptance} to accept on LinkedIn`);
  if (r.deferred) parts.push(`${r.deferred} waiting for tomorrow's email limit`);
  if (conv.open) parts.push(`watching ${conv.open} conversation${conv.open === 1 ? "" : "s"} for replies`);
  if (parts.length) return `${parts.join(" · ").replace(/^./, (s) => s.toUpperCase())}.`;
  return r.allDoneAt
    ? `Every lead contacted (${c.done || 0}). Answering replies and sending follow-ups until you stop it.`
    : `${c.done || 0} contacted so far. Watching for new work.`;
}

// ─── Pieces ───

const leadTotal = (c) => Object.values(c || {}).reduce((n, v) => n + (Number(v) || 0), 0);

// The status box: a calm card while the agent works, a tinted, outlined one when it needs the person
const TONE = {
  working: { box: "border-base-300 bg-base-100 [[data-theme=reachly-dark]_&]:bg-base-200", bar: "bg-info", chip: "bg-info/10 text-info", label: "Working", labelTone: "text-info" },
  you: { box: "border-warning/40 bg-warning/[0.07] [[data-theme=reachly-dark]_&]:bg-warning/10", bar: "bg-warning", chip: "bg-warning/20 text-warning", label: "Needs you", labelTone: "text-warning" },
  alert: { box: "border-warning/40 bg-warning/[0.07] [[data-theme=reachly-dark]_&]:bg-warning/10", bar: "bg-warning", chip: "bg-warning/20 text-warning", label: "Needs you", labelTone: "text-warning" },
  idle: { box: "border-base-300 bg-base-100 [[data-theme=reachly-dark]_&]:bg-base-200", bar: "bg-base-content/25", chip: "bg-base-200 text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-300", label: "Waiting", labelTone: "text-base-content/55" },
  good: { box: "border-success/30 bg-success/[0.05]", bar: "bg-success", chip: "bg-success/15 text-success", label: "Done", labelTone: "text-success" },
  error: { box: "border-error/40 bg-error/[0.06]", bar: "bg-error", chip: "bg-error/15 text-error", label: "Problem", labelTone: "text-error" },
};

/**
 * Where the run stands, in plain words: a headline, why, and the one thing to do about it.
 * `action` is one of: review | add_leads | log | resume | null.
 */
export function situation(run) {
  const r = run.results || {};
  const c = r.counts || {};
  const conv = r.conversations || {};
  const total = leadTotal(c);
  const pending = r.pendingApprovals || 0;
  const minFit = run.config?.minFitScore ?? 50;
  const preparing = (c.research || 0) + (c.score || 0) + (c.write || 0);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  if (run.status === "failed") return { tone: "error", icon: AlertTriangle, title: "Stopped after an error", detail: run.errorMessage || "Start it again from the campaign when the problem is fixed.", action: "log" };
  if (run.status === "cancelled") return { tone: "idle", icon: Square, title: "Stopped", detail: run.errorMessage || "You stopped this run." };
  if (run.status === "completed" && r.stopReason === "nothing_to_send") return { tone: "alert", icon: Square, title: "Agent stopped: nothing to send", detail: run.errorMessage || "No lead fitted the campaign.", action: "add_leads", secondary: "log" };
  if (run.status === "completed") return { tone: "good", icon: CheckCircle2, title: "Finished", detail: activityLine(run) };
  if (run.status === "paused") return { tone: "you", icon: Pause, title: "Paused by you", detail: "Nothing is researched, sent or answered until you resume.", action: "resume" };
  if (run.status === "queued") return { tone: "working", icon: Loader2, spin: true, title: "Starting…", detail: "The agent picks up this campaign in a moment." };
  if (pending > 0) return { tone: "you", icon: Hand, title: `${plural(pending, "message needs", "messages need")} your approval`, detail: "Nothing is sent until you approve it. Read it, edit it if you like, then approve or skip.", action: "review" };
  if (preparing > 0) return { tone: "working", icon: Loader2, spin: true, title: `Working on ${plural(preparing, "lead", "leads")}`, detail: "Reading profiles and posts, scoring the fit and writing a message for each." };
  if (c.awaiting_acceptance) return { tone: "working", icon: Clock, title: `Waiting for ${plural(c.awaiting_acceptance, "person", "people")} to accept your invite`, detail: "The message goes out as soon as they accept on LinkedIn. Use “Check LinkedIn now” to look sooner." };
  if (total === 0) return { tone: "idle", icon: Users, title: "Waiting for leads", detail: "This campaign has no leads yet. Add people in Find leads and the agent takes them from there.", action: "add_leads" };
  const stuck = agentStuck(r, minFit);
  if (stuck) {
    return { tone: "alert", icon: Ban, title: "Nothing to send", detail: `${stuckReason(stuck)}, so no message was written. Add leads that match the campaign, and the agent continues by itself.`, action: "add_leads", secondary: "log" };
  }
  if (conv.open) return { tone: "working", icon: MessagesSquare, title: `Watching ${plural(conv.open, "conversation", "conversations")} for replies`, detail: "Replies are answered from your knowledge base; anything unusual comes to you." };
  if (r.deferred) return { tone: "working", icon: Clock, title: `${r.deferred} waiting for tomorrow's email limit`, detail: "They are sent when the daily limit resets." };
  if (r.allDoneAt) return { tone: "good", icon: CheckCircle2, title: "Every lead contacted", detail: `${plural(c.done || 0, "lead", "leads")} contacted. It keeps answering replies and sending follow-ups until you stop it.` };
  return { tone: "working", icon: Eye, title: "Watching for new work", detail: activityLine(run) };
}

function StatusPill({ status }) {
  const s = RUN_STATUS[status] || { label: status, dot: "bg-base-content/40", text: "" };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${s.text}`}>
      <span className={`h-2 w-2 rounded-full ${s.dot}`} /> {s.label}
    </span>
  );
}

function ModePill({ mode }) {
  return <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">{MODE_LABEL[mode] || mode}</span>;
}

const SEGMENT = {
  completed: "bg-success",
  running: "bg-info",
  waiting: "bg-info/50",
  awaiting_approval: "bg-warning",
  pending: "bg-base-300",
  skipped: "bg-base-300/60",
};

// What each step did, in words a new user follows (counts come from the run)
function stepNote(step, run) {
  const o = step.output || {};
  const c = run.results?.counts || {};
  const conv = run.results?.conversations || {};
  const total = leadTotal(c);
  switch (step.stepKey) {
    case "find_leads": return step.status === "skipped" ? "Added by you" : `${o.leads ?? total} found`;
    case "research": return o.left ? `${o.left} to read` : total ? `${total} read` : "—";
    case "score": {
      if (o.left) return `${o.left} to score`;
      const passed = Math.max(0, total - (c.skipped || 0) - (c.research || 0) - (c.score || 0));
      return `${passed} passed${c.skipped ? ` · ${c.skipped} too low` : ""}`;
    }
    case "write_messages": return o.left ? `${o.left} to write` : o.noContact ? `${o.noContact} no contact` : null;
    case "approvals": return o.pending ? `${o.pending} waiting for you` : "None waiting";
    case "outreach": return o.sent ? `${o.sent} sent` : o.queued ? `${o.queued} queued` : `${c.done || 0} sent`;
    case "follow_up": return `${conv.replied || 0} replied`;
    default: return null;
  }
}

// One equal column per step: a coloured segment, the name, what it did. The current step is marked.
function Stepper({ steps, labels, run }) {
  if (!steps?.length) return null;
  const live = ACTIVE.includes(run.status) && run.status !== "paused";
  return (
    <ol className="grid gap-x-1.5 gap-y-0" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map((step, i) => {
        const now = live && run.currentStep === step.stepKey;
        const note = stepNote(step, run);
        const label = labels?.[step.stepKey] || step.stepKey;
        const muted = ["pending", "skipped"].includes(step.status) && !now;
        return (
          <li key={step.stepKey} className="min-w-0" title={`${i + 1}. ${label}${note ? ` · ${note}` : ""}`} aria-current={now ? "step" : undefined}>
            <span className={`block h-1.5 rounded-full ${now ? "bg-primary" : SEGMENT[step.status] || SEGMENT.pending}`} />
            <p className={`mt-2 flex items-center gap-1 truncate text-xs font-semibold ${now ? "text-primary" : muted ? "text-base-content/45" : "text-base-content/80"}`}>
              {now && <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-primary" />}
              <span className="truncate">{label}</span>
            </p>
            <p className={`truncate text-[11px] ${now ? "font-medium text-primary/80" : "text-base-content/50"}`}>{now ? "Now" : note || "—"}</p>
          </li>
        );
      })}
    </ol>
  );
}

function Stat({ label, value, tone = "", hint }) {
  return (
    <div className="flex items-baseline gap-1.5" title={hint || ""}>
      <span className={`text-sm font-semibold tabular-nums text-base-content/85 ${tone}`}>{value}</span>
      <span className="text-xs text-base-content/55">{label}</span>
    </div>
  );
}

// What the agent did, as its own section: newest first, refreshed every few seconds while it works.
// Lines that arrive while you watch slide in and stay highlighted for a moment.
function LiveActivity({ log, live, runId }) {
  const seen = useRef(null);
  const [fresh, setFresh] = useState(() => new Set());
  useEffect(() => {
    if (!log) return undefined;
    const ids = log.map((a) => a.id);
    if (seen.current) {
      const added = ids.filter((id) => !seen.current.has(id));
      if (added.length) {
        setFresh(new Set(added));
        const t = setTimeout(() => setFresh(new Set()), 4000);
        seen.current = new Set(ids);
        return () => clearTimeout(t);
      }
    }
    seen.current = new Set(ids);
    return undefined;
  }, [log]);

  return (
    <section id={`agent-log-${runId}`} className="scroll-mt-4 overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200">
      <header className="flex items-center gap-3 border-b border-base-300 bg-base-200/60 px-5 py-3 [[data-theme=reachly-dark]_&]:bg-base-300/30">
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/[0.08] text-primary"><Activity className="h-4 w-4" aria-hidden="true" /></span>
        <h3 className="flex-1 text-sm font-bold tracking-tight">What the agent did</h3>
        {live ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success/60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-success" /></span>
            Live
          </span>
        ) : log ? (
          <span className="text-xs text-base-content/50">{log.length} {log.length === 1 ? "entry" : "entries"}</span>
        ) : null}
      </header>
      <ul className="max-h-[22rem] divide-y divide-base-300 overflow-y-auto" aria-live="polite">
        {!log ? (
          <li className="p-4 text-center"><Loader2 className="inline h-4 w-4 animate-spin text-base-content/40" /></li>
        ) : log.length === 0 ? (
          <li className="px-5 py-4 text-sm text-base-content/50">Nothing yet. Each thing the agent does appears here as it happens.</li>
        ) : (
          log.map((a) => (
            <li key={a.id} className={`flex gap-3 px-5 py-2.5 transition-colors duration-1000 ${fresh.has(a.id) ? "animate-[fadeIn_.4s_ease-out] bg-primary/[0.07]" : ""}`}>
              {ACTION_ICON[a.status] || ACTION_ICON.superseded}
              <span className="min-w-0 flex-1 text-[13px] leading-snug">
                {a.summary}
                {a.decidedBy && a.decidedBy !== "agent" && a.status !== "pending" && <span className="text-base-content/50"> · {a.status} by you</span>}
              </span>
              <time className="whitespace-nowrap pt-px text-xs tabular-nums text-base-content/45">{new Date(a.executedAt || a.createdAt).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
            </li>
          ))
        )}
      </ul>
    </section>
  );
}

// ─── Card ───

/**
 * One sales agent run. `compact` shows a one-line row (earlier runs) that expands to the full card.
 */
export default function SalesRunCard({ run, stepLabels, onChanged, onOpenApprovals, onAddLeads, compact = false }) {
  const { confirm } = useDialog();
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState(null);
  const [showLog, setShowLog] = useState(!compact);
  const [expanded, setExpanded] = useState(!compact);
  const r = run.results || {};
  const counts = r.counts || {};
  const conv = r.conversations || {};
  const active = ACTIVE.includes(run.status);

  const control = async (action) => {
    if (action === "cancel") {
      const ok = await confirm({
        title: "Stop the sales agent?",
        message: "It stops for good and withdraws its requests from your approvals. Messages already sent stay sent.",
        confirmText: "Stop it",
        tone: "warning",
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/agents/runs/${run.id}/${action}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      onChanged?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };


  // Accepted invites and LinkedIn replies are checked on the agent's next tick, at once
  const [checking, setChecking] = useState(false);
  const checkLinkedIn = async () => {
    setChecking(true);
    try {
      const res = await fetch(`/api/agents/runs/${run.id}/check-linkedin`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not check LinkedIn");
      toast.success("Checking LinkedIn: new connections and replies show in the activity log in a minute");
      onChanged?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setChecking(false);
    }
  };

  // The log follows the agent while it works (it used to be read once, when opened)
  useEffect(() => {
    if (!showLog) return undefined;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/agents/runs/${run.id}`);
        const data = await res.json();
        if (!cancelled && res.ok) setLog(data.actions || []);
      } catch {
        // keep the last log; the next refresh tries again
      }
    };
    load();
    const timer = active ? setInterval(load, 5000) : null;
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [showLog, run.id, active]);

  const started = run.startedAt || run.createdAt;
  const startedText = started ? new Date(started).toLocaleDateString([], { day: "numeric", month: "short" }) : null;

  if (!expanded) {
    return (
      <button type="button" onClick={() => { setExpanded(true); setShowLog(true); }} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-base-300 bg-base-100 px-4 py-3 text-left transition-colors hover:border-primary/40">
        <span className="min-w-[12rem] flex-1 font-medium">{run.campaignName || "Campaign removed"}</span>
        <ModePill mode={run.mode} />
        <StatusPill status={run.status} />
        <span className="text-xs tabular-nums text-base-content/60">{counts.done || 0} contacted · {conv.replied || 0} replied · {conv.meetings || 0} meetings</span>
        {startedText && <span className="text-xs text-base-content/40">{startedText}</span>}
        <ChevronDown className="h-4 w-4 text-base-content/40" />
      </button>
    );
  }

  const sit = situation(run);
  const tone = TONE[sit.tone] || TONE.idle;
  const SitIcon = sit.icon;
  const total = leadTotal(counts);
  const BTN = `${CONTROL} h-8 px-3 text-xs disabled:opacity-50`;
  const actionButton = (kind, primary) => {
    const cls = `${BTN} ${primary ? CONTROL_ON : CONTROL_OFF}`;
    if (kind === "review") return <button key={kind} type="button" className={cls} onClick={onOpenApprovals}>Review <ArrowRight className="h-3.5 w-3.5" /></button>;
    if (kind === "add_leads" && onAddLeads) return <button key={kind} type="button" className={cls} onClick={onAddLeads}><UserPlus className="h-3.5 w-3.5" /> Add leads</button>;
    if (kind === "resume") return <button key={kind} type="button" className={cls} disabled={busy} onClick={() => control("resume")}><Play className="h-3.5 w-3.5" /> Resume</button>;
    if (kind === "log") return <button key={kind} type="button" className={cls} onClick={() => { setShowLog(true); setTimeout(() => document.getElementById(`agent-log-${run.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); }}><Eye className="h-3.5 w-3.5" /> See why</button>;
    return null;
  };

  return (
    <div className="space-y-4">
      {/* What is happening, on its own: highlighted when it needs the person */}
      <section className={`relative overflow-hidden rounded-2xl border shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${tone.box}`} role={["you", "alert", "error"].includes(sit.tone) ? "alert" : "status"} aria-live="polite">
        <span className={`absolute inset-y-0 left-0 w-1 ${tone.bar}`} aria-hidden="true" />
        <div className="flex flex-wrap items-center gap-4 py-4 pl-6 pr-5">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone.chip}`}>
            <SitIcon className={`h-5 w-5 ${sit.spin ? "animate-spin" : ""}`} aria-hidden="true" />
          </span>
          <div className="min-w-[14rem] flex-1">
            <p className={`text-[11px] font-bold uppercase tracking-wider ${tone.labelTone}`}>{tone.label}</p>
            <p className="text-base font-semibold tracking-tight">{sit.title}</p>
            <p className="mt-0.5 text-[13px] leading-snug text-base-content/65">{sit.detail}</p>
          </div>
          {(sit.action || sit.secondary) && (
            <div className="flex shrink-0 items-center gap-2">
              {sit.secondary && actionButton(sit.secondary, false)}
              {sit.action && actionButton(sit.action, true)}
            </div>
          )}
        </div>
      </section>

    <article className="overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200">
      <header className="flex flex-wrap items-center gap-3 border-b border-base-300 bg-base-200/60 px-5 py-3 [[data-theme=reachly-dark]_&]:bg-base-300/30">
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/[0.08] text-primary"><Bot className="h-4 w-4" aria-hidden="true" /></span>
        <div className="min-w-[10rem] flex-1">
          <h3 className="text-sm font-bold tracking-tight">Sales agent</h3>
          {startedText && <p className="text-[11px] text-base-content/55">Started {startedText}</p>}
        </div>
        <ModePill mode={run.mode} />
        <StatusPill status={run.status} />
        {active ? (
          <div className="flex items-center gap-1.5 border-l border-base-300 pl-3">
            {run.status === "paused" ? (
              <button className={`${BTN} ${CONTROL_ON}`} disabled={busy} onClick={() => control("resume")}><Play className="h-3.5 w-3.5" /> Resume</button>
            ) : (
              <button className={`${BTN} ${CONTROL_OFF}`} disabled={busy} onClick={() => control("pause")}><Pause className="h-3.5 w-3.5" /> Pause</button>
            )}
            <button className={`${BTN} border-base-300 bg-base-100 text-base-content/70 hover:border-error/40 hover:text-error [[data-theme=reachly-dark]_&]:bg-base-200`} disabled={busy} onClick={() => control("cancel")}><Square className="h-3.5 w-3.5" /> Stop</button>
          </div>
        ) : compact ? (
          <button className={`${BTN} ${CONTROL_OFF}`} title="Collapse" onClick={() => setExpanded(false)}><ChevronDown className="h-4 w-4 rotate-180" /></button>
        ) : null}
      </header>

      <section className="px-5 py-4">
        <Stepper steps={run.steps} labels={stepLabels} run={run} />
        {counts.needs_contact > 0 && (
          <p className="mt-3 flex items-start gap-1.5 text-xs text-base-content/60">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
            {counts.needs_contact} {counts.needs_contact === 1 ? "company has" : "companies have"} no email or LinkedIn contact: nothing was written.
            <Link href={campaignHref(run.campaignId, "messages", { view: "no_contact" })} className="font-semibold text-primary hover:underline">Move them to Email or LinkedIn</Link>
          </p>
        )}
        {counts.blocked > 0 && r.blocked && (
          <p className="mt-3 flex items-start gap-1.5 text-xs text-base-content/60"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-error" /> {counts.blocked} blocked: {r.blocked}</p>
        )}
      </section>

      <footer className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-base-300 bg-base-200/40 px-5 py-2.5 [[data-theme=reachly-dark]_&]:bg-base-300/10">
        <Stat label={total === 1 ? "lead" : "leads"} value={total} />
        <Stat label="skipped" value={counts.skipped || 0} tone={counts.skipped ? "!text-warning" : ""} hint="Scored below the minimum fit, or no company name" />
        <Stat label="contacted" value={counts.done || 0} />
        <Stat label="replied" value={`${conv.replied || 0}${conv.total ? ` / ${conv.total}` : ""}`} />
        <Stat label={conv.meetings === 1 ? "meeting" : "meetings"} value={conv.meetings || 0} tone={conv.meetings ? "!text-success" : ""} />
        <span className="flex-1" />
        {active && run.status !== "paused" && run.config?.accountId && (
          <button type="button" className={`${BTN} ${CONTROL_OFF}`} disabled={checking} onClick={checkLinkedIn} title="Check accepted invites and new LinkedIn replies now">
            {checking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Linkedin className="h-3.5 w-3.5" />} Check LinkedIn now
          </button>
        )}
        {conv.total > 0 && (
          <Link href={campaignHref(run.campaignId, "conversations")} className={`${BTN} ${CONTROL_OFF}`}><MessagesSquare className="h-3.5 w-3.5" /> Conversations</Link>
        )}
        {conv.meetings > 0 && (
          <Link href={campaignHref(run.campaignId, "meetings")} className={`${BTN} ${CONTROL_OFF}`}><CalendarCheck className="h-3.5 w-3.5" /> Meetings</Link>
        )}
      </footer>
    </article>

      {showLog && <LiveActivity log={log} live={active && run.status !== "paused"} runId={run.id} />}
    </div>
  );
}
