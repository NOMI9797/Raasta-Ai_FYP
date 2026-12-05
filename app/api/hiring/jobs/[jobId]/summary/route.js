import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/libs/db";
import { users } from "@/libs/schema";
import { withAuth } from "@/libs/auth-middleware";
import { findJobForUser, loadJobSummary } from "@/libs/hiring/job-workspace";
import { RECRUITER_STEPS } from "@/libs/agent/recruiter-agent";

// GET /api/hiring/jobs/[jobId]/summary — the job workspace header: funnel, next step, tab badges and the
// job's agent (its active run with steps, its saved settings, and requests waiting for the person)
export const GET = withAuth(async (request, { params, user }) => {
  try {
    const job = await findJobForUser(params.jobId, user);
    if (!job) return NextResponse.json({ error: "Job not found" }, { status: 404 });
    const summary = await loadJobSummary(job);
    // Admins can open every job; say whose it is when it isn't theirs
    const ownedByYou = job.userId === user.id;
    let owner = null;
    if (!ownedByYou) {
      const [row] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, job.userId)).limit(1);
      owner = row?.name || row?.email || null;
    }
    return NextResponse.json({ success: true, ...summary, ownedByYou, owner, stepLabels: Object.fromEntries(RECRUITER_STEPS.map((s) => [s.key, s.label])) });
  } catch (error) {
    console.error("Job summary error:", error);
    return NextResponse.json({ error: "Could not load the job" }, { status: 500 });
  }
}, { requireUser: true });
