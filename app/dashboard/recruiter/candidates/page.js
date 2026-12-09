"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Users, Search, Loader2, Star, XCircle, Eye } from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import { sourceLabel } from "@/components/hiring/sourceLabel";
import { IconChip, MetricTile, SELECT, SURFACE, TABLE_HEAD_ROW, TABLE_PANEL, TABLE_ROW } from "@/components/ui/dashboard";
import { ALL_STATUSES, CANDIDATE_STATUS, MANUAL_TRANSITIONS, STATUS_META } from "@/libs/hiring/statuses";
import { SAMPLE_FALLBACK_JOBS, sampleCandidatesFor } from "@/components/hiring/sampleJobCandidates";
import FitBadge from "../components/FitBadge";
import { HIRING_STALE_MS, getJson, hiringKeys, useHiringRefresh } from "@/components/hiring/hiringQueries";

function statusBadge(status) {
  const meta = STATUS_META[status] || STATUS_META[CANDIDATE_STATUS.NEW];
  return { label: meta.label, color: meta.badge };
}

// The current status plus the moves a recruiter may make from it
function statusChoices(status) {
  return [status, ...(MANUAL_TRANSITIONS[status] || [])].filter((s) => STATUS_META[s]);
}

// Sample rows to preview the table while there are no real candidates.
// Set SAMPLE_CANDIDATES to false (or delete this block) to show the real candidates again.
const SAMPLE_CANDIDATES = false;

function SampleBadge() {
  return <span className="badge badge-sm border-warning/30 bg-warning/10 font-semibold text-warning">Sample data</span>;
}

export default function UnifiedCandidatesPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [jobFilter, setJobFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [updatingId, setUpdatingId] = useState(null);

  useEffect(() => {
    if (status === "loading") return;
    if (!session) {
      router.push("/");
      return;
    }
    const modes = Array.isArray(session.user?.modes) ? session.user.modes : [];
    const isAdmin = session.user?.role === "admin";
    if (!isAdmin && !modes.includes("recruiter")) {
      router.replace("/dashboard/home");
    }
  }, [session, status, router]);

  // Kept in the shared cache (also read by a candidate's page): coming back shows the list at once
  const queryClient = useQueryClient();
  const refresh = useHiringRefresh();
  const listQuery = useQuery({
    queryKey: hiringKeys.candidates(null),
    queryFn: () => getJson("/api/hiring/candidates"),
    enabled: Boolean(session),
    staleTime: HIRING_STALE_MS,
  });
  const loading = listQuery.isPending;
  const realJobs = useMemo(() => listQuery.data?.jobs || [], [listQuery.data]);
  // Sample rows change on this screen only, so they are kept here rather than in the cache
  const [sampleRows, setSampleRows] = useState(null);
  const rows = useMemo(
    () => (SAMPLE_CANDIDATES ? sampleRows || (listQuery.data ? sampleCandidatesFor(realJobs) : []) : listQuery.data?.candidates || []),
    [sampleRows, listQuery.data, realJobs],
  );
  const setRows = (update) =>
    SAMPLE_CANDIDATES
      ? setSampleRows((prev) => update(prev || sampleCandidatesFor(realJobs)))
      : queryClient.setQueryData(hiringKeys.candidates(null), (d) => (d ? { ...d, candidates: update(d.candidates || []) } : d));
  const jobsMap = useMemo(
    () => Object.fromEntries((SAMPLE_CANDIDATES && !realJobs.length ? SAMPLE_FALLBACK_JOBS : realJobs).map((j) => [j.id, j])),
    [realJobs],
  );
  useEffect(() => {
    if (listQuery.isError && !listQuery.data) toast.error(listQuery.error.message);
  }, [listQuery.isError, listQuery.data, listQuery.error]);

  const handleStatusChange = async (candidateId, newStatus) => {
    // Sample rows only change on screen; nothing is sent to the server
    if (SAMPLE_CANDIDATES) {
      setRows((prev) => prev.map((c) => (c.id === candidateId ? { ...c, status: newStatus } : c)));
      toast.success("Status updated (sample data)");
      return;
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
      setRows((prev) => prev.map((c) => (c.id === candidateId ? { ...c, status: newStatus } : c)));
      refresh("candidates");
      toast.success("Status updated");
    } catch (err) {
      toast.error(err.message || "Failed to update");
    } finally {
      setUpdatingId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((c) => {
      if (jobFilter !== "all" && c.jobId !== jobFilter) return false;
      if (sourceFilter !== "all" && (c.source ?? "linkedin") !== sourceFilter) return false;
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (!q) return true;
      return c.name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q);
    });
  }, [rows, jobFilter, sourceFilter, statusFilter, search]);

  const counts = useMemo(
    () => ({
      total: rows.length,
      shortlisted: rows.filter((c) => c.status === CANDIDATE_STATUS.SHORTLISTED).length,
      new: rows.filter((c) => c.status === CANDIDATE_STATUS.NEW).length,
      rejected: rows.filter((c) => c.status === CANDIDATE_STATUS.REJECTED).length,
    }),
    [rows],
  );

  const uniqueSources = useMemo(() => Array.from(new Set(rows.map((c) => c.source ?? "linkedin"))), [rows]);

  if (status === "loading") {
    return (
      <DashboardShell title="Candidates" activeSection="recruiter-candidates">
        <div className="flex justify-center py-20">
          <div className="loading loading-spinner loading-lg text-primary" />
        </div>
      </DashboardShell>
    );
  }
  if (!session) return null;

  return (
    <DashboardShell title="Candidates" activeSection="recruiter-candidates">
      {/* Same layout as Home and Jobs: full width, the page name lives in the top bar */}
      <div className="w-full space-y-6 p-4 md:p-6">
        {/* Filters on the left, search on the right */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-2">
            <select className={SELECT} aria-label="Filter by job" value={jobFilter} onChange={(e) => setJobFilter(e.target.value)}>
              <option value="all">All jobs</option>
              {Object.values(jobsMap).map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
            <select className={SELECT} aria-label="Filter by source" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
              <option value="all">All sources</option>
              {uniqueSources.map((s) => (
                <option key={s} value={s}>
                  {sourceLabel(s)}
                </option>
              ))}
            </select>
            <select className={SELECT} aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All statuses</option>
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_META[s].label}
                </option>
              ))}
            </select>
          </div>
          {SAMPLE_CANDIDATES && <SampleBadge />}
          <span className="flex-1" />
          <label className="flex h-9 w-full items-center gap-2 rounded-lg border border-base-300 bg-base-100 px-3 text-sm transition-colors focus-within:border-primary/50 sm:w-72 [[data-theme=reachly-dark]_&]:bg-base-200">
            <Search className="h-4 w-4 text-base-content/60" aria-hidden="true" />
            <input
              className="grow bg-transparent outline-none placeholder:text-base-content/50"
              placeholder="Search by name or email"
              aria-label="Search candidates"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>

        <section aria-label="Candidate numbers" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <MetricTile icon={Users} label="Total" value={counts.total} loading={loading} />
          <MetricTile icon={Eye} label="New" value={counts.new} loading={loading} />
          <MetricTile icon={Star} label="Shortlisted" value={counts.shortlisted} loading={loading} />
          <MetricTile icon={XCircle} label="Rejected" value={counts.rejected} loading={loading} />
        </section>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <div className={`flex flex-col items-center px-6 py-14 text-center ${SURFACE}`}>
            <IconChip icon={Users} size="lg" />
            <p className="mt-4 text-lg font-bold tracking-tight">{rows.length ? "No candidates match your filters" : "No candidates yet"}</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-base-content/70">
              {rows.length
                ? "Change the job, source or status filter, or clear the search."
                : "Everyone who applies to your jobs, from LinkedIn, Rozee.pk and the apply form, shows up here."}
            </p>
          </div>
        ) : (
          <section aria-label="Candidates" className={TABLE_PANEL}>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr className={TABLE_HEAD_ROW}>
                    <th className="pl-5">Candidate</th>
                    <th>Job</th>
                    <th>Source</th>
                    <th>Fit</th>
                    <th>Status</th>
                    <th className="pr-5">Applied</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {filtered.map((c) => {
                    const badge = statusBadge(c.status);
                    const job = jobsMap[c.jobId];
                    const source = c.source ?? "linkedin";
                    const choices = statusChoices(c.status);
                    const open = () => {
                      if (!c.jobId) return;
                      router.push(`/dashboard/recruiter/candidates/${c.id}`);
                    };
                    return (
                      <tr key={c.id} onClick={open} className={`group ${TABLE_ROW} ${c.jobId ? "cursor-pointer" : ""}`}>
                        <td className="py-3 pl-5">
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-xs font-bold uppercase text-primary"
                              aria-hidden="true"
                            >
                              {(c.name || "?").trim().charAt(0)}
                            </span>
                            <div className="min-w-0">
                              <button
                                type="button"
                                className="block max-w-full truncate text-left font-semibold transition-colors group-hover:text-primary"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  open();
                                }}
                                aria-label={`Open ${c.name}`}
                              >
                                {c.name}
                              </button>
                              <div className="truncate text-xs text-base-content/70">{c.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="max-w-[14rem] truncate">{job?.title ?? "—"}</td>
                        <td className="whitespace-nowrap text-base-content/80">{sourceLabel(source)}</td>
                        <td>
                          <FitBadge candidate={c} size="badge-sm" />
                        </td>
                        <td>
                          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                            <span className="w-[7.5rem] shrink-0">
                              <span className={`badge badge-sm whitespace-nowrap ${badge.color}`}>{badge.label}</span>
                            </span>
                            {choices.length > 1 && (
                              <select
                                className="select select-bordered select-xs h-7 min-h-7 w-32 rounded-md border-base-300 font-medium"
                                aria-label={`Change status for ${c.name}`}
                                value={c.status}
                                onChange={(e) => handleStatusChange(c.id, e.target.value)}
                                disabled={updatingId === c.id}
                              >
                                {choices.map((s) => (
                                  <option key={s} value={s}>
                                    {s === c.status ? "Move to…" : STATUS_META[s].label}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap pr-5 text-xs text-base-content/70">
                          {c.appliedAt ? new Date(c.appliedAt).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </DashboardShell>
  );
}
