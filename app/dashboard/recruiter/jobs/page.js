"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Plus, Briefcase, Search, Award, Users, Video, CheckCircle2 } from "lucide-react";
import { useDialog } from "@/components/ui/DialogProvider";
import DashboardShell from "@/components/layout/DashboardShell";
import { CONTROL, CONTROL_OFF, CONTROL_ON, IconChip, MetricTile, SURFACE } from "@/components/ui/dashboard";
import CreateJobModal from "@/app/dashboard/hiring/components/CreateJobModal";
import JobCard from "@/app/dashboard/hiring/components/JobCard";
import PublishPanel from "../components/PublishPanel";
import { jobHref } from "@/libs/hiring/job-tabs";
import { HIRING_STALE_MS, getJson, hiringKeys, useHiringRefresh } from "@/components/hiring/hiringQueries";


const FILTERS = ["all", "published", "draft", "closed"];

export default function RecruiterJobsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const { confirm } = useDialog();

  const [showCreate, setShowCreate] = useState(false);
  // Bumped after each create so the modal remounts with an empty form
  const [createFormKey, setCreateFormKey] = useState(0);
  const [creating, setCreating] = useState(false);
  const [publishJob, setPublishJob] = useState(null); // job whose publish panel is open
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");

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

  // Kept in the shared cache: coming back to Jobs shows the list at once and refreshes it quietly
  const queryClient = useQueryClient();
  const refresh = useHiringRefresh();
  const jobsQuery = useQuery({
    queryKey: hiringKeys.jobs,
    queryFn: async () => (await getJson("/api/hiring/jobs")).jobs || [],
    enabled: Boolean(session),
    staleTime: HIRING_STALE_MS,
  });
  const jobs = jobsQuery.data || [];
  const loading = jobsQuery.isPending;
  const setJobs = (update) => queryClient.setQueryData(hiringKeys.jobs, (prev = []) => update(prev));
  useEffect(() => {
    if (jobsQuery.isError && !jobsQuery.data) toast.error("Failed to load jobs");
  }, [jobsQuery.isError, jobsQuery.data]);

  const handleCreate = async (payload) => {
    try {
      setCreating(true);
      const res = await fetch("/api/hiring/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setJobs((prev) => [data.job, ...prev]);
      refresh("jobs");
      setShowCreate(false);
      setCreateFormKey((k) => k + 1);
      toast.success("Job created. Next: write and publish its post.");
      // A new job opens at its first step
      router.push(jobHref(data.job.id, "post"));
    } catch (err) {
      toast.error(err.message || "Failed to create job");
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (jobId) => {
    const job = jobs.find((j) => j.id === jobId);
    const ok = await confirm({
      title: `Delete "${job?.title || "this job"}"?`,
      message: "This also deletes all of its candidates, interviews and interview questions. It cannot be undone.",
      confirmText: "Delete job",
      tone: "danger",
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/hiring/jobs/${jobId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
      refresh("candidates"); // its candidates and interviews went with it
      toast.success("Job deleted");
    } catch {
      toast.error("Failed to delete job");
    }
  };

  if (status === "loading") {
    return (
      <DashboardShell title="Jobs" activeSection="recruiter-jobs">
        <div className="flex justify-center py-20">
          <div className="loading loading-spinner loading-lg text-primary" />
        </div>
      </DashboardShell>
    );
  }

  if (!session) return null;

  const counts = Object.fromEntries(FILTERS.map((f) => [f, f === "all" ? jobs.length : jobs.filter((j) => j.status === f).length]));
  const q = query.trim().toLowerCase();
  const shown = jobs
    .filter((j) => filter === "all" || j.status === filter)
    .filter((j) => !q || [j.title, j.location, ...(j.requiredSkills || [])].some((v) => String(v || "").toLowerCase().includes(q)));
  const sum = (k) => jobs.reduce((a, j) => a + (j.counts?.[k] || 0), 0);
  const totals = { applied: sum("applied"), shortlisted: sum("shortlisted"), interviewed: sum("interviewed"), final: sum("final") };

  return (
    <DashboardShell title="Jobs" activeSection="recruiter-jobs">
      {/* Same layout as Home: full width, the page name lives in the top bar */}
      <div className="w-full space-y-6 p-4 md:p-6">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <span className="loading loading-spinner loading-md text-primary" />
          </div>
        ) : jobs.length === 0 ? (
          <div className={`flex flex-col items-center px-6 py-14 text-center ${SURFACE}`}>
            <IconChip icon={Briefcase} size="lg" />
            <p className="mt-4 text-lg font-bold tracking-tight">Create your first job</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-base-content/70">
              Describe the role once. Raasta writes the post, collects applications, screens resumes and runs the first interview.
            </p>
            <button className={`${CONTROL} ${CONTROL_ON} mt-5`} onClick={() => setShowCreate(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" /> New job
            </button>
          </div>
        ) : (
          <>
            {/* Status filters on the left; search and the main action on the right (the tab row on Home) */}
            <div className="flex flex-wrap items-center gap-3">
              <div role="tablist" aria-label="Filter jobs by status" className="flex flex-wrap gap-2">
                {FILTERS.filter((f) => f === "all" || counts[f]).map((f) => (
                  <button
                    key={f}
                    role="tab"
                    aria-selected={filter === f}
                    onClick={() => setFilter(f)}
                    className={`${CONTROL} capitalize ${filter === f ? CONTROL_ON : CONTROL_OFF}`}
                  >
                    {f} <span className={`tabular-nums ${filter === f ? "opacity-80" : "text-base-content/60"}`}>{counts[f]}</span>
                  </button>
                ))}
              </div>
              <span className="flex-1" />
              <label className="flex h-9 w-full items-center gap-2 rounded-lg border border-base-300 bg-base-100 px-3 text-sm transition-colors focus-within:border-primary/50 sm:w-64 [[data-theme=reachly-dark]_&]:bg-base-200">
                <Search className="h-4 w-4 text-base-content/60" aria-hidden="true" />
                <input
                  className="grow bg-transparent outline-none placeholder:text-base-content/50"
                  placeholder="Search jobs or skills"
                  aria-label="Search jobs"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <button className={`${CONTROL} ${CONTROL_ON}`} onClick={() => setShowCreate(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" /> New job
              </button>
            </div>

            <section aria-label="Hiring numbers" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
              <MetricTile icon={Briefcase} label="Jobs" value={jobs.length} />
              <MetricTile icon={Users} label="Applied" value={totals.applied} />
              <MetricTile icon={CheckCircle2} label="Shortlisted" value={totals.shortlisted} />
              <MetricTile icon={Video} label="Interviewed" value={totals.interviewed} />
              <MetricTile icon={Award} label="Finalists" value={totals.final} />
            </section>

            {shown.length === 0 ? (
              <p className={`p-8 text-center text-sm text-base-content/70 ${SURFACE}`}>No job matches.</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {shown.map((job) => (
                  <JobCard key={job.id} job={job} onDelete={handleDelete} onPublish={setPublishJob} />
                ))}
                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="flex min-h-[10rem] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-base-300 text-sm font-semibold text-base-content/70 transition-colors hover:border-primary/40 hover:bg-primary/[0.03] hover:text-primary"
                >
                  <IconChip icon={Plus} /> New job
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {publishJob && (
        <PublishPanel
          key={publishJob.id}
          job={publishJob}
          onClose={() => setPublishJob(null)}
          onChanged={() => refresh("jobs", publishJob?.id)}
        />
      )}

      <CreateJobModal
        key={createFormKey}
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onSubmit={handleCreate}
        isSubmitting={creating}
      />
    </DashboardShell>
  );
}
