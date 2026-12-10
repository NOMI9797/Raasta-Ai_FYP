import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/libs/db";
import { jobs, users } from "@/libs/schema";
import { withAuth } from "@/libs/auth-middleware";
import { loadJobSummaryForUser } from "@/libs/hiring/job-workspace";
import { RECRUITER_STEPS } from "@/libs/agent/recruiter-agent";

// GET /api/hiring/jobs/[jobId]/summary — the job workspace header: funnel, next step, tab badges and the
// job's agent (its active run with steps, its saved settings, and requests waiting for the person)
export const GET = withAuth(async (request, { params, user }) => {
  try {
    // Admins can open every job; say whose it is when it isn't theirs (read alongside, by subquery)
    const [summary, ownerRows] = await Promise.all([
      loadJobSummaryForUser(params.jobId, user),
      user.role === "admin"
        ? db.select({ id: users.id, name: users.name, email: users.email }).from(users)
          .where(eq(users.id, db.select({ userId: jobs.userId }).from(jobs).where(eq(jobs.id, params.jobId)))).limit(1)
        : [],
    ]);
    if (!summary) return NextResponse.json({ error: "Job not found" }, { status: 404 });
    const ownedByYou = summary.job.userId === user.id;
    const row = ownerRows[0];
    const owner = ownedByYou ? null : row?.name || row?.email || null;
    return NextResponse.json({ success: true, ...summary, ownedByYou, owner, stepLabels: Object.fromEntries(RECRUITER_STEPS.map((s) => [s.key, s.label])) });
  } catch (error) {
    console.error("Job summary error:", error);
    return NextResponse.json({ error: "Could not load the job" }, { status: 500 });
  }
}, { requireUser: true });
