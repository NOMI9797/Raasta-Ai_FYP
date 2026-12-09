"use client";

// One candidate on a page of their own: profile, scores, AI screening, parsed resume, cover note,
// contact details, interview invite and the actions a recruiter may take. Opened from the Candidates list.

import { Suspense, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Briefcase,
  CalendarDays,
  FileText,
  Gauge,
  Github,
  Linkedin,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Sparkles,
  Trash2,
  UserRound,
  Video,
} from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import { usePageCrumb } from "@/components/layout/PageCrumbs";
import { useDialog } from "@/components/ui/DialogProvider";
import { CONTROL, CONTROL_OFF, CONTROL_ON, MetricTile, SELECT, SURFACE } from "@/components/ui/dashboard";
import { JobPanel } from "@/components/hiring/JobWorkspaceParts";
import CandidateResume, { hasUsableParsedData } from "@/components/hiring/CandidateResume";
import { sourceLabel } from "@/components/hiring/sourceLabel";
import useRecruiterAccess from "@/components/hiring/useRecruiterAccess";
import { isSampleCandidateId, sampleCandidatesFor } from "@/components/hiring/sampleJobCandidates";
import { CANDIDATE_STATUS, MANUAL_TRANSITIONS, STATUS_META } from "@/libs/hiring/statuses";
import { jobHref } from "@/libs/hiring/job-tabs";
import { HIRING_STALE_MS, getJson, hiringKeys, useHiringRefresh } from "@/components/hiring/hiringQueries";
import ScreeningSection from "../../components/ScreeningSection";
import InterviewInviteSection from "../../components/InterviewInviteSection";
import CandidateActions from "../../components/CandidateActions";

const PILL = "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold";
const SOFT_PILL = `${PILL} bg-base-200 text-base-content/80 [[data-theme=reachly-dark]_&]:bg-base-300/40`;

const statusChoices = (status) => [status, ...(MANUAL_TRANSITIONS[status] || [])].filter((s) => STATUS_META[s]);
const external = (url) => (url.startsWith("http") ? url : `https://${url}`);
const score = (v) => (v == null ? "—" : Math.round(v));

// Stops clicks on buttons and links inside, so a sample candidate never reaches the server
function SampleGuard({ on, children }) {
  if (!on) return children;
  return (
    <div
      className="contents"
      onClickCapture={(e) => {
        if (!e.target.closest("button, a, input, select, textarea")) return;
        e.preventDefault();
        e.stopPropagation();
        toast("Not available for sample candidates (sample data)", { icon: "ℹ️" });
      }}
    >
      {children}
    </div>
  );
}

function ContactRow({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-base-content/60" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-xs font-semibold text-base-content/60">{label}</p>
        <div className="break-words text-sm font-medium text-base-content">{children}</div>
      </div>
    </div>
  );
}

function CandidateView({ candidateId }) {
  const { ready } = useRecruiterAccess();
  const router = useRouter();
  const { confirm } = useDialog();
  const sample = isSampleCandidateId(candidateId);
  const searchParams = useSearchParams();
  // Where "back" goes: the job step the card was opened from, else the Candidates list (only our own pages)
  const backParam = searchParams.get("back") || "";
  const backHref = backParam.startsWith("/dashboard/") ? backParam : "/dashboard/recruiter/candidates";
  const backLabel = backHref.startsWith("/dashboard/recruiter/jobs/") ? "Back to the job" : "Candidates";
  const sampleJobId = searchParams.get("job"); // a sample candidate opened from a job step belongs to that job

  // The same cached list the Candidates page reads, so a candidate opened from it shows at once
  const queryClient = useQueryClient();
  const refresh = useHiringRefresh();
  const listQuery = useQuery({
    queryKey: hiringKeys.candidates(null),
    queryFn: () => getJson("/api/hiring/candidates"),
    enabled: ready,
    staleTime: HIRING_STALE_MS,
  });
  const jobs = useMemo(() => listQuery.data?.jobs || [], [listQuery.data]);
  const found = useMemo(() => {
    if (!listQuery.data) return null;
    const list = sample ? sampleCandidatesFor(jobs) : listQuery.data.candidates || [];
    const hit = list.find((c) => c.id === candidateId);
    return hit && sample && sampleJobId && jobs.some((j) => j.id === sampleJobId) ? { ...hit, jobId: sampleJobId } : hit || null;
  }, [listQuery.data, jobs, sample, candidateId, sampleJobId]);
  // A sample candidate keeps the changes made on this page here; a real one's go into the shared cache
  const [sampleEdits, setSampleEdits] = useState(null);
  const candidate = (sample && sampleEdits) || found;
  const setCandidate = (update) =>
    sample
      ? setSampleEdits((prev) => update(prev || found))
      : queryClient.setQueryData(hiringKeys.candidates(null), (d) =>
          d ? { ...d, candidates: (d.candidates || []).map((c) => (c.id === candidateId ? update(c) : c)) } : d,
        );
  const job = candidate ? jobs.find((j) => j.id === candidate.jobId) || null : null;
  const state = listQuery.isPending ? "loading" : listQuery.isError && !listQuery.data ? "error" : candidate ? "ready" : "missing";
  const load = () => refresh("candidates");
  useEffect(() => {
    if (listQuery.isError && !listQuery.data) toast.error(listQuery.error.message);
  }, [listQuery.isError, listQuery.data, listQuery.error]);
  const [busy, setBusy] = useState(null); // "status" | "screen" | "reparse"

  usePageCrumb(candidate ? candidate.parsedData?.name || candidate.name : null);

  const sampleOnly = (what) => toast(`${what} (sample data)`, { icon: "ℹ️" });

  const changeStatus = async (newStatus) => {
    if (sample) {
      setCandidate((c) => ({ ...c, status: newStatus }));
      return sampleOnly("Status changed on this screen only");
    }
    setBusy("status");
    try {
      const res = await fetch(`/api/hiring/candidates/${candidateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setCandidate((c) => ({ ...c, status: newStatus }));
      refresh("candidates");
      toast.success("Status updated");
    } catch (err) {
      toast.error(err.message || "Failed to update status");
    } finally {
      setBusy(null);
    }
  };

  const screen = async () => {
    if (sample) return sampleOnly("Screening is not run on sample candidates");
    setBusy("screen");
    try {
      const res = await fetch(`/api/hiring/candidates/${candidateId}/screen`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success("Screening queued");
      await load();
    } catch (err) {
      toast.error(err.message || "Failed to queue screening");
    } finally {
      setBusy(null);
    }
  };

  const reparse = async () => {
    if (sample) return sampleOnly("Resumes are not parsed for sample candidates");
    setBusy("reparse");
    try {
      const res = await fetch(`/api/hiring/candidates/${candidateId}/reparse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setCandidate((c) => ({ ...c, parsedData: data.candidate.parsedData }));
      toast.success("Resume parsed successfully");
    } catch (err) {
      toast.error(err.message || "Failed to parse resume");
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: "Remove this candidate?",
      message: "Their application, resume and any interview are deleted. This cannot be undone.",
      confirmText: "Remove",
      tone: "danger",
    });
    if (!ok) return;
    if (sample) return sampleOnly("Sample candidates can't be removed");
    try {
      const res = await fetch(`/api/hiring/candidates/${candidateId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.success("Candidate removed");
      refresh("candidates");
      router.push("/dashboard/recruiter/candidates");
    } catch {
      toast.error("Failed to remove candidate");
    }
  };

  const back = (
    <Link href={backHref} className={`${CONTROL} ${CONTROL_OFF}`}>
      <ArrowLeft className="h-4 w-4" /> {backLabel}
    </Link>
  );

  if (state === "loading") {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
      </div>
    );
  }
  if (state !== "ready") {
    return (
      <div className="w-full space-y-6 p-4 md:p-6">
        {back}
        <div className={`flex flex-col items-center gap-2 px-6 py-16 text-center ${SURFACE}`}>
          <AlertCircle className="h-8 w-8 text-base-content/40" />
          <p className="font-semibold">{state === "missing" ? "Candidate not found" : "The candidate could not be loaded"}</p>
          <p className="text-sm text-base-content/70">
            {state === "missing" ? "They may have been removed, or belong to a job you can't see." : "Check your connection and try again."}
          </p>
        </div>
      </div>
    );
  }

  const c = candidate;
  const p = c.parsedData || {};
  const name = p.name || c.name;
  const email = p.email || c.email;
  const linkedin = p.linkedin || c.linkedinUrl;
  const meta = STATUS_META[c.status] || STATUS_META[CANDIDATE_STATUS.NEW];
  const choices = statusChoices(c.status);
  const hasParsed = hasUsableParsedData(p);

  return (
    <div className="w-full space-y-6 p-4 md:p-6">
      {/* Profile */}
      <section className={`p-5 md:p-6 ${SURFACE}`}>
        <div className="flex flex-wrap items-start gap-4">
          <Link
            href={backHref}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-base-300 text-base-content/70 transition-colors hover:border-primary/30 hover:text-primary"
            aria-label={backLabel}
            title={backLabel}
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-xl font-bold text-primary">
            {(name || "?").charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <h1 className="text-xl font-bold tracking-tight">{name}</h1>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-base-content/70">
                <span>{email}</span>
                {p.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {p.location}
                  </span>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`badge badge-sm whitespace-nowrap font-semibold ${meta.badge}`}>{meta.label}</span>
              {c.source && <span className={SOFT_PILL}>{sourceLabel(c.source)}</span>}
              <span className={SOFT_PILL}>
                <CalendarDays className="h-3 w-3" /> Applied {new Date(c.appliedAt).toLocaleDateString()}
              </span>
              {job && (
                <Link href={jobHref(job.id)} className={`${PILL} bg-primary/10 text-primary transition-colors hover:bg-primary/20`}>
                  <Briefcase className="h-3 w-3" /> {job.title}
                </Link>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SampleGuard on={sample}>
              <CandidateActions candidate={c} onStatusChange={(_, s) => changeStatus(s)} onChanged={load} />
            </SampleGuard>
            <select
              className={`${SELECT} w-44`}
              aria-label="Status"
              value={c.status}
              onChange={(e) => changeStatus(e.target.value)}
              disabled={busy === "status" || choices.length < 2}
            >
              {choices.map((s) => (
                <option key={s} value={s}>
                  {STATUS_META[s].label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Scores */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricTile label="Fit score" value={score(c.fitScore)} icon={Gauge} />
        <MetricTile label="Interview score" value={score(c.latestInterview?.interviewScore)} icon={Video} />
        <MetricTile label="Final score" value={score(c.finalScore)} icon={Award} />
        <MetricTile label="Experience" value={p.yearsExperience != null ? `${p.yearsExperience} yrs` : "—"} icon={Briefcase} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className={`overflow-hidden ${SURFACE}`}>
            <ScreeningSection candidate={c} onScreen={screen} screening={busy === "screen"} />
          </div>

          <JobPanel
            title="Resume"
            icon={Sparkles}
            action={
              <button className={`${CONTROL} ${CONTROL_ON} h-8 px-3 text-xs disabled:opacity-50`} disabled={busy === "reparse"} onClick={reparse}>
                {busy === "reparse" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {busy === "reparse" ? "Parsing…" : "Re-parse with AI"}
              </button>
            }
          >
            {hasParsed ? (
              <CandidateResume parsed={p} />
            ) : (
              <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <div>
                  <p className="text-sm font-medium text-warning">{p.parseError ? "Resume could not be parsed" : "No resume data extracted yet"}</p>
                  <p className="mt-0.5 text-xs text-base-content/70">
                    Click &quot;Re-parse with AI&quot; to extract information from the resume and cover note.
                  </p>
                </div>
              </div>
            )}
          </JobPanel>

          {c.coverNote && (
            <JobPanel title="Cover note" icon={MessageSquare}>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-base-content/80">{c.coverNote}</p>
            </JobPanel>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <JobPanel title="Contact" icon={UserRound}>
            <div className="-my-2.5 divide-y divide-base-300">
              <ContactRow icon={Mail} label="Email">
                <a href={`mailto:${email}`} className="hover:text-primary">
                  {email}
                </a>
              </ContactRow>
              {p.phone && (
                <ContactRow icon={Phone} label="Phone">
                  <a href={`tel:${p.phone}`} className="hover:text-primary">
                    {p.phone}
                  </a>
                </ContactRow>
              )}
              {linkedin && (
                <ContactRow icon={Linkedin} label="LinkedIn">
                  <a href={external(linkedin)} target="_blank" rel="noopener noreferrer" className="hover:text-primary">
                    {linkedin.replace(/^https?:\/\//, "")}
                  </a>
                </ContactRow>
              )}
              {p.github && (
                <ContactRow icon={Github} label="GitHub">
                  <a href={external(p.github)} target="_blank" rel="noopener noreferrer" className="hover:text-primary">
                    {p.github.replace(/^https?:\/\//, "")}
                  </a>
                </ContactRow>
              )}
              {(c.resumeKey || c.resumeUrl) && (
                <ContactRow icon={FileText} label="Resume">
                  {c.resumeKey ? (
                    <a href={`/api/hiring/candidates/${c.id}/resume`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                      {c.resumeUrl || "Download"}
                    </a>
                  ) : (
                    c.resumeUrl.replace("uploaded:", "")
                  )}
                </ContactRow>
              )}
              {p.availability && (
                <ContactRow icon={CalendarDays} label="Availability">
                  {p.availability}
                </ContactRow>
              )}
            </div>
          </JobPanel>

          {/* Shown only for shortlisted and interview statuses; the box hides itself when the section is empty */}
          <SampleGuard on={sample}>
            <div className={`overflow-hidden empty:hidden ${SURFACE}`}>
              <InterviewInviteSection candidate={c} onChanged={load} sample={sample} />
            </div>
          </SampleGuard>

          <section className={`p-5 ${SURFACE}`}>
            <p className="text-sm font-bold">Remove candidate</p>
            <p className="mt-1 text-xs text-base-content/70">Deletes their application, resume and any interview.</p>
            <button className={`${CONTROL} mt-3 border-error/30 text-error hover:border-error/50 hover:bg-error/10`} onClick={remove}>
              <Trash2 className="h-4 w-4" /> Remove
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function CandidatePage({ params }) {
  return (
    <DashboardShell title="Candidate" activeSection="recruiter-candidates">
      <Suspense
        fallback={
          <div className="flex justify-center py-20">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
          </div>
        }
      >
        <CandidateView candidateId={params.candidateId} />
      </Suspense>
    </DashboardShell>
  );
}
