"use client";

// One job's candidates by stage, as a board: drag a card to another column, or use its Move menu.
// Only the moves the hiring flow allows are accepted (libs/hiring/statuses.js).

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import toast from "react-hot-toast";
import { Loader2, Video } from "lucide-react";
import { KANBAN_STAGES, MANUAL_TRANSITIONS, STATUS_META, allowedMovesToStage } from "@/libs/hiring/statuses";
import ScoreBadge from "@/app/dashboard/recruiter/components/ScoreBadge";
import { HIRING_STALE_MS, getJson, hiringKeys, useHiringRefresh } from "./hiringQueries";

// Column accents (a dot beside the title), one per stage in KANBAN_STAGES
const STAGE_ACCENT = {
  applied: "bg-info",
  shortlisted: "bg-primary",
  interview: "bg-secondary",
  evaluation: "bg-accent",
  decision: "bg-success",
  closed: "bg-base-content/30",
};

// What to say when a card can't be dropped into a column
const NO_MOVE_HINT = {
  interview: "Interview invites are sent from the candidate: use “Send interview invite” in the job's Interviews step.",
  evaluation: "Candidates move here by themselves when their interview ends.",
};

const stageOf = (status) => STATUS_META[status]?.stage || "applied";

// The score that says the most about a candidate right now: final, then interview, then resume fit
function bestScore(c) {
  if (c.finalScore != null) return { label: "Final", score: c.finalScore };
  if (c.latestInterview?.interviewScore != null) return { label: "Interview", score: c.latestInterview.interviewScore };
  if (c.fitScore != null) return { label: "Fit", score: c.fitScore };
  return null;
}

export default function PipelineBoard({ jobId, refreshKey = 0, sample = null }) {
  const [draggedId, setDraggedId] = useState(null);
  const [overStage, setOverStage] = useState(null);
  const [menu, setMenu] = useState(null); // { candidateId, options, x, y }
  // A name opens the candidate's page; its back button returns to the Board
  const candidateHref = (id) => {
    const qs = new URLSearchParams({ back: `/dashboard/recruiter/jobs/${jobId}?tab=board` });
    if (sample) qs.set("job", jobId);
    return `/dashboard/recruiter/candidates/${id}?${qs}`;
  };

  // The job's candidates from the shared cache (the same entry the step lists read): the board shows at once
  // when you come back, and only the first read ever shows a spinner
  const queryClient = useQueryClient();
  const refresh = useHiringRefresh();
  const boardQuery = useQuery({
    queryKey: hiringKeys.candidates(jobId),
    queryFn: async () => (await getJson(`/api/hiring/candidates?jobId=${jobId}`)).candidates || [],
    enabled: !sample && Boolean(jobId),
    staleTime: HIRING_STALE_MS,
  });
  const [sampleRows, setSampleRows] = useState(sample);
  const rows = useMemo(() => (sample ? sampleRows || [] : boardQuery.data || []), [sample, sampleRows, boardQuery.data]);
  const loading = !sample && boardQuery.isPending;
  const setRows = (update) =>
    sample ? setSampleRows((prev) => update(prev || [])) : queryClient.setQueryData(hiringKeys.candidates(jobId), (prev = []) => update(prev));
  useEffect(() => {
    if (boardQuery.isError && !boardQuery.data) toast.error(boardQuery.error.message || "Failed to load pipeline");
  }, [boardQuery.isError, boardQuery.data, boardQuery.error]);
  // The workspace bumps refreshKey when the agent has moved things on
  const firstKey = useRef(refreshKey);
  useEffect(() => {
    if (refreshKey !== firstKey.current && !sample) boardQuery.refetch();
  }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const byStage = useMemo(() => {
    const grouped = Object.fromEntries(KANBAN_STAGES.map((s) => [s.value, []]));
    for (const c of rows) (grouped[stageOf(c.status)] || grouped.applied).push(c);
    return grouped;
  }, [rows]);

  const moveCandidate = async (candidateId, newStatus) => {
    const prev = rows.find((r) => r.id === candidateId);
    if (!prev || prev.status === newStatus) return;
    setRows((rs) => rs.map((r) => (r.id === candidateId ? { ...r, status: newStatus } : r)));
    if (sample) {
      toast.success(`Moved to ${STATUS_META[newStatus].label} (sample data)`);
      return;
    }
    try {
      const res = await fetch(`/api/hiring/candidates/${candidateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error);
      toast.success(`Moved to ${STATUS_META[newStatus].label}`);
      refresh("candidates", jobId); // the funnel, the other steps and the Candidates page follow
    } catch (err) {
      toast.error(err.message || "Failed to move candidate");
      setRows((rs) => rs.map((r) => (r.id === candidateId ? { ...r, status: prev.status } : r)));
    }
  };

  // Dropping a card on a column: apply the only allowed status, ask when there are several, refuse when none
  const handleDrop = (event, stage) => {
    event.preventDefault();
    setOverStage(null);
    const candidate = rows.find((r) => r.id === draggedId);
    setDraggedId(null);
    if (!candidate || stageOf(candidate.status) === stage) return;
    const options = allowedMovesToStage(candidate.status, stage);
    const stageLabel = KANBAN_STAGES.find((s) => s.value === stage)?.label || stage;
    if (options.length === 0) {
      toast.error(NO_MOVE_HINT[stage] || `A candidate who is “${STATUS_META[candidate.status].label}” can't be moved to ${stageLabel}.`);
    } else if (options.length === 1) {
      moveCandidate(candidate.id, options[0]);
    } else {
      setMenu({ candidateId: candidate.id, options, x: event.clientX, y: event.clientY });
    }
  };

  return (
    <>
      <div className="flex h-[70vh] min-h-[28rem] flex-col gap-4">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 gap-4 overflow-x-auto pb-2">
            {KANBAN_STAGES.map((stage) => (
              <div
                key={stage.value}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (overStage !== stage.value) setOverStage(stage.value);
                }}
                onDragLeave={() => setOverStage((s) => (s === stage.value ? null : s))}
                onDrop={(e) => handleDrop(e, stage.value)}
                className={`flex min-h-0 w-64 shrink-0 flex-1 flex-col rounded-2xl border border-base-300 bg-base-200/50 transition-shadow [[data-theme=reachly-dark]_&]:bg-base-300/20 ${
                  overStage === stage.value && draggedId ? "ring-2 ring-primary" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2 px-4 py-3">
                  <h2 className="flex items-center gap-2 text-sm font-bold tracking-tight">
                    <span className={`h-2 w-2 rounded-full ${STAGE_ACCENT[stage.value]}`} aria-hidden="true" />
                    {stage.label}
                  </h2>
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-base-100 px-1.5 text-xs font-semibold tabular-nums text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-200">
                    {byStage[stage.value].length}
                  </span>
                </div>
                <div className="flex-1 space-y-2 overflow-y-auto px-2.5 pb-2.5">
                  {byStage[stage.value].length === 0 ? (
                    <p className="rounded-xl border border-dashed border-base-300 py-6 text-center text-xs text-base-content/60">No candidates here</p>
                  ) : (
                    byStage[stage.value].map((c) => {
                      const best = bestScore(c);
                      const moves = MANUAL_TRANSITIONS[c.status] || [];
                      const meta = STATUS_META[c.status];
                      return (
                        <div
                          key={c.id}
                          draggable
                          onDragStart={() => setDraggedId(c.id)}
                          onDragEnd={() => {
                            setDraggedId(null);
                            setOverStage(null);
                          }}
                          className={`cursor-grab space-y-2 rounded-xl border border-base-300 bg-base-100 p-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors hover:border-primary/30 [[data-theme=reachly-dark]_&]:bg-base-200 ${
                            draggedId === c.id ? "opacity-50" : ""
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/[0.08] text-xs font-bold uppercase text-primary"
                                aria-hidden="true"
                              >
                                {(c.name || "?").trim().charAt(0)}
                              </span>
                              <Link
                                href={candidateHref(c.id)}
                                draggable={false}
                                className="block truncate text-sm font-bold tracking-tight transition-colors hover:text-primary"
                                title="Open the candidate"
                              >
                                {c.name}
                              </Link>
                            </div>
                            {best && <ScoreBadge label={best.label} score={best.score} />}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`badge badge-sm whitespace-nowrap ${meta?.badge || "badge-ghost"}`}>{meta?.label || c.status}</span>
                            {c.latestInterview && (
                              <Link
                                href={`/dashboard/recruiter/interviews/${c.latestInterview.id}`}
                                className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
                                draggable={false}
                                title="Open the interview"
                                onClick={(e) => {
                                  if (!sample) return;
                                  e.preventDefault();
                                  toast("Sample candidates have no interview to open (sample data)", { icon: "ℹ️" });
                                }}
                              >
                                <Video size={11} /> Interview
                              </Link>
                            )}
                          </div>
                          {moves.length > 0 && (
                            <select
                              className="select select-xs h-8 min-h-8 w-full rounded-lg border-base-300 bg-base-100 text-xs font-medium text-base-content/80 focus:border-primary/50 focus:outline-none [[data-theme=reachly-dark]_&]:bg-base-200"
                              aria-label={`Move ${c.name}`}
                              value=""
                              onChange={(e) => e.target.value && moveCandidate(c.id, e.target.value)}
                            >
                              <option value="">Move to…</option>
                              {moves.map((s) => (
                                <option key={s} value={s}>
                                  {STATUS_META[s].label}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {menu && (
        <>
          <button className="fixed inset-0 z-40 cursor-default" aria-label="Close menu" onClick={() => setMenu(null)} />
          <ul
            className="fixed z-50 w-52 rounded-xl border border-base-300 bg-base-100 py-1 text-sm shadow-lg [[data-theme=reachly-dark]_&]:bg-base-200"
            style={{ left: Math.min(menu.x, window.innerWidth - 220), top: Math.min(menu.y, window.innerHeight - 160) }}
            role="menu"
          >
            <li className="px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-base-content/60">Move to</li>
            {menu.options.map((s) => (
              <li key={s} role="none">
                <button
                  role="menuitem"
                  className="flex w-full items-center px-3 py-2 text-left hover:bg-base-200"
                  onClick={() => {
                    moveCandidate(menu.candidateId, s);
                    setMenu(null);
                  }}
                >
                  {STATUS_META[s].label}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
