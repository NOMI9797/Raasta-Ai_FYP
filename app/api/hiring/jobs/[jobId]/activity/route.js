import { NextResponse } from "next/server";
import { withAuth } from "@/libs/auth-middleware";
import { findJobForUser } from "@/libs/hiring/job-workspace";
import { jobActivityTotals, loadJobActivity } from "@/libs/hiring/job-activity";

// GET /api/hiring/jobs/[jobId]/activity?limit= — the job's timeline, newest first: what you did, what the
// agent did, what the AI worked out and what candidates did
export const GET = withAuth(async (request, { params, user }) => {
  try {
    const job = await findJobForUser(params.jobId, user);
    if (!job) return NextResponse.json({ error: "Job not found" }, { status: 404 });
    const raw = Number(new URL(request.url).searchParams.get("limit"));
    const limit = Number.isFinite(raw) && raw > 0 ? Math.min(Math.floor(raw), 500) : 200;
    const events = await loadJobActivity(job.id, { limit });
    return NextResponse.json({ success: true, events, totals: jobActivityTotals(events) });
  } catch (error) {
    console.error("Job activity error:", error);
    return NextResponse.json({ error: "Could not load the timeline" }, { status: 500 });
  }
}, { requireUser: true });
