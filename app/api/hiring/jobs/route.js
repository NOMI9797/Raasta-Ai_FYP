import { NextResponse } from "next/server";
import { db } from "@/libs/db";
import { jobs, candidates, jobPublications } from "@/libs/schema";
import { and, eq, desc, inArray, sql } from "drizzle-orm";
import { withAuth } from "@/libs/auth-middleware";
import { CANDIDATE_STATUS } from "@/libs/hiring/statuses";
import { POST_SHORTLIST_STATUSES } from "@/libs/hiring/shortlist";

const INTERVIEWED_STATUSES = [
  CANDIDATE_STATUS.INTERVIEW_COMPLETED,
  CANDIDATE_STATUS.FINAL_SHORTLISTED,
  CANDIDATE_STATUS.FINAL_REJECTED,
  CANDIDATE_STATUS.HIRED,
];
const FINAL_STATUSES = [CANDIDATE_STATUS.FINAL_SHORTLISTED, CANDIDATE_STATUS.HIRED];

// Adds counts { applied, shortlisted, interviewed, final } to each job, from candidate counts per job and status
function withCounts(jobRows, grouped) {
  const counts = new Map(jobRows.map((j) => [j.id, { applied: 0, shortlisted: 0, interviewed: 0, final: 0 }]));
  for (const { jobId, status, n } of grouped) {
    const c = counts.get(jobId);
    c.applied += n;
    if (POST_SHORTLIST_STATUSES.includes(status)) c.shortlisted += n;
    if (INTERVIEWED_STATUSES.includes(status)) c.interviewed += n;
    if (FINAL_STATUSES.includes(status)) c.final += n;
  }
  return jobRows.map((j) => ({ ...j, counts: counts.get(j.id) }));
}

// Adds published { linkedin, rozee, indeed } = { url, at } | null: where each job's post has gone live
function withPublishing(jobRows, rows) {
  const latest = new Map();
  for (const row of rows) {
    const mine = latest.get(row.jobId) || {};
    if (!mine[row.platform]) mine[row.platform] = { url: row.url, at: row.at };
    latest.set(row.jobId, mine);
  }
  // Jobs posted before publications were recorded keep their old columns
  return jobRows.map((j) => {
    const mine = latest.get(j.id) || {};
    return {
      ...j,
      published: {
        linkedin: mine.linkedin || (j.linkedinPostUrl ? { url: j.linkedinPostUrl, at: j.publishedAt } : null),
        rozee: mine.rozee || (j.rozeePublishedAt ? { url: j.rozeePostUrl, at: j.rozeePublishedAt } : null),
        indeed: mine.indeed || (j.indeedPublishedAt ? { url: j.indeedPostUrl, at: j.indeedPublishedAt } : null),
      },
    };
  });
}

// GET /api/hiring/jobs - list jobs visible to the current user
export const GET = withAuth(async (request, { user }) => {
  try {
    const isAdmin = user.role === "admin";

    const owned = isAdmin ? undefined : eq(jobs.userId, user.id);
    const ownedIds = db.select({ id: jobs.id }).from(jobs).where(owned);

    // The jobs, their candidate counts and their publications in one round trip to the database:
    // the last two select the user's jobs by subquery (docs/ai-hiring/21 §11)
    const [allJobs, grouped, publications] = await Promise.all([
      db.select().from(jobs).where(owned).orderBy(desc(jobs.createdAt)),
      db.select({ jobId: candidates.jobId, status: candidates.status, n: sql`count(*)::int` })
        .from(candidates)
        .where(inArray(candidates.jobId, ownedIds))
        .groupBy(candidates.jobId, candidates.status),
      db.select({ jobId: jobPublications.jobId, platform: jobPublications.platform, url: jobPublications.postUrl, at: jobPublications.completedAt })
        .from(jobPublications)
        .where(and(inArray(jobPublications.jobId, ownedIds), eq(jobPublications.status, "published")))
        .orderBy(desc(jobPublications.completedAt)),
    ]);

    const counted = withCounts(allJobs, grouped);
    const publishedById = new Map(withPublishing(allJobs, publications).map((j) => [j.id, j.published]));
    return NextResponse.json({ success: true, jobs: counted.map((j) => ({ ...j, published: publishedById.get(j.id) })) });
  } catch (error) {
    console.error("List jobs error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}, { requireUser: true });

// POST /api/hiring/jobs - create a new job
export const POST = withAuth(async (request, { user }) => {
  try {
    const body = await request.json();

    const {
      title,
      requiredSkills,
      experienceRange,
      techStack,
      salaryMin,
      salaryMax,
      salaryCurrency,
      location,
      locationType,
      employmentType,
    } = body;

    if (!title || !title.trim()) {
      return NextResponse.json({ error: "Job title is required" }, { status: 400 });
    }

    const [newJob] = await db
      .insert(jobs)
      .values({
        userId: user.id,
        title: title.trim(),
        requiredSkills: requiredSkills || [],
        experienceRange: experienceRange || null,
        techStack: techStack || [],
        salaryMin: salaryMin || null,
        salaryMax: salaryMax || null,
        salaryCurrency: salaryCurrency || "USD",
        location: location || null,
        locationType: locationType || null,
        employmentType: employmentType || null,
      })
      .returning();

    return NextResponse.json({ success: true, job: newJob }, { status: 201 });
  } catch (error) {
    console.error("Create job error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}, { requireUser: true });
