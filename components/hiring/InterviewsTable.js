"use client";

// The AI interviews list: every job (Interviews page), or one job (its workspace's Interviews step,
// where the job is fixed and its column hidden). Live interviews refresh by themselves.
import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import { Video, Loader2, Radio, ChevronLeft, ChevronRight, CalendarDays, X } from "lucide-react";
import { CONTROL, CONTROL_OFF, IconChip, SELECT, SURFACE, TABLE_HEAD_ROW, TABLE_PANEL, TABLE_ROW } from "@/components/ui/dashboard";
import { INTERVIEW_STATUS, INTERVIEW_STATUS_META, STATUS_META } from "@/libs/hiring/statuses";
import ScoreBadge from "@/app/dashboard/recruiter/components/ScoreBadge";
import { formatDateTime, formatMinutes } from "@/app/dashboard/recruiter/components/format";
import { HIRING_STALE_MS, getJson, hiringKeys } from "./hiringQueries";

const POLL_MS = 15000;
const PAGE_SIZE = 25;

function ScoreCell({ value }) {
  return <span className="tabular-nums">{value ?? "–"}</span>;
}

// `actions` (optional) sit at the right end of the filter row, e.g. the page's Refresh button.
// `sample` (optional, { jobs, interviews }) shows those made-up rows instead of the server's, filtered and paged here;
// their rows don't open (the interviews don't exist).
export default function InterviewsTable({ jobId: fixedJobId = null, refreshKey = 0, actions = null, sample = null }) {
  const router = useRouter();
  const [jobId, setJobId] = useState(fixedJobId || "");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  // Each filter and page is its own entry in the shared cache: going back to a page or a filter you've
  // seen shows it at once, and the rows on screen stay while the next ones load. Live interviews re-read.
  const params = { page, jobId, status, from, to };
  const listQuery = useQuery({
    queryKey: hiringKeys.interviews(params),
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (jobId) qs.set("jobId", jobId);
      if (status) qs.set("status", status);
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      return getJson(`/api/hiring/interviews?${qs}`);
    },
    enabled: !sample,
    staleTime: HIRING_STALE_MS,
    placeholderData: keepPreviousData,
    refetchInterval: (query) => ((query.state.data?.interviews || []).some((r) => r.status === INTERVIEW_STATUS.IN_PROGRESS) ? POLL_MS : false),
  });
  useEffect(() => {
    if (listQuery.isError && !listQuery.data) toast.error(listQuery.error.message || "Failed to load interviews");
  }, [listQuery.isError, listQuery.data, listQuery.error]);

  // Sample rows are filtered and paged here
  // Sample rows are drawn in the browser only: their times come from the clock and dates are written in the
  // browser's language, so a copy drawn on the server wouldn't match (hydration error)
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const sampleView = useMemo(() => {
    if (!sample || !mounted) return null;
    const day = (v) => (v ? String(v).slice(0, 10) : "");
    const matching = sample.interviews.filter(
      (r) => (!jobId || r.jobId === jobId) && (!status || r.status === status) && (!from || day(r.invitedAt) >= from) && (!to || day(r.invitedAt) <= to),
    );
    return { interviews: matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: matching.length, jobs: sample.jobs };
  }, [sample, mounted, jobId, status, from, to, page]);

  const view = sampleView || listQuery.data || {};
  const rows = view.interviews || [];
  const total = view.total || 0;
  const jobs = view.jobs || [];
  const loading = sample ? !mounted : listQuery.isPending;
  const anyLive = !sample && rows.some((r) => r.status === INTERVIEW_STATUS.IN_PROGRESS);

  // The page's Refresh button and the job workspace bump refreshKey
  const firstRefresh = useRef(refreshKey);
  useEffect(() => {
    if (refreshKey !== firstRefresh.current && !sample) listQuery.refetch();
  }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeFilter = (setter) => (e) => {
    setter(e.target.value);
    setPage(1);
  };
  const openRow = (href) => router.push(href);
  // The page's own address, read after the first render so the server and the browser draw the same links
  const [here, setHere] = useState("");
  useEffect(() => setHere(`${window.location.pathname}${window.location.search}`), []);
  // A sample row opens its made-up interview page; "back" returns here
  const rowHref = (r) => {
    if (!sample) return `/dashboard/recruiter/interviews/${r.id}`;
    return `/dashboard/recruiter/interviews/${r.id}?${new URLSearchParams({ back: here, job: r.jobId, jobTitle: r.jobTitle || "" })}`;
  };
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean((!fixedJobId && jobId) || status || from || to);

  return (
    <div className="space-y-5">
      {/* Filters on the left; the page's own actions (Refresh) on the right */}
      <div className="flex flex-wrap items-center gap-2">
        {!fixedJobId && (
          <select id="iv-job" aria-label="Filter by job" className={SELECT} value={jobId} onChange={changeFilter(setJobId)}>
            <option value="">All jobs</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </select>
        )}
        <select id="iv-status" aria-label="Filter by status" className={SELECT} value={status} onChange={changeFilter(setStatus)}>
          <option value="">All statuses</option>
          {Object.entries(INTERVIEW_STATUS_META).map(([value, meta]) => (
            <option key={value} value={value}>
              {meta.label}
            </option>
          ))}
        </select>
        {/* Invited between two dates, as one control */}
        <div className="flex h-9 items-center gap-1.5 rounded-lg border border-base-300 bg-base-100 pl-3 pr-1 text-sm [[data-theme=reachly-dark]_&]:bg-base-200">
          <CalendarDays className="h-4 w-4 shrink-0 text-base-content/60" aria-hidden="true" />
          <span className="font-semibold text-base-content/80">Invited</span>
          <input
            id="iv-from"
            type="date"
            aria-label="Invited from"
            className="h-7 rounded-md bg-transparent px-1 text-sm text-base-content/80 outline-none focus:bg-base-200"
            value={from}
            max={to || undefined}
            onChange={changeFilter(setFrom)}
          />
          <span className="text-base-content/50" aria-hidden="true">
            –
          </span>
          <input
            id="iv-to"
            type="date"
            aria-label="Invited to"
            className="h-7 rounded-md bg-transparent px-1 text-sm text-base-content/80 outline-none focus:bg-base-200"
            value={to}
            min={from || undefined}
            onChange={changeFilter(setTo)}
          />
        </div>
        {filtered && (
          <button
            className={`${CONTROL} ${CONTROL_OFF}`}
            onClick={() => {
              if (!fixedJobId) setJobId("");
              setStatus("");
              setFrom("");
              setTo("");
              setPage(1);
            }}
          >
            <X className="h-4 w-4" aria-hidden="true" /> Clear filters
          </button>
        )}
        <span className="flex-1" />
        {anyLive && (
          <span className="flex items-center gap-1.5 text-xs font-medium text-accent">
            <Radio size={14} className="animate-pulse" /> Live interviews refresh every 15 s
          </span>
        )}
        {actions}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin text-primary" size={24} />
        </div>
      ) : rows.length === 0 ? (
        <div className={`flex flex-col items-center px-6 py-14 text-center ${SURFACE}`}>
          <IconChip icon={Video} size="lg" />
          <p className="mt-4 text-lg font-bold tracking-tight">{filtered ? "No interviews match these filters" : "No interviews yet"}</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-base-content/70">
            {filtered ? "Try clearing a filter." : "Interviews appear here once shortlisted candidates are invited."}
          </p>
        </div>
      ) : (
        <section aria-label="Interviews" className={TABLE_PANEL}>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr className={TABLE_HEAD_ROW}>
                  <th className="pl-5">Candidate</th>
                  {!fixedJobId && <th>Job</th>}
                  <th>Status</th>
                  <th>Invited</th>
                  <th>Started</th>
                  <th>Duration</th>
                  <th className="text-right">Interview</th>
                  <th className="text-right">Communication</th>
                  <th className="pr-5 text-right">Final</th>
                </tr>
              </thead>
              <tbody className="text-sm">
                {rows.map((r) => {
                  const meta = INTERVIEW_STATUS_META[r.status] || { label: r.status, badge: "badge-ghost" };
                  const live = r.status === INTERVIEW_STATUS.IN_PROGRESS;
                  const href = rowHref(r);
                  return (
                    <tr key={r.id} onClick={() => openRow(href)} className={`group cursor-pointer ${TABLE_ROW}`}>
                      <td className="py-3 pl-5">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-xs font-bold uppercase text-primary"
                            aria-hidden="true"
                          >
                            {(r.candidateName || "?").trim().charAt(0)}
                          </span>
                          <div className="min-w-0">
                            <Link
                              href={href}
                              onClick={(e) => e.stopPropagation()}
                              className="block truncate font-semibold transition-colors group-hover:text-primary"
                              aria-label={live ? `Watch ${r.candidateName}'s interview live` : `Open ${r.candidateName}'s interview`}
                            >
                              {r.candidateName}
                            </Link>
                            <p className="truncate text-xs text-base-content/70">{STATUS_META[r.candidateStatus]?.label || r.candidateStatus}</p>
                          </div>
                        </div>
                      </td>
                      {!fixedJobId && <td className="max-w-[14rem] truncate">{r.jobTitle}</td>}
                      <td>
                        <span className={`badge badge-sm whitespace-nowrap ${meta.badge} gap-1`}>
                          {live && <Radio size={11} className="animate-pulse" />}
                          {meta.label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-base-content/80">{formatDateTime(r.invitedAt)}</td>
                      <td className="whitespace-nowrap text-base-content/80">{formatDateTime(r.startedAt)}</td>
                      <td className="whitespace-nowrap text-base-content/80">{r.endedAt ? formatMinutes(r.durationSec) : live ? "running" : "–"}</td>
                      <td className="text-right">
                        <ScoreCell value={r.interviewScore} />
                      </td>
                      <td className="text-right">
                        <ScoreCell value={r.communicationScore} />
                      </td>
                      <td className="pr-5 text-right">
                        {r.finalScore != null ? <ScoreBadge label="" score={r.finalScore} size="badge-sm" title="Final score (0–100)" /> : "–"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {!loading && total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-base-content/70">
            {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
          </span>
          <div className="flex items-center gap-2">
            <button className={`${CONTROL} ${CONTROL_OFF} px-2.5`} disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page">
              <ChevronLeft size={16} />
            </button>
            <span className="px-1 font-semibold text-base-content/80">
              Page {page} of {pages}
            </span>
            <button className={`${CONTROL} ${CONTROL_OFF} px-2.5`} disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page">
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
