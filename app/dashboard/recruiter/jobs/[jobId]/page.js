"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, ChevronRight, Loader2, RefreshCw } from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import { Funnel, NextStep, WorkspaceTabs } from "@/components/sales/workspace/CampaignHeader";
import { AgentBanner, AgentSwitch } from "@/components/sales/workspace/CampaignAgent";
import useRefreshAfterChanges from "@/components/sales/workspace/useRefreshAfterChanges";
import useRecruiterAccess from "@/components/hiring/useRecruiterAccess";
import { HIRING_PAUSED_NOTE, HIRING_STOP, JobAgentLaunch } from "@/components/hiring/JobAgent";
import JobOverview, { ApplyLink } from "@/components/hiring/JobOverview";
import JobActivity from "@/components/hiring/JobActivity";
import JobCandidates from "@/components/hiring/JobCandidates";
import InterviewQuestionsEditor from "@/components/hiring/InterviewQuestionsEditor";
import InterviewsTable from "@/components/hiring/InterviewsTable";
import HiringDecisions from "@/components/hiring/HiringDecisions";
import PipelineBoard from "@/components/hiring/PipelineBoard";
import { rememberJob } from "@/components/hiring/JobRedirect";
import PublishPanel from "@/app/dashboard/recruiter/components/PublishPanel";
import { JOBS_PATH, JOB_STEPS, JOB_TABS, getJobTab } from "@/libs/hiring/job-tabs";

const JOB_STATUS = {
  draft: { label: "Draft", dot: "bg-slate-400" },
  published: { label: "Published", dot: "bg-emerald-500" },
  closed: { label: "Closed", dot: "bg-sky-500" },
};
const PLATFORM_CHIP = { linkedin: ["in", "LinkedIn", "bg-[#0a66c2]"], rozee: ["RZ", "Rozee.pk", "bg-emerald-600"], indeed: ["Id", "Indeed", "bg-[#2557a7]"] };

function Section({ title, hint, children }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {hint && <p className="text-xs text-base-content/60">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** One step's work. The same components the agent's work shows up in. */
function StepContent({ tab, job, onJobChanged, refreshKey }) {
  switch (tab) {
    case "post":
      return (
        <div className="space-y-5">
          <ApplyLink jobId={job.id} />
          <PublishPanel inline job={job} onClose={() => {}} onChanged={onJobChanged} />
        </div>
      );
    case "screening":
      return (
        <JobCandidates
          jobId={job.id}
          stages={["applied"]}
          actions={["screen"]}
          refreshKey={refreshKey}
          emptyText="No applications yet. Publish the post or share the apply link."
        />
      );
    case "shortlist":
      return (
        <JobCandidates
          jobId={job.id}
          stages={["shortlisted", "closed"]}
          actions={["shortlist"]}
          refreshKey={refreshKey}
          emptyText="Nobody has been shortlisted yet. Screened candidates are shortlisted with the job's settings."
        />
      );
    case "interviews":
      return (
        <div className="space-y-8">
          <InterviewQuestionsEditor jobId={job.id} />
          <Section title="Invites" hint="Shortlisted candidates and their interview invites. Open a candidate to send, resend or cancel an invite.">
            <JobCandidates jobId={job.id} stages={["shortlisted", "interview"]} refreshKey={refreshKey} emptyText="Nobody to invite yet: shortlist candidates first." />
          </Section>
          <Section title="Interviews" hint="Every AI interview for this job, with its scores. Open one for the answers, the recording and the analysis.">
            <InterviewsTable jobId={job.id} refreshKey={refreshKey} />
          </Section>
        </div>
      );
    case "decisions":
      return (
        <div className="space-y-8">
          <Section title="Waiting for your decision" hint="Interviewed candidates, evaluated and ranked. Nobody is rejected without you.">
            <HiringDecisions jobId={job.id} refreshKey={refreshKey} />
          </Section>
          <Section title="Final shortlist and decided" hint="Who made the final shortlist, who was hired and who wasn't selected.">
            <JobCandidates jobId={job.id} stages={["evaluation", "decision"]} refreshKey={refreshKey} emptyText="No interviewed candidates yet." />
          </Section>
        </div>
      );
    case "board":
      return <PipelineBoard jobId={job.id} refreshKey={refreshKey} />;
    default:
      return null;
  }
}

function JobHeader({ summary, activeTab, onSelect, onAgentChanged, onLaunchAgent }) {
  const { job } = summary;
  const status = JOB_STATUS[job.status] || JOB_STATUS.draft;
  const live = Object.entries(job.published || {}).filter(([, v]) => v);
  return (
    <div className="space-y-4">
      <nav className="flex items-center gap-1 text-xs text-base-content/55" aria-label="Breadcrumb">
        <Link href={JOBS_PATH} className="hover:text-primary">Jobs</Link>
        <ChevronRight className="h-3 w-3" />
        <span className="truncate text-base-content/80">{job.title}</span>
      </nav>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold leading-tight">{job.title}</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-base-200 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-base-content/60">
              <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} /> {status.label}
            </span>
          </div>
          {(job.location || job.employmentType || job.experienceRange) && (
            <p className="mt-1 text-sm text-base-content/65">{[job.location, job.locationType, job.employmentType, job.experienceRange && `${job.experienceRange} experience`].filter(Boolean).join(" · ")}</p>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {live.length === 0 ? (
              job.status === "published" ? (
                // Live on Raasta-AI's own apply page, not on an outside platform (yet)
                <a href={`/apply/${job.id}`} target="_blank" rel="noopener noreferrer" className="rounded-full border border-base-300 px-2 py-0.5 text-xs hover:border-primary/40">Live on the apply page only</a>
              ) : (
                <span className="rounded-full border border-dashed border-base-300 px-2 py-0.5 text-xs text-base-content/50">Not published yet</span>
              )
            ) : live.map(([p, info]) => {
              const [initials, label, color] = PLATFORM_CHIP[p] || [p, p, "bg-base-300"];
              return (
                <a key={p} href={info.url || undefined} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-base-300 py-0.5 pl-0.5 pr-2 text-xs hover:border-primary/40">
                  <span className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-bold text-white ${color}`}>{initials}</span>
                  {label}
                </a>
              );
            })}
          </div>
        </div>
        <AgentSwitch agent={summary.agent} onChanged={onAgentChanged} onLaunch={onLaunchAgent} onReview={() => onSelect("overview")} stop={HIRING_STOP} />
      </header>

      <Funnel stages={summary.funnel} activeTab={activeTab} onSelect={onSelect} />
      <NextStep next={summary.next} activeTab={activeTab} onSelect={onSelect} tabs={JOB_TABS} />
    </div>
  );
}

function Workspace({ jobId }) {
  const { ready } = useRecruiterAccess();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [summary, setSummary] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0); // overview, timeline and lists re-read
  const [dataKey, setDataKey] = useState(0); // step tabs re-mount (only when you ask, so nothing jumps while you edit)
  const seenCounts = useRef(null);

  const tab = getJobTab(searchParams.get("tab"))?.key || "overview";

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/hiring/jobs/${jobId}/summary`);
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      const json = await res.json();
      if (res.ok) setSummary(json);
    } catch {
      // keep what's on screen; the next refresh tries again
    }
  }, [jobId]);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  useEffect(() => {
    if (jobId) rememberJob(jobId);
  }, [jobId]);

  // Stay in sync: right after you change something on any tab, and every 10 s while the agent works
  // (every 30 s otherwise) for what happens elsewhere (applications arriving, interviews finishing)
  useRefreshAfterChanges(ready ? load : null);
  const agentActive = Boolean(summary?.agent?.active);
  useEffect(() => {
    if (!ready) return undefined;
    const timer = setInterval(load, agentActive ? 10000 : 30000);
    return () => clearInterval(timer);
  }, [ready, load, agentActive]);

  // While the agent works: has the job changed since this step was opened? The step is not re-read by
  // itself (that would throw away an edit in progress); a banner offers to show the changes.
  const countsKey = summary ? JSON.stringify(summary.counts) : null;
  useEffect(() => {
    if (countsKey && seenCounts.current === null) seenCounts.current = countsKey;
  }, [countsKey]);
  const changedSinceOpened = agentActive && Boolean(countsKey && seenCounts.current && countsKey !== seenCounts.current);

  const reloadAll = useCallback(() => {
    load();
    setRefreshKey((k) => k + 1);
  }, [load]);

  const showChanges = () => {
    seenCounts.current = countsKey;
    setDataKey((k) => k + 1);
    reloadAll();
  };

  const select = useCallback((next) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "overview") params.delete("tab");
    else params.set("tab", next);
    seenCounts.current = countsKey;
    router.replace(`${pathname}${params.toString() ? `?${params}` : ""}`, { scroll: false });
  }, [countsKey, pathname, router, searchParams]);

  if (notFound) {
    return (
      <div className="mx-auto max-w-lg p-10 text-center">
        <p className="text-lg font-semibold">Job not found</p>
        <p className="mt-1 text-sm text-base-content/60">It may have been deleted, or it belongs to someone else.</p>
        <Link href={JOBS_PATH} className="btn btn-primary btn-sm mt-4">All jobs</Link>
      </div>
    );
  }
  if (!ready || !summary) return <div className="flex justify-center py-20"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>;

  const { job } = summary;
  const tabInfo = getJobTab(tab);
  const stepIndex = JOB_STEPS.findIndex((s) => s.key === tab);
  const nextStep = stepIndex >= 0 ? JOB_STEPS[stepIndex + 1] : null;
  const isStep = stepIndex >= 0 || tab === "board";

  return (
    <div className="max-w-7xl space-y-5 p-4 md:p-6">
      <JobHeader
        summary={summary}
        activeTab={tab}
        onSelect={select}
        onAgentChanged={reloadAll}
        onLaunchAgent={() => setLaunching(true)}
      />

      <WorkspaceTabs activeTab={tab} badges={summary.badges} onSelect={select} tabs={JOB_TABS} label="Job steps" />

      {!summary.ownedByYou && (
        <div role="note" className="rounded-xl border border-warning/40 bg-warning/10 px-4 py-2.5 text-sm">
          This job belongs to <span className="font-semibold">{summary.owner || "another user"}</span>. As an admin you can see and work on it here.
        </div>
      )}

      {isStep && (
        <div className="space-y-3">
          <p className="max-w-3xl text-sm text-base-content/65">
            {tabInfo.step ? <span className="font-semibold text-base-content">Step {tabInfo.step}: {tabInfo.label}. </span> : <span className="font-semibold text-base-content">{tabInfo.label}. </span>}
            {tabInfo.summary}
          </p>
          <AgentBanner agent={summary.agent} onReview={() => select("overview")} onOpenActivity={() => select("activity")} noun="job" pausedNote={HIRING_PAUSED_NOTE} />
          {changedSinceOpened && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-info/30 bg-info/5 px-4 py-2 text-sm">
              <RefreshCw className="h-4 w-4 text-info" />
              <span className="flex-1">This job has moved on since you opened this step (the agent is working).</span>
              <button type="button" className="btn btn-info btn-xs" onClick={showChanges}>Show it</button>
            </div>
          )}
        </div>
      )}

      {tab === "overview" && (
        <JobOverview
          summary={summary}
          refreshKey={refreshKey}
          onChanged={reloadAll}
          onJobSaved={load}
          onLaunchAgent={() => setLaunching(true)}
          onSelect={select}
        />
      )}

      {tab === "activity" && (
        <section className="rounded-xl border border-base-300 bg-base-100 p-5 shadow-sm">
          <p className="mb-4 text-sm text-base-content/65">{tabInfo.summary}</p>
          <JobActivity jobId={job.id} refreshKey={refreshKey} live={agentActive} />
        </section>
      )}

      {isStep && (
        <div key={`${tab}-${dataKey}`}>
          {/* The lists re-read whenever the job's counts change (an invite sent, a candidate moved,
              the worker screening); they hold no unsaved edits. Editors only re-mount on "Show it". */}
          <StepContent tab={tab} job={job} onJobChanged={load} refreshKey={`${dataKey}-${countsKey}`} />
        </div>
      )}

      {stepIndex >= 0 && nextStep && (
        <div className="flex justify-end border-t border-base-300 pt-4">
          <button type="button" className="btn btn-sm btn-outline gap-1 !normal-case" onClick={() => select(nextStep.key)}>
            Next: {nextStep.step}. {nextStep.label} <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      <JobAgentLaunch
        jobId={job.id}
        config={summary.agent.config}
        open={launching}
        onClose={() => setLaunching(false)}
        onStarted={reloadAll}
      />
    </div>
  );
}

// A job's workspace: every step of the hiring pipeline for this job, its agent and its timeline
export default function JobWorkspacePage({ params }) {
  return (
    <DashboardShell title="Job" activeSection="recruiter-jobs">
      <Suspense fallback={<div className="flex justify-center py-20"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>}>
        <Workspace jobId={params.jobId} />
      </Suspense>
    </DashboardShell>
  );
}
