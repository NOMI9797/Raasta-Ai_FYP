"use client";

// The candidates of one job, as the job workspace shows them in a step: Screening shows the applied
// stage, Shortlist the shortlisted and closed ones, and so on. Each card opens the candidate's page
// (resume, AI screening, interview invite, actions; docs/ai-hiring/12-recruiter-ui.md §3).

import { useState, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2, Users, ChevronRight, Sparkles, AlertCircle, MapPin, Gauge, ListChecks } from "lucide-react";
import toast from "react-hot-toast";
import { CANDIDATE_STATUS, KANBAN_STAGES, MANUAL_TRANSITIONS, STATUS_META } from "@/libs/hiring/statuses";
import FitBadge, { fitState } from "@/app/dashboard/recruiter/components/FitBadge";
import ScoreBadge from "@/app/dashboard/recruiter/components/ScoreBadge";
import CandidateActions from "@/app/dashboard/recruiter/components/CandidateActions";
import { formatAgo, formatUntil } from "@/app/dashboard/recruiter/components/format";
import { CONTROL, CONTROL_OFF, CONTROL_ON, IconChip, SELECT } from "@/components/ui/dashboard";
import { sourceLabel } from "./sourceLabel";
import { hasUsableParsedData } from "./CandidateResume";
import { HIRING_STALE_MS, getJson, hiringKeys, useHiringRefresh } from "./hiringQueries";

// The dashboard design: white cards, hairline borders, soft pills, one indigo accent
const CARD =
  "overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors hover:border-primary/30 [[data-theme=reachly-dark]_&]:bg-base-200";
const PILL = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold";
const DISABLED = "disabled:cursor-not-allowed disabled:opacity-50";
// Small text buttons inside a card (contact links, row actions)
const LINK_BTN =
  "inline-flex h-8 items-center gap-1.5 rounded-lg border border-base-300 bg-base-100 px-2.5 text-xs font-semibold text-base-content/80 transition-colors hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200";

// Statuses where the row offers a "Screen" action (docs/ai-hiring/12-recruiter-ui.md §3)
const SCREENABLE = [CANDIDATE_STATUS.NEW, CANDIDATE_STATUS.SCREENED, CANDIDATE_STATUS.REVIEWED];
const POLL_MS = 5000;

function statusBadge(status) {
  const meta = STATUS_META[status] || STATUS_META[CANDIDATE_STATUS.NEW];
  return { label: meta.label, color: meta.badge };
}

// The current status plus the moves a recruiter may make from it
function statusChoices(status) {
  return [status, ...(MANUAL_TRANSITIONS[status] || [])].filter((s) => STATUS_META[s]);
}

/**
 * @param jobId   the job
 * @param stages  pipeline stages to show (KANBAN_STAGES values); all when null
 * @param actions bulk buttons to offer: "screen" (screen every new applicant), "shortlist" (re-run the shortlist)
 * @param refreshKey re-read when it changes (the workspace bumps it when the agent has moved things on)
 * @param emptyText what to say when nobody is in these stages yet
 * @param sample made-up candidates to show instead of the job's real ones; changes stay on this screen
 */
// Stops clicks on buttons and links inside (in the capture phase) so a sample candidate never reaches the server.
function SampleGuard({ on, onBlocked, children }) {
  if (!on) return children;
  return (
    <div
      className="contents"
      onClickCapture={(e) => {
        if (!e.target.closest("button, a, input, select, textarea")) return;
        e.preventDefault();
        e.stopPropagation();
        onBlocked();
      }}
    >
      {children}
    </div>
  );
}

export default function JobCandidates({ jobId, stages = null, actions = [], refreshKey = 0, emptyText = "No candidates here yet", sample = null }) {
  const [updatingId, setUpdatingId] = useState(null);
  // A card opens the candidate's own page; its back button returns to this step
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const openCandidate = (c) => {
    const here = `${pathname}${searchParams.toString() ? `?${searchParams}` : ""}`;
    const qs = new URLSearchParams({ back: here });
    if (sample) qs.set("job", jobId); // a sample candidate is shown on this job
    router.push(`/dashboard/recruiter/candidates/${c.id}?${qs}`);
  };
  const [filter, setFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [screeningIds, setScreeningIds] = useState(new Set());
  const [bulkAction, setBulkAction] = useState(null);

  // The job's candidates, in the shared cache (the Board and the other steps read the same entry), so a
  // step you come back to shows at once; while a screening is queued it re-reads every few seconds
  const queryClient = useQueryClient();
  const refresh = useHiringRefresh();
  const listQuery = useQuery({
    queryKey: hiringKeys.candidates(jobId),
    queryFn: async () => (await getJson(`/api/hiring/candidates?jobId=${jobId}`)).candidates || [],
    enabled: !sample && Boolean(jobId),
    staleTime: HIRING_STALE_MS,
    refetchInterval: (query) => ((query.state.data || []).some((c) => ["queued", "stalled"].includes(fitState(c))) ? POLL_MS : false),
  });
  // Sample candidates change on this screen only
  const [sampleList, setSampleList] = useState(sample);
  const candidateList = sample ? sampleList || [] : listQuery.data || [];
  const loading = !sample && listQuery.isPending;
  const loadError = !sample && listQuery.isError && !listQuery.data ? listQuery.error.message || "Failed to load candidates" : "";
  const setCandidateList = (update) =>
    sample ? setSampleList((prev) => update(prev || [])) : queryClient.setQueryData(hiringKeys.candidates(jobId), (prev = []) => update(prev));
  // After a change: this list and everything that counts these candidates
  const fetchCandidates = () => (sample ? undefined : refresh("candidates", jobId));

  // The workspace bumps refreshKey when the agent has moved things on
  const firstKey = useRef(refreshKey);
  useEffect(() => {
    if (refreshKey !== firstKey.current && !sample) listQuery.refetch();
  }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const sampleOnly = (what) => toast(`${what} (sample data)`, { icon: "ℹ️" });

  const handleScreen = async (candidate) => {
    if (sample) return sampleOnly("Screening is not run on sample candidates");
    setScreeningIds((ids) => new Set(ids).add(candidate.id));
    try {
      const res = await fetch(`/api/hiring/candidates/${candidate.id}/screen`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success("Screening queued");
      await fetchCandidates();
    } catch (err) {
      toast.error(err.message || "Failed to queue screening");
    } finally {
      setScreeningIds((ids) => {
        const next = new Set(ids);
        next.delete(candidate.id);
        return next;
      });
    }
  };

  const screenAllNew = async () => {
    if (sample) return sampleOnly("Screening is not run on sample candidates");
    setBulkAction("screen");
    try {
      const res = await fetch(`/api/hiring/jobs/${jobId}/screen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(data.queued ? `Queued ${data.queued} candidate(s) for screening` : "No new candidates to screen");
      await fetchCandidates();
    } catch (err) {
      toast.error(err.message || "Failed to queue screening");
    } finally {
      setBulkAction(null);
    }
  };

  const rerunShortlist = async () => {
    if (sample) return sampleOnly("The shortlist is not re-run on sample candidates");
    setBulkAction("shortlist");
    try {
      const res = await fetch(`/api/hiring/jobs/${jobId}/shortlist`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(`Shortlist updated: ${data.shortlisted} shortlisted, ${data.notShortlisted} not shortlisted`);
      await fetchCandidates();
    } catch (err) {
      toast.error(err.message || "Failed to run shortlist");
    } finally {
      setBulkAction(null);
    }
  };

  const handleStatusChange = async (candidateId, newStatus) => {
    if (sample) {
      setCandidateList((prev) => prev.map((c) => (c.id === candidateId ? { ...c, status: newStatus } : c)));
      return sampleOnly("Status changed on this screen only");
    }
    setUpdatingId(candidateId);
    try {
      const res = await fetch(`/api/hiring/candidates/${candidateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setCandidateList((prev) => prev.map((c) => (c.id === candidateId ? { ...c, status: newStatus } : c)));
      fetchCandidates();
      toast.success("Status updated");
    } catch (err) {
      toast.error(err.message || "Failed to update status");
    } finally {
      setUpdatingId(null);
    }
  };

  const stageOf = (c) => STATUS_META[c.status]?.stage || "applied";
  const stageList = stages || KANBAN_STAGES.map((s) => s.value);
  const inStages = candidateList.filter((c) => stageList.includes(stageOf(c)));
  const filtered = (filter === "all" ? inStages : inStages.filter((c) => stageOf(c) === filter))
    .slice()
    .sort((a, b) =>
      sortBy === "fit"
        ? (b.fitScore ?? -1) - (a.fitScore ?? -1) || new Date(a.appliedAt) - new Date(b.appliedAt)
        : new Date(b.appliedAt) - new Date(a.appliedAt),
    );
  const stageCount = (stage) => inStages.filter((c) => stageOf(c) === stage).length;
  const stageLabel = (stage) => KANBAN_STAGES.find((s) => s.value === stage)?.label || stage;
  const newCount = candidateList.filter((c) => c.status === CANDIDATE_STATUS.NEW).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-error/30 bg-error/5 p-8 text-center text-sm">
        <AlertCircle className="mb-2 h-6 w-6 text-error" />
        <p className="font-semibold">{loadError}</p>
        <button className={`${CONTROL} ${CONTROL_OFF} mt-3`} onClick={() => listQuery.refetch()}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {actions.includes("screen") && (
          <button
            className={`${CONTROL} ${CONTROL_ON} ${DISABLED}`}
            onClick={screenAllNew}
            disabled={bulkAction !== null || newCount === 0}
            title="Queue AI screening for every new applicant"
          >
            {bulkAction === "screen" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gauge className="h-4 w-4" />}
            Screen all new{newCount ? ` (${newCount})` : ""}
          </button>
        )}
        {actions.includes("shortlist") && (
          <button
            className={`${CONTROL} ${CONTROL_ON} ${DISABLED}`}
            onClick={rerunShortlist}
            disabled={bulkAction !== null}
            title="Shortlist screened candidates using the current settings"
          >
            {bulkAction === "shortlist" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ListChecks className="h-4 w-4" />}
            Run the shortlist
          </button>
        )}
        {stageList.length > 1 && (
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter by stage">
            {["all", ...stageList].map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                className={`${CONTROL} whitespace-nowrap ${filter === f ? CONTROL_ON : CONTROL_OFF}`}
                onClick={() => setFilter(f)}
              >
                {f === "all" ? "All" : stageLabel(f)}
                <span className={`tabular-nums ${filter === f ? "opacity-80" : "text-base-content/60"}`}>{f === "all" ? inStages.length : stageCount(f)}</span>
              </button>
            ))}
          </div>
        )}
        <select className={`${SELECT} ml-auto`} aria-label="Sort candidates" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
          <option value="newest">Newest first</option>
          <option value="fit">Best fit first</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center py-12 text-center">
          <IconChip icon={Users} size="lg" />
          <p className="mt-4 text-lg font-bold tracking-tight">{filter !== "all" || candidateList.length > 0 ? "Nobody at this step" : "No candidates yet"}</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-base-content/70">
            {filter !== "all"
              ? `Nobody in "${stageLabel(filter)}"`
              : candidateList.length > 0
                ? `Nobody is at this step right now. ${candidateList.length === 1 ? "This job's candidate is" : `All ${candidateList.length} of this job's candidates are`} at other steps (see the Board).`
                : emptyText}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((c) => {
            const badge = statusBadge(c.status);
            const p = c.parsedData || {};
            const hasParsed = hasUsableParsedData(p);

            const displayName = p.name || c.name;
            const displayEmail = p.email || c.email;
            const displayLocation = p.location || null;

            return (
              <div key={c.id} className={CARD}>
                <div
                  className="group flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5 transition-colors hover:bg-base-200/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary md:px-5 [[data-theme=reachly-dark]_&]:hover:bg-base-300/20"
                  role="button"
                  tabIndex={0}
                  aria-label={`${displayName}, ${badge.label}. Open the candidate`}
                  onClick={() => openCandidate(c)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openCandidate(c);
                    }
                  }}
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-sm font-bold text-primary">
                    {displayName?.charAt(0)?.toUpperCase() || "?"}
                  </div>

                  <div className="flex-1 min-w-[10rem]">
                    <p className="truncate text-sm font-semibold transition-colors group-hover:text-primary">{displayName}</p>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="truncate text-xs text-base-content/70">{displayEmail}</p>
                      {displayLocation && (
                        <p className="flex items-center gap-0.5 text-xs text-base-content/70">
                          <MapPin className="h-3 w-3" />
                          {displayLocation}
                        </p>
                      )}
                    </div>
                    {c.status === CANDIDATE_STATUS.INTERVIEW_INVITED && c.latestInterview && (
                      <p className="text-[11px] text-base-content/70">
                        Invited {formatAgo(c.latestInterview.invitedAt)} · {formatUntil(c.latestInterview.expiresAt)}
                      </p>
                    )}
                  </div>

                  {hasParsed && (
                    <span className={`hidden sm:inline-flex ${PILL} bg-success/10 text-success`}>
                      <Sparkles className="h-3 w-3" /> AI parsed
                    </span>
                  )}

                  {c.source && c.source !== "linkedin" && (
                    <span className="text-xs text-base-content/70" title="Where the application came from">
                      {sourceLabel(c.source)}
                    </span>
                  )}

                  <FitBadge candidate={c} size="badge-xs" />
                  <ScoreBadge label="Interview" score={c.latestInterview?.interviewScore} />
                  <ScoreBadge label="Final" score={c.finalScore} />

                  <span className={`badge badge-sm whitespace-nowrap font-semibold ${badge.color}`}>{badge.label}</span>

                  {SCREENABLE.includes(c.status) && (
                    <button
                      className={`${LINK_BTN} ${DISABLED}`}
                      title={c.fitScore != null ? "Re-screen" : "Screen"}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleScreen(c);
                      }}
                      disabled={screeningIds.has(c.id) || fitState(c) === "queued"}
                    >
                      <Gauge className="h-3.5 w-3.5" />
                      <span className="hidden md:inline">{c.fitScore != null ? "Re-screen" : "Screen"}</span>
                    </button>
                  )}

                  <SampleGuard on={!!sample} onBlocked={() => sampleOnly("Not available for sample candidates")}>
                    <CandidateActions candidate={c} onStatusChange={handleStatusChange} onChanged={fetchCandidates} />
                  </SampleGuard>

                  <select
                    className="select select-bordered select-xs h-8 min-h-8 w-36 rounded-lg border-base-300 font-medium"
                    aria-label={`Status for ${displayName}`}
                    value={c.status}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => handleStatusChange(c.id, e.target.value)}
                    disabled={updatingId === c.id || statusChoices(c.status).length < 2}
                  >
                    {statusChoices(c.status).map((s) => (
                      <option key={s} value={s}>
                        {STATUS_META[s].label}
                      </option>
                    ))}
                  </select>

                  <ChevronRight className="h-4 w-4 shrink-0 text-base-content/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
