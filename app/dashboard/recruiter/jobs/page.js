"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useCallback } from "react";
import toast from "react-hot-toast";
import { Plus, Briefcase, Search, Award, Users, Video, CheckCircle2 } from "lucide-react";
import { useDialog } from "@/components/ui/DialogProvider";
import GuidanceStrip from "@/components/system/GuidanceStrip";
import DashboardShell from "@/components/layout/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
import StatTile from "@/components/ui/StatTile";
import CreateJobModal from "@/app/dashboard/hiring/components/CreateJobModal";
import JobCard from "@/app/dashboard/hiring/components/JobCard";
import PublishPanel from "../components/PublishPanel";
import { jobHref } from "@/libs/hiring/job-tabs";


const FILTERS = ["all", "published", "draft", "closed"];

export default function RecruiterJobsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const { confirm } = useDialog();

  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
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

  const fetchJobs = useCallback(async ({ quiet = false } = {}) => {
    try {
      if (!quiet) setLoading(true);
      const res = await fetch("/api/hiring/jobs");
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error);
      setJobs(data.jobs || []);
    } catch {
      toast.error("Failed to load jobs");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session) fetchJobs();
  }, [session, fetchJobs]);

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
      <div className="p-4 md:p-6 space-y-6 max-w-7xl">
        <PageHeader
          icon={Briefcase}
          title="Jobs"
          description="Each job holds its whole hiring pipeline. Open one to publish, screen, interview and decide, by hand or with the agent."
        />

        <GuidanceStrip feature="screening" showNext />

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <span className="loading loading-spinner loading-md text-primary" />
          </div>
        ) : jobs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-base-300 bg-base-100 p-12 text-center">
            <Briefcase className="mx-auto h-10 w-10 text-base-content/30" aria-hidden="true" />
            <p className="mt-3 text-lg font-semibold">Create your first job</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-base-content/60">
              Describe the role once. Raasta writes the post, collects applications, screens resumes and runs the first interview.
            </p>
            <button className="btn btn-primary btn-sm mt-5 gap-1" onClick={() => setShowCreate(true)}>
              <Plus className="h-4 w-4" /> New job
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
              <StatTile icon={Briefcase} label="Jobs" value={jobs.length} sub={`${counts.published} published · ${counts.draft} draft`} />
              <StatTile icon={Users} label="Applied" value={totals.applied} />
              <StatTile icon={CheckCircle2} label="Shortlisted" value={totals.shortlisted} />
              <StatTile icon={Video} label="Interviewed" value={totals.interviewed} tone={totals.interviewed ? "text-info" : ""} />
              <StatTile icon={Award} label="Final shortlist" value={totals.final} tone={totals.final ? "text-success" : ""} />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div role="tablist" aria-label="Filter jobs by status" className="flex flex-wrap gap-1">
                {FILTERS.filter((f) => f === "all" || counts[f]).map((f) => (
                  <button
                    key={f}
                    role="tab"
                    aria-selected={filter === f}
                    onClick={() => setFilter(f)}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors ${
                      filter === f ? "bg-primary text-primary-content" : "bg-base-200 text-base-content/70 hover:bg-base-300"
                    }`}
                  >
                    {f} <span className="tabular-nums opacity-70">{counts[f]}</span>
                  </button>
                ))}
              </div>
              <span className="flex-1" />
              <label className="input input-bordered input-sm flex w-full items-center gap-2 sm:w-60">
                <Search className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
                <input className="grow" placeholder="Search jobs or skills" aria-label="Search jobs" value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              <button className="btn btn-primary btn-sm gap-1" onClick={() => setShowCreate(true)}>
                <Plus className="h-4 w-4" /> New job
              </button>
            </div>

            {shown.length === 0 ? (
              <p className="rounded-xl border border-dashed border-base-300 bg-base-100 p-8 text-center text-sm text-base-content/60">No job matches.</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {shown.map((job) => (
                  <JobCard key={job.id} job={job} onDelete={handleDelete} onPublish={setPublishJob} />
                ))}
                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="flex min-h-[14rem] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-base-300 text-sm text-base-content/60 transition-colors hover:border-primary/50 hover:text-primary"
                >
                  <Plus className="h-6 w-6" /> New job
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
          onChanged={() => fetchJobs({ quiet: true })}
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
