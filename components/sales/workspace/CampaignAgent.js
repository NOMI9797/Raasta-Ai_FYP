"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { ArrowRight, Bot, Hand, Loader2, Pause, Play, Square, X } from "lucide-react";
import { useDialog } from "@/components/ui/DialogProvider";
import LaunchSalesAgent from "@/components/sales/agent/LaunchSalesAgent";

const MODE_LABEL = { assisted: "Semi-auto", autopilot: "Auto" };
// paused_at_checkpoint: the agent stopped at a point where it needs your approval (not paused by you)
const STATUS_TEXT = { queued: "starting", running: "working", waiting: "working", paused: "paused", paused_at_checkpoint: "waiting for you" };

const SALES_STOP = {
  title: "Stop the sales agent?",
  message: "It stops for good and withdraws its requests from your approvals. Messages already sent stay sent. You can start a new run later.",
};

/** Pause, resume or stop a run (same endpoints as the agent run card); `stop` words the confirmation. */
export function useRunControl(onChanged, stop = SALES_STOP) {
  const { confirm } = useDialog();
  const [busy, setBusy] = useState(false);
  const control = async (runId, action) => {
    if (action === "cancel") {
      const ok = await confirm({
        title: stop.title,
        message: stop.message,
        confirmText: "Stop it",
        tone: "warning",
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/agents/runs/${runId}/${action}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      toast.success(action === "pause" ? "Agent paused" : action === "resume" ? "Agent resumed" : "Agent stopped");
      onChanged?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, control };
}

/**
 * The agent in a workspace header (a campaign's, or a job's): off (with Start), or its mode and state
 * with pause / resume / stop and the number of requests waiting for the user.
 */
export function AgentSwitch({ agent, onChanged, onLaunch, onReview, stop }) {
  const { busy, control } = useRunControl(onChanged, stop);
  const run = agent?.active;
  const pending = agent?.pendingApprovals || 0;

  if (!run) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-base-300 bg-base-100 py-1.5 pl-3 pr-1.5">
        <Bot className="h-4 w-4 text-base-content/40" />
        <span className="text-sm text-base-content/70">Agent <span className="font-medium text-base-content/50">off</span></span>
        <button type="button" className="btn btn-primary btn-xs gap-1" onClick={onLaunch}><Play className="h-3 w-3" /> Start agent</button>
      </div>
    );
  }

  // Only a pause you made is "paused" (and offers Resume); a checkpoint waits for your approval
  const paused = run.status === "paused";
  return (
    <div className={`flex flex-wrap items-center gap-2 rounded-xl border py-1.5 pl-3 pr-1.5 ${paused ? "border-warning/50 bg-warning/5" : "border-primary/40 bg-primary/5"}`}>
      <span className="relative flex h-2 w-2">
        {!paused && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${paused ? "bg-warning" : "bg-primary"}`} />
      </span>
      <span className="text-sm">
        <Bot className="mr-1 inline h-4 w-4 align-[-3px] text-primary" />
        Agent <span className="font-semibold">{MODE_LABEL[run.mode] || run.mode}</span>
        <span className="text-base-content/55"> · {STATUS_TEXT[run.status] || run.status}</span>
      </span>
      {pending > 0 && (
        <button type="button" className="btn btn-warning btn-xs gap-1" onClick={onReview}><Hand className="h-3 w-3" /> {pending} waiting</button>
      )}
      <span className="flex items-center gap-0.5 border-l border-base-300 pl-1.5">
        {paused ? (
          <button type="button" className="btn btn-ghost btn-xs gap-1" disabled={busy} onClick={() => control(run.id, "resume")}><Play className="h-3 w-3" /> Resume</button>
        ) : (
          <button type="button" className="btn btn-ghost btn-xs gap-1" disabled={busy} onClick={() => control(run.id, "pause")}><Pause className="h-3 w-3" /> Pause</button>
        )}
        <button type="button" className="btn btn-ghost btn-xs gap-1 text-base-content/60" disabled={busy} onClick={() => control(run.id, "cancel")}><Square className="h-3 w-3" /> Stop</button>
      </span>
    </div>
  );
}

/** Shown on every step tab while the agent works, so its work is never a surprise. */
export function AgentBanner({ agent, onReview, onOpenActivity, noun = "campaign", pausedNote = "Nothing is sent until you resume it" }) {
  const run = agent?.active;
  if (!run) return null;
  const pending = agent.pendingApprovals || 0;
  const paused = run.status === "paused";
  return (
    <div className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-2.5 text-sm ${paused ? "border-warning/40 bg-warning/5" : "border-primary/30 bg-primary/5"}`}>
      <Bot className={`h-4 w-4 shrink-0 ${paused ? "text-warning" : "text-primary"}`} />
      <p className="min-w-[14rem] flex-1 text-base-content/75">
        {paused ? (
          <>The agent is <span className="font-medium">paused</span> on this {noun}. {pausedNote}; you can keep working here by hand.</>
        ) : (
          <>The agent is working on this {noun} in <span className="font-medium">{MODE_LABEL[run.mode] || run.mode}</span> mode. What it does shows up on this page as it happens, and in the timeline.</>
        )}
      </p>
      {pending > 0 && (
        <button type="button" className="btn btn-warning btn-xs gap-1" onClick={onReview}>{pending} waiting for you <ArrowRight className="h-3 w-3" /></button>
      )}
      <button type="button" className="btn btn-ghost btn-xs" onClick={onOpenActivity}>Timeline</button>
    </div>
  );
}

/** The agent launch form in a dialog, fixed to this campaign. */
export function AgentLaunchModal({ campaignId, open, onClose, onStarted }) {
  const [info, setInfo] = useState(null);

  useEffect(() => {
    if (!open || info) return;
    fetch(`/api/sales/agent?campaign=${campaignId}`).then((r) => r.json()).then(setInfo).catch(() => setInfo({}));
  }, [open, info, campaignId]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Start the sales agent">
      <button type="button" className="absolute inset-0 cursor-default" aria-label="Close" onClick={onClose} />
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-2xl [[data-theme=reachly-dark]_&]:bg-base-200">
        <div className="flex items-center gap-3 border-b border-base-300 px-5 py-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Bot className="h-5 w-5" /></span>
          <h3
            className="flex-1 font-bold tracking-tight"
            title="It does the same steps you do here: research, scoring, writing, sending and answering replies. Its work appears in each tab and in the timeline."
          >
            Start the agent on this campaign
          </h3>
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-base-300 text-base-content/70 hover:border-primary/30 hover:text-primary"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto">
          {!info ? (
            <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
          ) : (
            <LaunchSalesAgent
              bare
              campaignId={campaignId}
              setup={info.setup}
              defaults={info.defaults}
              onCancel={onClose}
              onStarted={() => {
                onStarted?.();
                onClose();
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
