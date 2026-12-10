"use client";

import { useCallback, useRef } from "react";
import { Bot, CheckCircle2, Hand, History, Play, ShieldCheck, Square, UserPlus } from "lucide-react";
import SalesRunCard from "@/components/sales/agent/SalesRunCard";
import SalesApprovals from "@/components/sales/agent/SalesApprovals";
import { CAMPAIGN_STEPS } from "@/libs/sales/stages";
import ActivityFeed from "./ActivityFeed";
import { CONTROL, CONTROL_OFF, CONTROL_ON } from "@/components/ui/dashboard";
import { WorkspacePanel } from "@/components/ui/workspace";

// The workspace panel shared with the job workspace (components/ui/workspace.js)
export const Panel = WorkspacePanel;

/** What the agent would do, when it is off: the same steps, with sending gated by the mode. */
function AgentOff({ lastRun, onLaunch }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-base-300 bg-base-200/40 p-4 [[data-theme=reachly-dark]_&]:bg-base-300/20">
          <p className="flex items-center gap-1.5 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-primary" /> Semi-auto</p>
          <p className="mt-1 text-xs text-base-content/60">Prepares everything on its own, and asks you before anything is sent to a lead.</p>
        </div>
        <div className="rounded-xl border border-base-300 bg-base-200/40 p-4 [[data-theme=reachly-dark]_&]:bg-base-300/20">
          <p className="flex items-center gap-1.5 text-sm font-semibold"><Bot className="h-4 w-4 text-primary" /> Auto</p>
          <p className="mt-1 text-xs text-base-content/60">Also sends on its own, within your daily limits. Risky replies still come to you.</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={`${CONTROL} ${CONTROL_ON}`} onClick={onLaunch}><Play className="h-4 w-4" /> Start the agent</button>
        {lastRun && (
          <span className="text-xs text-base-content/55">
            Last run {lastRun.status === "completed" ? "finished" : "stopped"} {new Date(lastRun.completedAt || lastRun.createdAt).toLocaleDateString([], { day: "numeric", month: "short" })}.
          </span>
        )}
      </div>
    </div>
  );
}

/** The agent stopped itself (no lead fits): what happened, why, and how to carry on. */
function AgentStopped({ lastRun, onAddLeads, onLaunch }) {
  const when = new Date(lastRun.completedAt || lastRun.createdAt).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <section role="alert" className="relative overflow-hidden rounded-2xl border border-warning/40 bg-warning/[0.07] shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-warning/10">
      <span className="absolute inset-y-0 left-0 w-1 bg-warning" aria-hidden="true" />
      <div className="flex flex-wrap items-center gap-4 py-4 pl-6 pr-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/20 text-warning"><Square className="h-5 w-5" aria-hidden="true" /></span>
        <div className="min-w-[14rem] flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-warning">Agent stopped · {when}</p>
          <p className="text-base font-semibold tracking-tight">No lead fits this campaign, so the agent stopped itself</p>
          <p className="mt-0.5 text-[13px] leading-snug text-base-content/65">
            <span className="font-semibold text-base-content/80">Reason: </span>
            {lastRun.errorMessage || "Nothing to send."} Add leads that fit, then start it again.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" className={`${CONTROL} ${CONTROL_OFF} h-8 px-3 text-xs`} onClick={onAddLeads}><UserPlus className="h-3.5 w-3.5" /> Add leads</button>
          <button type="button" className={`${CONTROL} ${CONTROL_ON} h-8 px-3 text-xs`} onClick={onLaunch}><Play className="h-3.5 w-3.5" /> Start again</button>
        </div>
      </div>
    </section>
  );
}

/** How far each step has got, as a checklist that links to the step. */
function StepProgress({ counts, onSelect }) {
  const rows = {
    find: [counts.leads, counts.leads ? `${counts.leads} lead${counts.leads === 1 ? "" : "s"}` : "No leads yet"],
    research: [counts.leads && counts.researched >= counts.leads, `${counts.researched} of ${counts.leads} researched`],
    messages: [counts.leads && counts.written >= counts.leads && !counts.toApprove, `${counts.written} written${counts.toApprove ? ` · ${counts.toApprove} to approve` : ""}`],
    outreach: [counts.leads && counts.contacted >= counts.leads, `${counts.contacted} contacted${counts.ready ? ` · ${counts.ready} ready to send` : ""}`],
    conversations: [counts.contacted && !counts.needsYou, `${counts.replied} replied${counts.needsYou ? ` · ${counts.needsYou} need you` : ""}`],
    meetings: [counts.meetings > 0, `${counts.meetings} booked${counts.upcoming ? ` · ${counts.upcoming} upcoming` : ""}`],
    results: [false, "Reply rate and what worked"],
  };
  return (
    <ol className="space-y-1">
      {CAMPAIGN_STEPS.map((s) => {
        const [done, text] = rows[s.key] || [false, ""];
        return (
          <li key={s.key}>
            <button type="button" onClick={() => onSelect(s.key)} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-base-200/70">
              <span className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${done ? "bg-success/15 text-success" : "bg-base-200 text-base-content/60"}`}>
                {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : s.step}
              </span>
              <span className="w-28 shrink-0 text-sm font-medium">{s.label}</span>
              <span className="truncate text-xs text-base-content/60">{text}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Overview tab: the agent (or how to start it), what waits for you, step progress and recent activity. */
export default function CampaignOverview({ summary, stepLabels, refreshKey, onChanged, onLaunchAgent, onSelect }) {
  const { campaign, agent, counts } = summary;
  const run = agent.active;
  const pending = agent.pendingApprovals;

  // When you approve or skip a request here, the header's counts follow (only on a real change)
  const lastCount = useRef(null);
  const onCountChange = useCallback((n) => {
    if (lastCount.current !== null && lastCount.current !== n) onChanged?.();
    lastCount.current = n;
  }, [onChanged]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-6">
        {run ? (
          <SalesRunCard
            run={run}
            stepLabels={stepLabels}
            onChanged={onChanged}
            onAddLeads={() => onSelect("find")}
            onOpenApprovals={() => document.getElementById("approvals")?.scrollIntoView({ behavior: "smooth" })}
          />
        ) : agent.lastRun?.stopReason === "nothing_to_send" ? (
          <AgentStopped lastRun={agent.lastRun} onAddLeads={() => onSelect("find")} onLaunch={onLaunchAgent} />
        ) : (
          <Panel title="Agent" icon={Bot}>
            <AgentOff lastRun={agent.lastRun} onLaunch={onLaunchAgent} />
          </Panel>
        )}

        {pending > 0 && (
          <Panel id="approvals" title={`Waiting for your approval (${pending})`} icon={Hand}>
            <SalesApprovals campaignId={campaign.id} refreshKey={`${refreshKey}-${pending}`} onCountChange={onCountChange} />
          </Panel>
        )}
      </div>

      <div className="space-y-6 lg:sticky lg:top-4 lg:self-start">
        <Panel title="Campaign progress" icon={CheckCircle2}>
          <StepProgress counts={counts} onSelect={onSelect} />
        </Panel>
        <Panel title="Recent activity" icon={History} action={<button type="button" className={`${CONTROL} ${CONTROL_OFF} h-8 px-3`} onClick={() => onSelect("activity")}>All</button>}>
          <div className="-my-2 max-h-[18rem] overflow-y-auto pr-1"><ActivityFeed campaignId={campaign.id} compact limit={6} refreshKey={refreshKey} live={Boolean(run)} /></div>
        </Panel>
      </div>
    </div>
  );
}
