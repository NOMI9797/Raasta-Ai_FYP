import { NextResponse } from "next/server";
import { db } from "@/libs/db";
import { candidates, interviews, jobs } from "@/libs/schema";
import { eq, and } from "drizzle-orm";
import { withAuth } from "@/libs/auth-middleware";
import { INTERVIEW_STATUS } from "@/libs/hiring/statuses";
import { readInviteFile } from "@/libs/hiring/emails";

function ownerFilter(jobId, user) {
  return user.role === "admin"
    ? eq(jobs.id, jobId)
    : and(eq(jobs.id, jobId), eq(jobs.userId, user.id));
}

// GET /api/hiring/interviews/[interviewId]/invite-file — the saved copy of the invite email (HTML),
// for when it couldn't be emailed: the recruiter opens it and sends the link to the candidate.
// It carries the interview link, so only the job's owner gets it, and only while the invite is open.
export const GET = withAuth(async (request, { params, user }) => {
  try {
    const { interviewId } = params;
    const [interview] = await db
      .select({ id: interviews.id, jobId: interviews.jobId, status: interviews.status, candidateId: interviews.candidateId })
      .from(interviews)
      .where(eq(interviews.id, interviewId))
      .limit(1);
    if (!interview) return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    const [job] = await db.select({ id: jobs.id }).from(jobs).where(ownerFilter(interview.jobId, user)).limit(1);
    if (!job) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (![INTERVIEW_STATUS.INVITED, INTERVIEW_STATUS.OPENED].includes(interview.status)) {
      return NextResponse.json({ error: "This invite is no longer open, so its link doesn't work any more" }, { status: 410 });
    }

    const file = await readInviteFile(interviewId);
    if (!file) return NextResponse.json({ error: "No saved copy of this invite. Press Resend to make a new one." }, { status: 404 });

    const [candidate] = await db.select({ name: candidates.name }).from(candidates).where(eq(candidates.id, interview.candidateId)).limit(1);
    const name = String(candidate?.name || "candidate").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "candidate";
    return new NextResponse(file, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="interview-invite-${name}.html"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Invite file error:", error?.message);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}, { requireUser: true });
