import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/libs/db";
import { jobs } from "@/libs/schema";
import { withAuth } from "@/libs/auth-middleware";
import { MAX_ADD_AT_ONCE, addFromTalentPool, findTalentMatches } from "@/libs/hiring/talent-pool";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ownerFilter(jobId, user) {
  return user.role === "admin" ? eq(jobs.id, jobId) : and(eq(jobs.id, jobId), eq(jobs.userId, user.id));
}

async function loadJob(jobId, user) {
  if (!UUID_PATTERN.test(jobId)) return null;
  const [job] = await db.select().from(jobs).where(ownerFilter(jobId, user)).limit(1);
  return job || null;
}

// GET /api/hiring/jobs/[jobId]/talent-pool — past applicants from the owner's other jobs who fit this one
export const GET = withAuth(async (request, { params, user }) => {
  try {
    const job = await loadJob(params.jobId, user);
    if (!job) return NextResponse.json({ error: "Job not found" }, { status: 404 });
    return NextResponse.json({ success: true, ...(await findTalentMatches(job)) });
  } catch (error) {
    console.error("Talent pool error:", error?.message);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}, { requireUser: true });

// POST /api/hiring/jobs/[jobId]/talent-pool { candidateIds } — add them to this job and queue their screening
export const POST = withAuth(async (request, { params, user }) => {
  try {
    const job = await loadJob(params.jobId, user);
    if (!job) return NextResponse.json({ error: "Job not found" }, { status: 404 });
    if (job.status === "closed") return NextResponse.json({ error: "This job is closed" }, { status: 400 });
    const body = await request.json().catch(() => ({}));
    const ids = Array.isArray(body.candidateIds) ? body.candidateIds.filter((id) => UUID_PATTERN.test(String(id))) : [];
    if (!ids.length) return NextResponse.json({ error: "candidateIds is required" }, { status: 400 });
    if (ids.length > MAX_ADD_AT_ONCE) return NextResponse.json({ error: `Add at most ${MAX_ADD_AT_ONCE} at a time` }, { status: 400 });
    return NextResponse.json({ success: true, ...(await addFromTalentPool(job, ids)) });
  } catch (error) {
    console.error("Talent pool add error:", error?.message);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}, { requireUser: true });
