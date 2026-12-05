"use client";

import { useCallback, useRef } from "react";
import { Bot, CheckCircle2, Hand, History, Play, ShieldCheck } from "lucide-react";
import SalesRunCard from "@/components/sales/agent/SalesRunCard";
import SalesApprovals from "@/components/sales/agent/SalesApprovals";
import { CAMPAIGN_STEPS } from "@/libs/sales/stages";
import ActivityFeed from "./ActivityFeed";

export function Panel({ title, icon: Icon, action, children, id }) {
  return (
    <section id={id} className="scroll-mt-4 rounded-xl border border-base-300 bg-base-100 shadow-sm">
      <header className="flex items-center gap-2 border-b border-base-200 px-5 py-3">
        {Icon && <Icon className="h-4 w-4 text-base-content/50" />}
        <h2 className="flex-1 text-sm font-semibold">{title}</h2>
        {action}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

/** What the agent would do, when it is off: the same steps, with sending gated by the mode. */
function AgentOff({ lastRun, onLaunch }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-base-content/70">
        The agent runs this campaign&apos;s steps for you: it finds and researches leads, scores them, writes the messages, sends them,
        answers replies from your knowledge base and books meetings. Everything it does lands in the same tabs you use by hand.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-base-300 p-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-primary" /> Semi-auto</p>
          <p className="mt-1 text-xs text-base-content/60">Prepares everything on its own, and asks you before anything is sent to a lead.</p>
        </div>
        <div className="rounded-lg border border-base-300 p-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold"><Bot className="h-4 w-4 text-primary" /> Auto</p>
          <p className="mt-1 text-xs text-base-content/60">Also sends on its own, within your daily limits. Risky replies still come to you.</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary btn-sm gap-1" onClick={onLaunch}><Play className="h-4 w-4" /> Start the agent</button>
        {lastRun && (
          <span className="text-xs text-base-content/55">
            Last run {lastRun.status === "completed" ? "finished" : "stopped"} {new Date(lastRun.completedAt || lastRun.createdAt).toLocaleDateString([], { day: "numeric", month: "short" })}.
          </span>
        )}
      </div>
    </div>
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
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-5">
        {run ? (
          <SalesRunCard run={run} stepLabels={stepLabels} onChanged={onChanged} onOpenApprovals={() => document.getElementById("approvals")?.scrollIntoView({ behavior: "smooth" })} />
        ) : (
          <Panel title="Agent" icon={Bot}>
            <AgentOff lastRun={agent.lastRun} onLaunch={onLaunchAgent} />
          </Panel>
        )}

        {(run || pending > 0) && (
          <Panel id="approvals" title={pending ? `Waiting for you (${pending})` : "Waiting for you"} icon={Hand}>
            <SalesApprovals campaignId={campaign.id} refreshKey={`${refreshKey}-${pending}`} onCountChange={onCountChange} />
          </Panel>
        )}
      </div>

      <div className="space-y-5">
        <Panel title="Steps" icon={CheckCircle2}>
          <StepProgress counts={counts} onSelect={onSelect} />
        </Panel>
        <Panel title="Recent activity" icon={History} action={<button type="button" className="btn btn-ghost btn-xs" onClick={() => onSelect("activity")}>All</button>}>
          <ActivityFeed campaignId={campaign.id} compact refreshKey={refreshKey} live={Boolean(run)} />
        </Panel>
      </div>
    </div>
  );
}
