"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Info, Loader2, MapPin, RefreshCw } from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import { usePageCrumb } from "@/components/layout/PageCrumbs";
import { CONTROL, CONTROL_OFF, CONTROL_ON } from "@/components/ui/dashboard";
import { JobFunnel, JobTabs } from "@/components/hiring/JobWorkspaceParts";
import { AgentBanner, AgentSwitch } from "@/components/sales/workspace/CampaignAgent";
import useRefreshAfterChanges from "@/components/sales/workspace/useRefreshAfterChanges";
import useRecruiterAccess from "@/components/hiring/useRecruiterAccess";
import { HIRING_PAUSED_NOTE, HIRING_STOP, JobAgentLaunch } from "@/components/hiring/JobAgent";
import JobOverview, { ApplyLink } from "@/components/hiring/JobOverview";
import JobActivity from "@/components/hiring/JobActivity";
import JobCandidates from "@/components/hiring/JobCandidates";
import TalentRediscovery from "@/components/hiring/TalentRediscovery";
import InterviewQuestionsEditor from "@/components/hiring/InterviewQuestionsEditor";
import InterviewsTable from "@/components/hiring/InterviewsTable";
import HiringDecisions from "@/components/hiring/HiringDecisions";
import PipelineBoard from "@/components/hiring/PipelineBoard";
import { SAMPLE_JOB_CANDIDATES, sampleInterviewsFor } from "@/components/hiring/sampleJobCandidates";
import { rememberJob } from "@/components/hiring/JobRedirect";
import { HIRING_STALE_MS, getJson, hiringKeys, useHiringRefresh } from "@/components/hiring/hiringQueries";
import PublishPanel from "@/app/dashboard/recruiter/components/PublishPanel";
import { JOBS_PATH, JOB_STEPS, JOB_TABS, getJobTab } from "@/libs/hiring/job-tabs";

// Shows made-up candidates in every step (Screening, Shortlist, Interviews, Decisions, Board) to preview the layout.
// Changes made to them stay on the screen. Set to false to show the job's real candidates again.
const SAMPLE_JOB_CANDIDATES_ON = false;
const SAMPLE_CANDIDATES = SAMPLE_JOB_CANDIDATES_ON ? SAMPLE_JOB_CANDIDATES : null;

function SampleNote() {
  if (!SAMPLE_CANDIDATES) return null;
  return (
    <p className="flex items-center gap-2 text-sm text-base-content/70">
      <span className="badge badge-sm border-warning/30 bg-warning/10 font-semibold text-warning">Sample data</span>
      Made-up candidates to preview this step. Nothing you do to them is saved.
    </p>
  );
}

const JOB_STATUS = {
  draft: { label: "Draft", dot: "bg-base-content/40", badge: "bg-base-200 text-base-content/70" },
  published: { label: "Published", dot: "bg-success", badge: "bg-success/10 text-success" },
  closed: { label: "Closed", dot: "bg-base-content/40", badge: "bg-base-200 text-base-content/70" },
};
const PLATFORM_CHIP = { linkedin: ["in", "LinkedIn", "bg-[#0a66c2]"], rozee: ["RZ", "Rozee.pk", "bg-emerald-600"], indeed: ["Id", "Indeed", "bg-[#2557a7]"] };

function Section({ title, hint, children }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-bold tracking-tight">{title}</h2>
        {hint && <p className="mt-0.5 text-sm text-base-content/70">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** One step's work. The same components the agent's work shows up in. */
function StepContent(props) {
  const body = <StepBody {...props} />;
  if (!SAMPLE_CANDIDATES || !["screening", "shortlist", "interviews", "decisions", "board"].includes(props.tab)) return body;
  return (
    <div className="space-y-4">
      <SampleNote />
      {body}
    </div>
  );
}

function StepBody({ tab, job, onJobChanged, refreshKey }) {
  const sample = SAMPLE_CANDIDATES;
  const interviewsSample = useMemo(() => (sample ? sampleInterviewsFor({ id: job.id, title: job.title }) : null), [sample, job.id, job.title]);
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
        <div className="space-y-5">
          <TalentRediscovery jobId={job.id} sample={sample} />
          <JobCandidates
            jobId={job.id}
            stages={["applied"]}
            actions={["screen"]}
            refreshKey={refreshKey}
            sample={sample}
            emptyText="No applications yet. Publish the post or share the apply link."
          />
        </div>
      );
    case "shortlist":
      return (
        <JobCandidates
          jobId={job.id}
          stages={["shortlisted", "closed"]}
          actions={["shortlist"]}
          refreshKey={refreshKey}
          sample={sample}
          emptyText="Nobody has been shortlisted yet. Screened candidates are shortlisted with the job's settings."
        />
      );
    case "interviews":
      return (
        <div className="space-y-8">
          <InterviewQuestionsEditor jobId={job.id} />
          <Section title="Invites" hint="Shortlisted candidates and their interview invites. Open a candidate to send, resend or cancel an invite.">
            <JobCandidates
              jobId={job.id}
              stages={["shortlisted", "interview"]}
              refreshKey={refreshKey}
              sample={sample}
              emptyText="Nobody to invite yet: shortlist candidates first."
            />
          </Section>
          <Section title="Interviews" hint="Every AI interview for this job, with its scores. Open one for the answers, the recording and the analysis.">
            <InterviewsTable jobId={job.id} refreshKey={refreshKey} sample={interviewsSample} />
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
            <JobCandidates
              jobId={job.id}
              stages={["evaluation", "decision"]}
              refreshKey={refreshKey}
              sample={sample}
              emptyText="No interviewed candidates yet."
            />
          </Section>
        </div>
      );
    case "board":
      return <PipelineBoard jobId={job.id} refreshKey={refreshKey} sample={sample} />;
    default:
      return null;
  }
}

function JobHeader({ summary, activeTab, onSelect, onAgentChanged, onLaunchAgent }) {
  const { job } = summary;
  usePageCrumb(job.title); // the top bar reads "Hiring › Jobs › <title>"
  const status = JOB_STATUS[job.status] || JOB_STATUS.draft;
  const live = Object.entries(job.published || {}).filter(([, v]) => v);
  const meta = [job.location, job.locationType, job.employmentType, job.experienceRange && `${job.experienceRange} experience`]
    .filter(Boolean)
    .map((v) => String(v).replace(/_/g, "-"))
    .map((v, i) => (i === 0 ? v : v.charAt(0).toUpperCase() + v.slice(1)))
    .join(" · ");
  // The job's name is the page title in the top bar; this row says where it stands and holds the agent
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${status.badge}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} aria-hidden="true" /> {status.label}
          </span>
          {meta && (
            <span className="inline-flex min-w-0 items-center gap-1.5 text-sm text-base-content/70">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{meta}</span>
            </span>
          )}
          <span className="flex flex-wrap gap-1.5">
            {live.length === 0 ? (
              job.status === "published" ? (
                // Live on Raasta-AI's own apply page, not on an outside platform (yet)
                <a
                  href={`/apply/${job.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full border border-base-300 bg-base-100 px-2.5 py-1 text-xs font-medium text-base-content/80 transition-colors hover:border-primary/40 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200"
                >
                  Live on the apply page only
                </a>
              ) : (
                <span className="rounded-full border border-dashed border-base-300 px-2.5 py-1 text-xs text-base-content/60">Not published yet</span>
              )
            ) : (
              live.map(([p, info]) => {
                const [initials, label, color] = PLATFORM_CHIP[p] || [p, p, "bg-base-300"];
                return (
                  <a
                    key={p}
                    href={info.url || undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-base-300 bg-base-100 py-0.5 pl-0.5 pr-2.5 text-xs font-medium transition-colors hover:border-primary/40 [[data-theme=reachly-dark]_&]:bg-base-200"
                  >
                    <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold text-white ${color}`}>{initials}</span>
                    {label}
                  </a>
                );
              })
            )}
          </span>
        </div>
        <AgentSwitch agent={summary.agent} onChanged={onAgentChanged} onLaunch={onLaunchAgent} onReview={() => onSelect("overview")} stop={HIRING_STOP} />
      </header>

      <JobFunnel stages={summary.funnel} activeTab={activeTab} onSelect={onSelect} label="Hiring funnel" />
    </div>
  );
}

function Workspace({ jobId }) {
  const { ready } = useRecruiterAccess();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [launching, setLaunching] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0); // overview, timeline and lists re-read
  const [dataKey, setDataKey] = useState(0); // step tabs re-mount (only when you ask, so nothing jumps while you edit)
  const seenCounts = useRef(null);

  const tab = getJobTab(searchParams.get("tab"))?.key || "overview";

  // The job's summary (header, funnel, tab badges) from the shared cache: a job you've opened before shows
  // at once. It stays in sync every 10 s while the agent works (every 30 s otherwise) for what happens
  // elsewhere (applications arriving, interviews finishing), and right after you change something.
  const summaryQuery = useQuery({
    queryKey: hiringKeys.jobSummary(jobId),
    queryFn: () => getJson(`/api/hiring/jobs/${jobId}/summary`),
    enabled: ready,
    staleTime: HIRING_STALE_MS,
    retry: (count, err) => err?.status !== 404 && count < 2,
    refetchInterval: (query) => (query.state.data?.agent?.active ? 10000 : 30000),
  });
  const summary = summaryQuery.data || null;
  const notFound = summaryQuery.error?.status === 404;
  const { refetch } = summaryQuery;
  const load = useCallback(() => refetch(), [refetch]);

  useEffect(() => {
    if (jobId) rememberJob(jobId);
  }, [jobId]);

  // Right after you change something on any tab: this job's summary, and the lists, counts and decisions that
  // may show it (screens not on display only refresh when they are opened again)
  const refreshHiring = useHiringRefresh();
  const afterChange = useCallback(() => {
    load();
    refreshHiring("candidates", jobId);
  }, [load, refreshHiring, jobId]);
  useRefreshAfterChanges(ready ? afterChange : null);
  const agentActive = Boolean(summary?.agent?.active);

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

  const select = useCallback(
    (next) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next === "overview") params.delete("tab");
      else params.set("tab", next);
      seenCounts.current = countsKey;
      router.replace(`${pathname}${params.toString() ? `?${params}` : ""}`, { scroll: false });
    },
    [countsKey, pathname, router, searchParams],
  );

  if (notFound) {
    return (
      <div className="mx-auto max-w-lg p-10 text-center">
        <p className="text-lg font-bold tracking-tight">Job not found</p>
        <p className="mt-1 text-sm text-base-content/70">It may have been deleted, or it belongs to someone else.</p>
        <Link href={JOBS_PATH} className={`${CONTROL} ${CONTROL_ON} mt-4`}>
          All jobs
        </Link>
      </div>
    );
  }
  if (!ready || !summary)
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
      </div>
    );

  const { job } = summary;
  const tabInfo = getJobTab(tab);
  const stepIndex = JOB_STEPS.findIndex((s) => s.key === tab);
  const nextStep = stepIndex >= 0 ? JOB_STEPS[stepIndex + 1] : null;
  const isStep = stepIndex >= 0 || tab === "board";

  return (
    <div className="w-full space-y-6 p-4 md:p-6">
      <JobHeader summary={summary} activeTab={tab} onSelect={select} onAgentChanged={reloadAll} onLaunchAgent={() => setLaunching(true)} />

      <JobTabs activeTab={tab} badges={summary.badges} onSelect={select} tabs={JOB_TABS} label="Job steps" />

      {!summary.ownedByYou && (
        <div
          role="note"
          className="flex items-center gap-2.5 rounded-xl border border-base-300 bg-base-100 px-4 py-2.5 text-sm text-base-content/80 [[data-theme=reachly-dark]_&]:bg-base-200"
        >
          <Info className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>
            This job belongs to <span className="font-semibold">{summary.owner || "another user"}</span>. As an admin you can see and work on it here.
          </span>
        </div>
      )}

      {isStep && (
        <div className="space-y-3">
          <p className="max-w-3xl text-sm text-base-content/70">
            {tabInfo.step ? (
              <span className="font-semibold text-base-content">
                Step {tabInfo.step}: {tabInfo.label}.{" "}
              </span>
            ) : (
              <span className="font-semibold text-base-content">{tabInfo.label}. </span>
            )}
            {tabInfo.summary}
          </p>
          <AgentBanner
            agent={summary.agent}
            onReview={() => select("overview")}
            onOpenActivity={() => select("activity")}
            noun="job"
            pausedNote={HIRING_PAUSED_NOTE}
          />
          {changedSinceOpened && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-info/30 bg-info/5 px-4 py-2 text-sm">
              <RefreshCw className="h-4 w-4 text-info" />
              <span className="flex-1">This job has moved on since you opened this step (the agent is working).</span>
              <button type="button" className="btn btn-info btn-xs" onClick={showChanges}>
                Show it
              </button>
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
        <section className="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200">
          <p className="mb-4 text-sm text-base-content/70">{tabInfo.summary}</p>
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
          <button type="button" className={`${CONTROL} ${CONTROL_OFF}`} onClick={() => select(nextStep.key)}>
            Next: {nextStep.step}. {nextStep.label} <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      <JobAgentLaunch jobId={job.id} config={summary.agent.config} open={launching} onClose={() => setLaunching(false)} onStarted={reloadAll} />
    </div>
  );
}

// A job's workspace: every step of the hiring pipeline for this job, its agent and its timeline
export default function JobWorkspacePage({ params }) {
  return (
    <DashboardShell title="Job" activeSection="recruiter-jobs">
      <Suspense
        fallback={
          <div className="flex justify-center py-20">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
          </div>
        }
      >
        <Workspace jobId={params.jobId} />
      </Suspense>
    </DashboardShell>
  );
}
