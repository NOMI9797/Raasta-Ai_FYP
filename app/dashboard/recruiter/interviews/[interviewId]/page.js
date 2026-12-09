"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import toast from "react-hot-toast";
import { AlertCircle, ArrowLeft, Award, Briefcase, CalendarDays, CalendarPlus, Film, ListChecks, Loader2, Mail, MessageSquare, Radio, RefreshCw, Video } from "lucide-react";
import { CONTROL, CONTROL_OFF, CONTROL_ON, MetricTile, SELECT, SURFACE } from "@/components/ui/dashboard";
import DashboardShell from "@/components/layout/DashboardShell";
import { useServiceGuard } from "@/components/system/useServiceGuard";
import { CANDIDATE_STATUS, INTERVIEW_STATUS, INTERVIEW_STATUS_META, STATUS_META } from "@/libs/hiring/statuses";
import { jobHref } from "@/libs/hiring/job-tabs";
import { formatDateTime, formatMinutes } from "../../components/format";
import LiveTab from "./components/LiveTab";
import SummaryTab from "./components/SummaryTab";
import QATab from "./components/QATab";
import TranscriptTab from "./components/TranscriptTab";
import RecordingTab from "./components/RecordingTab";
import CommunicationTab from "./components/CommunicationTab";
import BehaviorTab from "./components/BehaviorTab";
import IntegrityTab from "./components/IntegrityTab";
import { isSampleInterviewId, sampleInterviewDetail } from "@/components/hiring/sampleInterviews";
import { keepRecordingLinks, withoutOldLinks } from "./links";
import { HIRING_STALE_MS, getJson, hiringKeys, useHiringRefresh } from "@/components/hiring/hiringQueries";

// Sample interviews (ids "sample-…") are made up on this page: every button only shows a note, nothing reaches the server
function SampleGuard({ on, children }) {
  if (!on) return children;
  return (
    <div
      className="contents"
      onClickCapture={(e) => {
        if (!e.target.closest("button:not([role=tab]), a[download], select")) return;
        e.preventDefault();
        e.stopPropagation();
        toast("Not available for sample interviews (sample data)", { icon: "ℹ️" });
      }}
    >
      {children}
    </div>
  );
}

const POLL_MS = 10000;
const EXTEND_OPTIONS = [24, 48, 72, 168];
const REINVITE_FROM = [INTERVIEW_STATUS.ABANDONED, INTERVIEW_STATUS.EXPIRED, INTERVIEW_STATUS.CANCELLED];
const REINVITE_CANDIDATE = [CANDIDATE_STATUS.SHORTLISTED, CANDIDATE_STATUS.INTERVIEW_INVITED, CANDIDATE_STATUS.INTERVIEW_EXPIRED];
const EXTEND_FROM = [INTERVIEW_STATUS.INVITED, INTERVIEW_STATUS.OPENED, INTERVIEW_STATUS.EXPIRED];

export default function InterviewDetailPage({ params }) {
  return (
    <Suspense
      fallback={
        <DashboardShell title="Interview" activeSection="recruiter-interviews">
          <div className="flex justify-center py-20"><Loader2 className="animate-spin text-primary" size={28} /></div>
        </DashboardShell>
      }
    >
      <InterviewDetail interviewId={params.interviewId} />
    </Suspense>
  );
}

function InterviewDetail({ interviewId }) {
  const searchParams = useSearchParams();
  const sample = isSampleInterviewId(interviewId);
  const backParam = searchParams.get("back") || "";
  const backHref = backParam.startsWith("/dashboard/") ? backParam : null;
  const sampleJob = searchParams.get("job");
  const sampleJobTitle = searchParams.get("jobTitle");
  const [tab, setTab] = useState(null);
  const [seek, setSeek] = useState(null);
  const [busy, setBusy] = useState(null);
  const [extendHours, setExtendHours] = useState(48);
  const { ensure } = useServiceGuard();
  const refresh = useHiringRefresh();

  // A sample interview is drawn in the browser only: its times come from the clock (hydration error otherwise)
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const sampleDetail = useMemo(
    () => (sample && mounted ? sampleInterviewDetail(interviewId, { jobId: sampleJob, jobTitle: sampleJobTitle }) : null),
    [sample, mounted, interviewId, sampleJob, sampleJobTitle],
  );

  // Cached: coming back to an interview shows it at once and refreshes it in the background.
  const query = useQuery({
    queryKey: hiringKeys.interview(interviewId),
    queryFn: () => getJson(`/api/hiring/interviews/${interviewId}`),
    enabled: !sample,
    staleTime: HIRING_STALE_MS,
    structuralSharing: keepRecordingLinks,
    refetchInterval: (q) => {
      const iv = q.state.data?.interview;
      const analysisPending = iv?.status === INTERVIEW_STATUS.COMPLETED && ["pending", "processing"].includes(iv?.analysisStatus);
      return iv?.status === INTERVIEW_STATUS.IN_PROGRESS || analysisPending ? POLL_MS : false;
    },
  });

  const detail = sample ? sampleDetail : withoutOldLinks(query.data, query.isFetching);
  const loading = sample ? !mounted : query.isPending;
  const analysisPending =
    detail?.interview.status === INTERVIEW_STATUS.COMPLETED && ["pending", "processing"].includes(detail?.interview.analysisStatus);
  const error = sample ? (sampleDetail ? "" : "This sample interview doesn't exist.") : query.error?.message || "";
  // After a change: this interview, the interview list and the candidates show it
  const load = () => refresh("interviews");

  const act = async (name, url, method, body, success) => {
    if (sample) return;
    setBusy(name);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body || {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Request failed");
      toast.success(success);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <DashboardShell title="Interview" activeSection="recruiter-interviews">
        <div className="flex justify-center py-20"><Loader2 className="animate-spin text-primary" size={28} /></div>
      </DashboardShell>
    );
  }

  if (!detail) {
    return (
      <DashboardShell title="Interview" activeSection="recruiter-interviews">
        <div className="w-full space-y-6 p-4 md:p-6">
          <div className={`mx-auto flex max-w-lg flex-col items-center gap-2 px-6 py-16 text-center ${SURFACE}`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-error/10 text-error">
              <AlertCircle className="h-5 w-5" />
            </span>
            <h1 className="text-lg font-bold">Couldn&apos;t open this interview</h1>
            <p className="text-sm text-base-content/70">{error || "It may have been removed."}</p>
            <Link href="/dashboard/recruiter/interviews" className={`${CONTROL} ${CONTROL_ON} mt-2`}>
              Back to interviews
            </Link>
          </div>
        </div>
      </DashboardShell>
    );
  }

  const { interview, candidate, job, recording } = detail;
  const meta = INTERVIEW_STATUS_META[interview.status] || { label: interview.status, badge: "badge-ghost" };
  const live = interview.status === INTERVIEW_STATUS.IN_PROGRESS;
  const tabs = [
    live && !sample && ["live", "Live"],
    ["summary", "Summary"],
    ["qa", "Q&A"],
    ["transcript", "Transcript"],
    ["recording", "Recording"],
    ["communication", "Communication"],
    ["behavior", "Behaviour"],
    ["integrity", "Integrity"],
  ].filter(Boolean);
  const activeTab = tabs.some(([key]) => key === tab) ? tab : tabs[0][0];

  const canReanalyse = interview.status === INTERVIEW_STATUS.COMPLETED && !recording.deleted;
  const canExtend = EXTEND_FROM.includes(interview.status);
  const canReinvite = REINVITE_FROM.includes(interview.status) && candidate && REINVITE_CANDIDATE.includes(candidate.status);

  const handleSeek = (ms) => {
    setSeek({ ms, nonce: Date.now() });
    setTab("recording");
  };
  const candidateMeta = candidate ? STATUS_META[candidate.status] : null;
  const name = candidate?.name || "Candidate";
  const answered = interview.totalQuestions != null && interview.totalAnswers != null ? `${interview.totalAnswers}/${interview.totalQuestions}` : "—";
  const scoreValue = (v) => (v == null ? "—" : Math.round(v));
  const hasActions = canReanalyse || canExtend || canReinvite;

  return (
    <DashboardShell title="Interview" activeSection="recruiter-interviews" crumb={name}>
      <div className="flex w-full flex-col gap-6 p-4 md:p-6">
        {/* Who, which job, where the interview stands, and what can be done */}
        <header className={`p-5 md:p-6 ${SURFACE}`}>
          <div className="flex flex-wrap items-start gap-4">
            <Link
              href={backHref || (sample ? "/dashboard/recruiter/interviews" : jobHref(job.id, "interviews"))}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-base-300 text-base-content/70 transition-colors hover:border-primary/30 hover:text-primary"
              aria-label="Back"
              title="Back"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-xl font-bold text-primary" aria-hidden="true">
              {name.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <h1 className="truncate text-xl font-bold tracking-tight">{name}</h1>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-base-content/70">
                  {candidate?.email && <span>{candidate.email}</span>}
                  {candidate?.email && <span aria-hidden="true">·</span>}
                  <span className="inline-flex items-center gap-1">
                    <Briefcase className="h-3.5 w-3.5" />
                    {String(job.id).startsWith("sample-") ? (
                      job.title
                    ) : (
                      <Link href={jobHref(job.id)} className="font-medium hover:text-primary">
                        {job.title}
                      </Link>
                    )}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`badge badge-sm gap-1 whitespace-nowrap font-semibold ${meta.badge}`}>
                  {live && <Radio size={11} className="animate-pulse" />}
                  {meta.label}
                </span>
                {candidateMeta && <span className={`badge badge-sm whitespace-nowrap font-semibold ${candidateMeta.badge}`}>{candidateMeta.label}</span>}
              </div>
              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-base-content/70">
                <CalendarDays className="h-3.5 w-3.5" />
                Invited {formatDateTime(interview.invitedAt)}
                {interview.startedAt && <> · started {formatDateTime(interview.startedAt)}</>}
                {[INTERVIEW_STATUS.INVITED, INTERVIEW_STATUS.OPENED].includes(interview.status) && <> · link expires {formatDateTime(interview.expiresAt)}</>}
              </p>
            </div>

            {hasActions && (
              <SampleGuard on={sample}>
                <div className="flex flex-wrap items-center gap-2">
                  {canReanalyse && (
                    <button
                      className={`${CONTROL} ${CONTROL_OFF} disabled:opacity-50`}
                      disabled={Boolean(busy) || analysisPending}
                      onClick={() => act("reanalyse", `/api/hiring/interviews/${interview.id}/reanalyse`, "POST", {}, "Analysis queued. Scores update when it finishes.")}
                      title="Run the recording analysis and the final evaluation again. A decision you already made is kept."
                    >
                      {busy === "reanalyse" || analysisPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Re-analyse
                    </button>
                  )}
                  {canExtend && (
                    <div className="flex items-center gap-2">
                      <select
                        id="extend-hours"
                        className={`${SELECT} w-24`}
                        value={extendHours}
                        onChange={(e) => setExtendHours(Number(e.target.value))}
                        aria-label="Extend the link by"
                      >
                        {EXTEND_OPTIONS.map((h) => <option key={h} value={h}>+{h < 168 ? `${h}h` : "7d"}</option>)}
                      </select>
                      <button
                        className={`${CONTROL} ${CONTROL_OFF} disabled:opacity-50`}
                        disabled={Boolean(busy)}
                        onClick={() => act("extend", `/api/hiring/interviews/${interview.id}/extend`, "POST", { hours: extendHours }, "The link was extended")}
                      >
                        {busy === "extend" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarPlus className="h-4 w-4" />} Extend link
                      </button>
                    </div>
                  )}
                  {canReinvite && (
                    <button
                      className={`${CONTROL} ${CONTROL_ON} disabled:opacity-50`}
                      disabled={Boolean(busy)}
                      onClick={async () => {
                        if (await ensure("invites", { required: false })) act("reinvite", `/api/hiring/candidates/${candidate.id}/invite`, "POST", { resend: true }, "A new invite was sent. The old link no longer works.");
                      }}
                    >
                      {busy === "reinvite" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} Re-invite
                    </button>
                  )}
                </div>
              </SampleGuard>
            )}
          </div>
          {interview.errorMessage && !interview.errorMessage.startsWith("invite_email_failed") && (
            <p className="mt-4 rounded-xl border border-error/30 bg-error/10 px-3 py-2 text-xs text-error">Problem recorded: {interview.errorMessage}</p>
          )}
        </header>

        {/* Scores */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <MetricTile label="Interview score" value={scoreValue(interview.interviewScore)} icon={Video} />
          <MetricTile label="Communication" value={scoreValue(interview.communicationScore)} icon={MessageSquare} />
          <MetricTile label="Final score" value={scoreValue(candidate?.finalScore)} icon={Award} />
          <MetricTile label={interview.endedAt ? `Answered · ${formatMinutes(interview.durationSec)}` : "Answered"} value={answered} icon={ListChecks} />
        </div>

        <div
          className="flex flex-wrap gap-2 md:grid md:[grid-template-columns:repeat(var(--tab-count),minmax(0,1fr))]"
          style={{ "--tab-count": tabs.length }}
          role="tablist"
          aria-label="Interview details"
        >
          {tabs.map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={activeTab === key}
              className={`${CONTROL} min-w-0 flex-1 basis-[8rem] justify-center whitespace-nowrap px-2.5 md:basis-auto ${activeTab === key ? CONTROL_ON : CONTROL_OFF}`}
              onClick={() => setTab(key)}
            >
              {key === "live" && <span className="h-2 w-2 animate-pulse rounded-full bg-error" aria-hidden="true" />}
              {label}
            </button>
          ))}
        </div>

        <SampleGuard on={sample}>
        <section aria-label={tabs.find(([key]) => key === activeTab)?.[1]}>
          {activeTab === "live" && <LiveTab detail={detail} onFinished={load} />}
          {activeTab === "summary" && <SummaryTab detail={detail} onChanged={load} />}
          {activeTab === "qa" && <QATab detail={detail} />}
          {activeTab === "transcript" && <TranscriptTab detail={detail} onSeek={handleSeek} />}
          {activeTab === "recording" &&
            (sample ? (
              <div className={`flex flex-col items-center gap-2 px-6 py-12 text-center ${SURFACE}`}>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/[0.08] text-primary"><Film className="h-5 w-5" /></span>
                <p className="font-bold">No recording for a sample interview</p>
                <p className="text-sm text-base-content/70">Real interviews show the video or audio here, with the transcript times marked.</p>
              </div>
            ) : (
              <RecordingTab detail={detail} seek={seek} onChanged={load} />
            ))}
          {activeTab === "communication" && <CommunicationTab detail={detail} />}
          {activeTab === "behavior" && <BehaviorTab detail={detail} onSeek={handleSeek} />}
          {activeTab === "integrity" && <IntegrityTab detail={detail} />}
        </section>
        </SampleGuard>
      </div>
    </DashboardShell>
  );
}
