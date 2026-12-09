"use client";

import { useCallback, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Bot, Check, CheckCircle2, Copy, Hand, History, Link2, Play, ShieldCheck } from "lucide-react";
import { CONTROL, CONTROL_ON } from "@/components/ui/dashboard";
import { JobPanel as Panel } from "./JobWorkspaceParts";
import JobHiringSettings from "@/app/dashboard/recruiter/components/JobHiringSettings";
import { JOB_STEPS } from "@/libs/hiring/job-tabs";
import AgentRunCard from "./AgentRunCard";
import HiringDecisions from "./HiringDecisions";
import JobActivity from "./JobActivity";

const PLATFORM_NAMES = { linkedin: "LinkedIn", rozee: "Rozee.pk", indeed: "Indeed" };

/** What the agent would do, when it is off: the same steps, with anything that affects a candidate gated by the mode. */
function AgentOff({ lastRun, onLaunch }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-base-content/70">
        The agent runs this job&apos;s steps for you: it writes and publishes the post, screens every application, shortlists, prepares the interview questions,
        sends the invites and prepares the final decisions. Everything it does lands in the same tabs you use by hand.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-base-300 bg-base-200/40 p-4 [[data-theme=reachly-dark]_&]:bg-base-300/20">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-primary" /> Semi-auto
          </p>
          <p className="mt-1 text-xs text-base-content/60">Prepares everything, and asks you before publishing, shortlisting or inviting anyone.</p>
        </div>
        <div className="rounded-xl border border-base-300 bg-base-200/40 p-4 [[data-theme=reachly-dark]_&]:bg-base-300/20">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <Bot className="h-4 w-4 text-primary" /> Auto
          </p>
          <p className="mt-1 text-xs text-base-content/60">
            Also publishes, shortlists and invites on its own. Rejections and final decisions always come to you.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={`${CONTROL} ${CONTROL_ON}`} onClick={onLaunch}>
          <Play className="h-4 w-4" /> Start the agent
        </button>
        {lastRun && (
          <span className="text-xs text-base-content/55">
            Last run {lastRun.status === "completed" ? "finished" : "stopped"}{" "}
            {new Date(lastRun.completedAt || lastRun.createdAt).toLocaleDateString([], { day: "numeric", month: "short" })}.
          </span>
        )}
      </div>
    </div>
  );
}

/** How far each step has got, as a checklist that links to the step. */
function StepProgress({ counts, published, jobStatus, onSelect }) {
  const live = Object.entries(published || {})
    .filter(([, v]) => v)
    .map(([k]) => PLATFORM_NAMES[k] || k);
  const rows = {
    post: [
      live.length > 0 || jobStatus === "published",
      live.length ? `Live on ${live.join(", ")}` : jobStatus === "published" ? "Live on the apply page" : "Not published yet",
    ],
    screening: [
      counts.applied > 0 && counts.toScreen === 0 && counts.screeningQueued === 0,
      counts.applied ? `${counts.screened} of ${counts.applied} screened${counts.toScreen ? ` · ${counts.toScreen} to screen` : ""}` : "No applications yet",
    ],
    shortlist: [
      counts.shortlisted > 0 && counts.toShortlist === 0,
      `${counts.shortlisted} shortlisted${counts.toShortlist ? ` · ${counts.toShortlist} to decide` : ""}`,
    ],
    interviews: [
      counts.interviewed > 0 && counts.toInvite === 0 && counts.interviewing === 0,
      `${counts.invited} invited · ${counts.interviewed} interviewed${counts.questions ? "" : " · no questions yet"}`,
    ],
    decisions: [
      counts.final > 0 && counts.toDecide === 0,
      `${counts.final} on the final shortlist${counts.toDecide ? ` · ${counts.toDecide} to decide` : ""}${counts.hired ? ` · ${counts.hired} hired` : ""}`,
    ],
  };
  return (
    <ol className="space-y-1">
      {JOB_STEPS.map((s) => {
        const [done, text] = rows[s.key] || [false, ""];
        return (
          <li key={s.key}>
            <button
              type="button"
              onClick={() => onSelect(s.key)}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-base-200/70"
            >
              <span
                className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${done ? "bg-success/15 text-success" : "bg-base-200 text-base-content/60"}`}
              >
                {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : s.step}
              </span>
              <span className="w-28 shrink-0 text-sm font-medium">{s.label}</span>
              <span className="truncate text-xs text-base-content/70">{text}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** The public apply link, to share anywhere. */
export function ApplyLink({ jobId }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? `${window.location.origin}/apply/${jobId}` : `/apply/${jobId}`;
  const copy = () => {
    navigator.clipboard.writeText(url);
    setCopied(true);
    toast.success("Apply link copied");
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-base-300 bg-base-100 p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-primary">
        <Link2 className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold tracking-tight">Public apply link</p>
        <code className="block truncate text-xs text-base-content/70">{url}</code>
      </div>
      <button type="button" className={`${CONTROL} ${CONTROL_ON} h-8 px-3`} onClick={copy}>
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

/**
 * A job's overview: its agent (or how to start one), what waits for the person, the job's settings,
 * how far each step has got and the latest activity.
 */
export default function JobOverview({ summary, refreshKey, onChanged, onJobSaved, onLaunchAgent, onSelect }) {
  const { job, agent, counts } = summary;
  const run = agent.active;
  const pending = agent.pendingApprovals;

  // When you decide something here, the header's counts follow (only on a real change)
  const lastCount = useRef(null);
  const onCountChange = useCallback(
    (n) => {
      if (lastCount.current !== null && lastCount.current !== n) onChanged?.();
      lastCount.current = n;
    },
    [onChanged],
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-6">
        {/* A running agent leads; otherwise what waits for you comes first and the agent offer after it */}
        {run && <AgentRunCard run={run} onReview={() => document.getElementById("approvals")?.scrollIntoView({ behavior: "smooth" })} />}

        <Panel id="approvals" title={pending ? `Waiting for you (${pending})` : "Waiting for you"} icon={Hand}>
          <HiringDecisions jobId={job.id} refreshKey={`${refreshKey}-${pending}`} onCountChange={onCountChange} />
        </Panel>

        {!run && (
          <Panel title="Agent" icon={Bot}>
            <AgentOff lastRun={agent.lastRun} onLaunch={onLaunchAgent} />
          </Panel>
        )}

        {/* The shortlist threshold, interview settings and what happens on its own; the agent uses the same */}
        <JobHiringSettings job={job} onSaved={onJobSaved} />
      </div>

      <div className="space-y-6">
        <ApplyLink jobId={job.id} />
        <Panel title="Steps" icon={CheckCircle2}>
          <StepProgress counts={counts} published={job.published} jobStatus={job.status} onSelect={onSelect} />
        </Panel>
        <Panel
          title="Recent activity"
          icon={History}
          action={
            <button
              type="button"
              className="rounded-md px-2 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/[0.06]"
              onClick={() => onSelect("activity")}
            >
              All
            </button>
          }
        >
          <JobActivity jobId={job.id} compact refreshKey={refreshKey} live={Boolean(run)} />
        </Panel>
      </div>
    </div>
  );
}
