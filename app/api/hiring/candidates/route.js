import { NextResponse } from "next/server";
import { db } from "@/libs/db";
import { candidates, jobs, interviews } from "@/libs/schema";
import { eq, and, desc, inArray } from "drizzle-orm";
import { withAuth } from "@/libs/auth-middleware";

// The most recent interview of each candidate the subquery selects (summary fields only)
function latestInterviews(candidateIds) {
  return db
    .selectDistinctOn([interviews.candidateId], {
      candidateId: interviews.candidateId,
      id: interviews.id,
      status: interviews.status,
      invitedAt: interviews.invitedAt,
      expiresAt: interviews.expiresAt,
      startedAt: interviews.startedAt,
      endedAt: interviews.endedAt,
      interviewScore: interviews.interviewScore,
      communicationScore: interviews.communicationScore,
      analysisStatus: interviews.analysisStatus,
    })
    .from(interviews)
    .where(inArray(interviews.candidateId, candidateIds))
    .orderBy(interviews.candidateId, desc(interviews.createdAt));
}

// Adds `latestInterview` (summary of the most recent interview, or null) to each candidate
function withLatestInterview(rows, latest) {
  const byCandidate = new Map(latest.map(({ candidateId, ...summary }) => [candidateId, summary]));
  return rows.map((r) => ({ ...r, latestInterview: byCandidate.get(r.id) || null }));
}

// GET /api/hiring/candidates
//   ?jobId=xxx  — list candidates for one job (with job details)
//   no jobId    — list all candidates across all jobs owned by the user
// The queries run side by side (one round trip to a cloud database instead of three, docs/ai-hiring/21 §11):
// the candidates and their interviews are selected by subquery, and nothing is returned unless the job is the user's.
export const GET = withAuth(async (request, { user }) => {
  try {
    const { searchParams } = new URL(request.url);
    const jobId = searchParams.get("jobId");
    const isAdmin = user.role === "admin";

    if (jobId) {
      const owned = isAdmin ? eq(jobs.id, jobId) : and(eq(jobs.id, jobId), eq(jobs.userId, user.id));
      const ownedJobIds = db.select({ id: jobs.id }).from(jobs).where(owned);
      const candidateIds = db.select({ id: candidates.id }).from(candidates).where(inArray(candidates.jobId, ownedJobIds));
      const [[job], rows, latest] = await Promise.all([
        db.select().from(jobs).where(owned).limit(1),
        db.select().from(candidates).where(inArray(candidates.jobId, ownedJobIds)).orderBy(desc(candidates.appliedAt)),
        latestInterviews(candidateIds),
      ]);

      if (!job) {
        return NextResponse.json({ error: "Job not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, candidates: withLatestInterview(rows, latest), job });
    }

    // Unified candidate view — all candidates across the user's jobs.
    const ownedJobIds = isAdmin ? db.select({ id: jobs.id }).from(jobs) : db.select({ id: jobs.id }).from(jobs).where(eq(jobs.userId, user.id));
    const candidateIds = db.select({ id: candidates.id }).from(candidates).where(inArray(candidates.jobId, ownedJobIds));
    const [ownedJobs, rows, latest] = await Promise.all([
      isAdmin ? db.select().from(jobs) : db.select().from(jobs).where(eq(jobs.userId, user.id)),
      db.select().from(candidates).where(inArray(candidates.jobId, ownedJobIds)).orderBy(desc(candidates.appliedAt)),
      latestInterviews(candidateIds),
    ]);

    if (ownedJobs.length === 0) {
      return NextResponse.json({ success: true, candidates: [], jobs: [] });
    }
    return NextResponse.json({ success: true, candidates: withLatestInterview(rows, latest), jobs: ownedJobs });
  } catch (error) {
    console.error("List candidates error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}, { requireUser: true });
