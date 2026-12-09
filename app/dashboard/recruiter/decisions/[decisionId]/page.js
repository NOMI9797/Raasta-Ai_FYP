"use client";

// One decision on a page of its own: what the hiring agent asks you to approve (kind=action) or an evaluated
// candidate waiting for a final decision on a job no agent manages (kind=final). Opened from a card on
// the Decisions page or in a job's workspace; deciding here works exactly like deciding on the card.

import { Suspense, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  FileText,
  Gauge,
  Gavel,
  ListChecks,
  Loader2,
  Megaphone,
  MessageSquare,
  ShieldAlert,
  Sparkles,
  UserRound,
  Video,
  XCircle,
} from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import { usePageCrumb } from "@/components/layout/PageCrumbs";
import { CONTROL, CONTROL_OFF, CONTROL_ON, MetricTile, SURFACE } from "@/components/ui/dashboard";
import { JobPanel } from "@/components/hiring/JobWorkspaceParts";
import { ACTION, ACTION_LABEL, Bullets, Chips, choicesFor, suggestionLabel } from "@/components/hiring/HiringDecisions";
import useRecruiterAccess from "@/components/hiring/useRecruiterAccess";
import { SAMPLE_DECISIONS, isSampleDecisionId } from "@/components/hiring/sampleDecisions";
import { SAMPLE_JOB_CANDIDATES } from "@/components/hiring/sampleJobCandidates";
import { CANDIDATE_STATUS, STATUS_META } from "@/libs/hiring/statuses";
import { NEEDS_REVIEW } from "@/libs/hiring/final-evaluator";
import { jobHref } from "@/libs/hiring/job-tabs";
import { HIRING_STALE_MS, getJson, hiringKeys, useHiringRefresh } from "@/components/hiring/hiringQueries";

const DECISIONS_PATH = "/dashboard/recruiter/decisions";
const PILL = "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap";
const SOFT_PILL = `${PILL} bg-base-200 text-base-content/80 [[data-theme=reachly-dark]_&]:bg-base-300/40`;
const LABEL = "text-[11px] font-semibold uppercase tracking-wide text-base-content/70";
const INSET = "rounded-xl border border-base-300 bg-base-200/40 p-4 [[data-theme=reachly-dark]_&]:bg-base-300/20";
const ACTION_ICON = {
  [ACTION.PUBLISH_POST]: Megaphone,
  [ACTION.SHORTLIST]: CheckCircle2,
  [ACTION.HOLD_BACK]: XCircle,
  [ACTION.SEND_INVITES]: Video,
  [ACTION.FINAL_DECISION]: Award,
};

const num = (v) => (v == null ? "—" : Math.round(v));
const outOf = (v, bar) => (v == null ? "—" : bar != null ? `${Math.round(v)} / ${bar}` : Math.round(v));

// The two kinds read as one shape: who, which job, the scores, the evidence and the choices
function normalise(kind, raw, labels) {
  if (kind === "final") {
    const fa = raw.finalAnalysis || {};
    return {
      kind,
      id: raw.id,
      title: raw.name,
      email: raw.email,
      jobId: raw.jobId,
      jobTitle: raw.jobTitle,
      candidateId: raw.id,
      action: ACTION.FINAL_DECISION,
      createdAt: null,
      warnings: [],
      summary: fa.summary,
      suggestion: fa.suggestedDecision,
      tiles: [
        { label: "Final score", value: num(raw.finalScore), icon: Award },
        { label: "Resume fit", value: num(raw.fitScore), icon: Gauge },
        { label: "Interview", value: num(raw.interviewScore), icon: Video },
        { label: "Communication", value: num(raw.communicationScore), icon: MessageSquare },
      ],
      evidence: { final: true, strengths: fa.strengths, risks: fa.risks },
    };
  }
  const ev = raw.evidence || {};
  const final = raw.action === ACTION.FINAL_DECISION;
  const post = raw.action === ACTION.PUBLISH_POST;
  return {
    kind,
    id: raw.id,
    raw,
    title: raw.candidateName || raw.jobTitle || "Job",
    email: raw.candidateEmail,
    jobId: raw.jobId,
    jobTitle: raw.jobTitle,
    candidateId: raw.candidateId,
    action: raw.action,
    createdAt: raw.createdAt,
    warnings: (raw.escalations || []).map((e) => labels[e] || e),
    summary: raw.summary,
    suggestion: raw.payload?.suggestion,
    tiles: post
      ? []
      : final
        ? [
            { label: "Final score", value: outOf(ev.finalScore, ev.threshold), icon: Award },
            { label: "Resume fit", value: num(ev.breakdown?.resume), icon: Gauge },
            { label: "Interview", value: num(ev.breakdown?.interview), icon: Video },
            { label: "Communication", value: num(ev.breakdown?.communication), icon: MessageSquare },
          ]
        : [
            { label: "Fit score", value: outOf(ev.fitScore, ev.minFitScore), icon: Gauge },
            { label: "Matched skills", value: ev.matched?.length ?? 0, icon: CheckCircle2 },
            { label: "Missing skills", value: ev.missing?.length ?? 0, icon: XCircle },
            { label: "Shortlist up to", value: ev.maxShortlist ?? "—", icon: ListChecks },
          ],
    evidence: { ...ev, final, post },
  };
}

function EvidenceBody({ ev }) {
  if (ev.post) {
    return (
      <div className="space-y-3">
        <p className={`${INSET} max-h-96 overflow-auto whitespace-pre-wrap text-sm leading-relaxed text-base-content/90`}>{ev.post || "No post text"}</p>
        {ev.applyUrl && (
          <p className="text-sm text-base-content/70">
            Apply link: <span className="font-mono text-base-content">{ev.applyUrl}</span>
          </p>
        )}
      </div>
    );
  }
  if (ev.final) {
    return (
      <div className="space-y-4">
        {ev.summary && <p className="text-sm leading-relaxed text-base-content/90">{ev.summary}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className={INSET}>
            <Bullets title="Strengths" items={ev.strengths?.length ? ev.strengths : ["None noted"]} />
          </div>
          <div className={INSET}>
            <Bullets title="Risks" items={ev.risks?.length ? ev.risks : ["None noted"]} />
          </div>
        </div>
        {ev.answered != null && ev.totalQuestions ? (
          <p className="text-sm text-base-content/70">
            Answered {ev.answered} of {ev.totalQuestions} interview questions
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={INSET}>
          <p className={`${LABEL} mb-2`}>Matched skills</p>
          {ev.matched?.length ? <Chips items={ev.matched} tone="bg-success/10 text-success" /> : <p className="text-sm text-base-content/60">None</p>}
        </div>
        <div className={INSET}>
          <p className={`${LABEL} mb-2`}>Missing skills</p>
          {ev.missing?.length ? <Chips items={ev.missing} tone="bg-error/10 text-error" /> : <p className="text-sm text-base-content/60">None</p>}
        </div>
      </div>
      {(ev.strengths?.length > 0 || ev.concerns?.length > 0) && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className={INSET}>
            <Bullets title="Strengths" items={ev.strengths?.length ? ev.strengths : ["None noted"]} />
          </div>
          <div className={INSET}>
            <Bullets title="Concerns" items={ev.concerns?.length ? ev.concerns : ["None noted"]} />
          </div>
        </div>
      )}
      {ev.rationale && <p className="text-sm leading-relaxed text-base-content/80">{ev.rationale}</p>}
    </div>
  );
}

function DecisionView({ decisionId }) {
  const { ready } = useRecruiterAccess();
  const router = useRouter();
  const searchParams = useSearchParams();
  const sample = isSampleDecisionId(decisionId);
  const kindParam = searchParams.get("kind");
  const backParam = searchParams.get("back") || "";
  const backHref = backParam.startsWith("/dashboard/") ? backParam : DECISIONS_PATH;

  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  // The same cached lists the Decisions page reads, so a card opened from it shows at once
  const refresh = useHiringRefresh();
  const actionsQuery = useQuery({
    queryKey: hiringKeys.agentActions(null),
    queryFn: () => getJson("/api/agents/actions"),
    enabled: ready && !sample && kindParam !== "final",
    staleTime: HIRING_STALE_MS,
  });
  const decisionsQuery = useQuery({
    queryKey: hiringKeys.decisions(null),
    queryFn: () => getJson("/api/hiring/decisions"),
    enabled: ready && !sample && kindParam !== "action",
    staleTime: HIRING_STALE_MS,
  });
  const wantActions = kindParam !== "final";
  const wantFinals = kindParam !== "action";
  const pending = !sample && ((wantActions && actionsQuery.isPending) || (wantFinals && decisionsQuery.isPending));
  const loadError = !sample && ((wantActions && actionsQuery.isError && !actionsQuery.data) || (wantFinals && decisionsQuery.isError && !decisionsQuery.data));
  const item = useMemo(() => {
    const actions = sample ? SAMPLE_DECISIONS.actions : actionsQuery.data?.actions || [];
    const decisions = sample ? SAMPLE_DECISIONS.decisions : decisionsQuery.data?.decisions || [];
    const labels = sample ? SAMPLE_DECISIONS.labels : actionsQuery.data?.escalationLabels || {};
    const action = wantActions ? actions.find((a) => a.id === decisionId) : null;
    const final = !action && wantFinals ? decisions.find((d) => d.id === decisionId) : null;
    return action ? normalise("action", action, labels) : final ? normalise("final", final, labels) : null;
  }, [sample, actionsQuery.data, decisionsQuery.data, wantActions, wantFinals, decisionId]);
  const state = !ready || pending ? "loading" : loadError ? "error" : item ? "ready" : "missing";
  useEffect(() => {
    const err = actionsQuery.error || decisionsQuery.error;
    if (err) toast.error(err.message);
  }, [actionsQuery.error, decisionsQuery.error]);

  usePageCrumb(item?.title || null);

  const done = (message) => {
    toast.success(message);
    if (!sample) refresh("decisions");
    router.push(backHref);
  };

  // An agent request: approve (with an optional choice) or dismiss, the same call the card makes
  const decideAction = async ({ decision, choice }) => {
    if (sample) return done(decision === "approve" ? "Approved (sample data)" : "Dismissed (sample data)");
    setBusy(true);
    try {
      const res = await fetch(`/api/agents/actions/${item.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, choice, note: note || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save your decision");
      done(decision === "approve" ? "Approved. The agent will carry it out in a moment." : "Dismissed");
    } catch (err) {
      toast.error(err.message);
      setBusy(false);
    }
  };

  // A final decision on a job no agent manages
  const decideFinal = async (decision) => {
    if (sample) return done(`Moved to ${STATUS_META[decision]?.label || decision} (sample data)`);
    setBusy(true);
    try {
      const res = await fetch(`/api/hiring/candidates/${item.id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save the decision");
      done(`Moved to ${STATUS_META[decision]?.label || decision}`);
    } catch (err) {
      toast.error(err.message);
      setBusy(false);
    }
  };

  if (state === "loading") {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
      </div>
    );
  }
  if (state !== "ready") {
    return (
      <div className="w-full p-4 md:p-6">
        <div className={`mx-auto flex max-w-lg flex-col items-center gap-2 px-6 py-16 text-center ${SURFACE}`}>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/[0.08] text-primary">
            <AlertCircle className="h-5 w-5" />
          </span>
          <p className="font-bold">{state === "missing" ? "This decision is no longer waiting" : "The decision could not be loaded"}</p>
          <p className="text-sm text-base-content/70">
            {state === "missing" ? "It may have been decided already, or the agent withdrew it." : "Check your connection and try again."}
          </p>
          <Link href={backHref} className={`${CONTROL} ${CONTROL_ON} mt-2`}>
            Back to decisions
          </Link>
        </div>
      </div>
    );
  }

  const Icon = ACTION_ICON[item.action] || Gavel;
  const realJob = item.jobId && !String(item.jobId).startsWith("sample-");
  // A sample request links to the sample candidate with the same name, when there is one
  const candidateId = sample ? SAMPLE_JOB_CANDIDATES.find((c) => c.name === item.title)?.id : item.candidateId;
  const suggestion = suggestionLabel(item.suggestion);
  const choices =
    item.kind === "action"
      ? choicesFor(item.raw)
      : [
          item.suggestion &&
            item.suggestion !== NEEDS_REVIEW && { label: `Accept: ${STATUS_META[item.suggestion]?.label}`, decision: item.suggestion, primary: true },
          item.suggestion !== CANDIDATE_STATUS.FINAL_SHORTLISTED && {
            label: STATUS_META[CANDIDATE_STATUS.FINAL_SHORTLISTED].label,
            decision: CANDIDATE_STATUS.FINAL_SHORTLISTED,
          },
          item.suggestion !== CANDIDATE_STATUS.FINAL_REJECTED && { label: "Not selected", decision: CANDIDATE_STATUS.FINAL_REJECTED },
        ].filter(Boolean);

  return (
    <div className="w-full space-y-6 p-4 md:p-6">
      {/* Who or what, which job, and why it waits for you */}
      <section className={`p-5 md:p-6 ${SURFACE} ${item.warnings.length ? "border-warning/50" : ""}`}>
        <div className="flex flex-wrap items-start gap-4">
          <Link
            href={backHref}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-base-300 text-base-content/70 transition-colors hover:border-primary/30 hover:text-primary"
            aria-label="Back"
            title="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary" aria-hidden="true">
            {item.action === ACTION.PUBLISH_POST ? (
              <Icon className="h-6 w-6" />
            ) : (
              <span className="text-xl font-bold">{item.title.charAt(0).toUpperCase()}</span>
            )}
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <h1 className="truncate text-xl font-bold tracking-tight">{item.title}</h1>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-base-content/70">
                {item.jobTitle && item.title !== item.jobTitle && (
                  <span className="inline-flex items-center gap-1">
                    <Briefcase className="h-3.5 w-3.5" />
                    {realJob ? (
                      <Link href={jobHref(item.jobId)} className="font-medium hover:text-primary">
                        {item.jobTitle}
                      </Link>
                    ) : (
                      item.jobTitle
                    )}
                  </span>
                )}
                {item.email && item.jobTitle && item.title !== item.jobTitle && <span aria-hidden="true">·</span>}
                {item.email && <span>{item.email}</span>}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`${PILL} bg-primary/10 text-primary`}>
                <Icon className="h-3 w-3" /> {ACTION_LABEL[item.action] || item.action}
              </span>
              {item.createdAt && (
                <span className={SOFT_PILL}>
                  <CalendarDays className="h-3 w-3" /> {new Date(item.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                </span>
              )}
              {item.warnings.map((w) => (
                <span key={w} className={`${PILL} bg-warning/15 text-warning`}>
                  <ShieldAlert className="h-3 w-3" /> {w}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {item.tiles.length > 0 && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {item.tiles.map((t) => (
            <MetricTile key={t.label} label={t.label} value={t.value} icon={t.icon} />
          ))}
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {item.summary && (
            <JobPanel title={item.kind === "final" ? "AI summary" : "What the agent proposes"} icon={Sparkles}>
              <p className="text-sm leading-relaxed text-base-content/90">{item.summary}</p>
            </JobPanel>
          )}
          <JobPanel title={item.evidence.post ? "The job post" : "Evidence"} icon={FileText}>
            <EvidenceBody ev={item.evidence} />
          </JobPanel>
        </div>

        <div className="space-y-6">
          <JobPanel title="Your decision" icon={Gavel}>
            <div className="space-y-4">
              {suggestion && (
                <p className="text-sm text-base-content/70">
                  Suggested: <span className="font-semibold text-base-content">{suggestion}</span>
                </p>
              )}
              <div className="flex flex-col gap-2">
                {choices.map((c) => (
                  <button
                    key={c.label}
                    className={`${CONTROL} w-full justify-center disabled:opacity-50 ${c.primary ? CONTROL_ON : CONTROL_OFF}`}
                    disabled={busy}
                    onClick={() => (item.kind === "action" ? decideAction(c) : decideFinal(c.decision))}
                  >
                    {busy && c.primary && <Loader2 className="h-4 w-4 animate-spin" />}
                    {c.label}
                  </button>
                ))}
              </div>
              {item.kind === "action" && (
                <div>
                  <label htmlFor="decision-note" className={`${LABEL} mb-1.5 block`}>
                    Note for the record (optional)
                  </label>
                  <textarea
                    id="decision-note"
                    className="min-h-[5rem] w-full rounded-lg border border-base-300 bg-base-100 px-3 py-2 text-sm outline-none transition-colors placeholder:text-base-content/50 focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200"
                    placeholder="Saved with your decision"
                    value={note}
                    maxLength={500}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
              )}
              <p className="text-xs text-base-content/60">Nobody is rejected without you.</p>
            </div>
          </JobPanel>

          {(candidateId || realJob) && (
            <JobPanel title="Open" icon={ExternalLink}>
              <div className="flex flex-col gap-2">
                {candidateId && (
                  <Link href={`/dashboard/recruiter/candidates/${candidateId}`} className={`${CONTROL} ${CONTROL_OFF} justify-start`}>
                    <UserRound className="h-4 w-4" /> Candidate profile
                  </Link>
                )}
                {realJob && (
                  <Link href={jobHref(item.jobId)} className={`${CONTROL} ${CONTROL_OFF} justify-start`}>
                    <Briefcase className="h-4 w-4" /> The job
                  </Link>
                )}
              </div>
            </JobPanel>
          )}
        </div>
      </div>
    </div>
  );
}

export default function DecisionPage({ params }) {
  return (
    <DashboardShell title="Decision" activeSection="recruiter-decisions">
      <Suspense
        fallback={
          <div className="flex justify-center py-20">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
          </div>
        }
      >
        <DecisionView decisionId={params.decisionId} />
      </Suspense>
    </DashboardShell>
  );
}
