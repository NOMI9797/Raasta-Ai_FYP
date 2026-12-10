// Talent Rediscovery: when a recruiter opens a job, find the people who applied to their OTHER jobs and whose
// resume proves this job's required skills: the runner-up of last month's hire, an applicant who was
// too junior then, someone who applied to the wrong opening. One click adds them to this job, where the
// normal pipeline screens them. Nobody is emailed until the recruiter (or the job's settings) invites them.
//
// Matching reuses stage-1 screening's synonym-aware skill check on the stored resume (no AI call), so it
// is instant and free; the AI screening still runs once a person is added.
// Relative imports only — used by Next.js routes and tests.
import crypto from "crypto";
import path from "path";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "../db";
import { candidates, jobs } from "../schema";
import { CANDIDATE_STATUS, STATUS_META } from "./statuses";
import { evidenceText, skillAppearsIn } from "./fit-scorer";
import { queueScreening } from "./screening-queue";
import { getObjectBuffer, putObject } from "./storage";

export const TALENT_POOL_SOURCE = "talent_pool";
export const MIN_MATCH_PERCENT = 50;
export const MAX_MATCHES = 12;
const POOL_SIZE = 300;            // most recent applicants considered
export const MAX_ADD_AT_ONCE = 20;

const RESUME_TYPES = { ".pdf": "application/pdf", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".txt": "text/plain" };

/** Why this person is worth a look, from how far they got last time. */
export function pastHighlight(c) {
  if (c.status === CANDIDATE_STATUS.FINAL_SHORTLISTED) return { tone: "success", text: "Runner-up: made the final shortlist" };
  if (Number.isFinite(c.finalScore)) return { tone: "info", text: `Interviewed: final score ${c.finalScore}` };
  if (Number.isFinite(c.fitScore)) return { tone: "neutral", text: `Resume fit ${c.fitScore} for that job` };
  return { tone: "neutral", text: "Applied, not screened" };
}

/**
 * Pure ranking. `pool`: past applicants ({ id, name, email, status, fitScore, finalScore, parsedData, jobTitle,
 * appliedAt }); `taken`: lower-cased emails already in this job. One row per person (their best-matching
 * application), people hired elsewhere left out, at least MIN_MATCH_PERCENT of the required skills proven.
 */
export function rankTalent(job, pool, taken = new Set()) {
  const required = (Array.isArray(job?.requiredSkills) ? job.requiredSkills : []).filter((s) => typeof s === "string" && s.trim());
  if (!required.length) return { requiredSkills: [], matches: [], reason: "no_required_skills" };

  const best = new Map();
  for (const c of pool) {
    const email = String(c.email || "").toLowerCase();
    if (!email || taken.has(email) || c.status === CANDIDATE_STATUS.HIRED) continue;
    const evidence = evidenceText(c.parsedData || {});
    if (!evidence.trim()) continue;
    const matched = required.filter((skill) => skillAppearsIn(skill, evidence));
    const matchPercent = Math.round((matched.length / required.length) * 100);
    if (!matched.length || matchPercent < MIN_MATCH_PERCENT) continue;

    const row = {
      candidateId: c.id,
      name: c.name,
      matchPercent,
      matched,
      missing: required.filter((s) => !matched.includes(s)),
      fromJob: c.jobTitle || "another job",
      lastStatus: STATUS_META[c.status]?.label || c.status,
      fitScore: c.fitScore ?? null,
      finalScore: c.finalScore ?? null,
      highlight: pastHighlight(c),
      yearsExperience: Number.isFinite(Number(c.parsedData?.yearsExperience)) ? Number(c.parsedData.yearsExperience) : null,
      appliedAt: c.appliedAt,
    };
    const previous = best.get(email);
    if (!previous || score(row) > score(previous)) best.set(email, row);
  }

  const matches = [...best.values()].sort((a, b) => score(b) - score(a)).slice(0, MAX_MATCHES);
  return { requiredSkills: required, matches, reason: matches.length ? null : "no_matches" };
}

// Skills first; how far they got last time breaks ties (an interview score says more than a resume score)
function score(row) {
  return row.matchPercent * 10000 + (row.finalScore ?? -1) * 100 + (row.fitScore ?? -1);
}

/** The recruiter's past applicants (other jobs) and the emails already in this job, in one round trip. */
async function loadPool(database, job) {
  const [pool, existing] = await Promise.all([
    database
      .select({
        id: candidates.id, name: candidates.name, email: candidates.email, status: candidates.status,
        fitScore: candidates.fitScore, finalScore: candidates.finalScore, parsedData: candidates.parsedData,
        appliedAt: candidates.appliedAt, jobTitle: jobs.title,
      })
      .from(candidates)
      .innerJoin(jobs, eq(jobs.id, candidates.jobId))
      .where(and(eq(candidates.userId, job.userId), ne(candidates.jobId, job.id)))
      .orderBy(desc(candidates.appliedAt))
      .limit(POOL_SIZE),
    database.select({ email: sql`lower(${candidates.email})` }).from(candidates).where(eq(candidates.jobId, job.id)),
  ]);
  return { pool, taken: new Set(existing.map((r) => r.email)) };
}

/** Matches for a job (the caller has checked the recruiter may see it). */
export async function findTalentMatches(job, { database = db } = {}) {
  const { pool, taken } = await loadPool(database, job);
  return { ...rankTalent(job, pool, taken), searched: pool.length };
}

// The resume file is copied under this job, so deleting the other job (or its retention) never takes it away
async function copyResume(key, jobId, { get = getObjectBuffer, put = putObject } = {}) {
  if (!key) return null;
  const ext = path.extname(key).toLowerCase();
  const target = `resumes/${jobId}/${crypto.randomUUID()}${ext}`;
  try {
    await put(target, await get(key), RESUME_TYPES[ext] || "application/octet-stream");
    return target;
  } catch (error) {
    console.error("Talent pool resume copy failed:", error?.message);
    return null;
  }
}

/**
 * Add past applicants to `job` as new candidates (source "talent_pool"), then queue their AI screening.
 * Only the job owner's own applicants from other jobs; anyone already in the job is skipped.
 * Returns { added: [{ id, name }], skipped: [{ candidateId, name, reason }] }.
 */
export async function addFromTalentPool(job, candidateIds, deps = {}) {
  const database = deps.database || db;
  const queue = deps.queueScreening || queueScreening;
  const ids = [...new Set((candidateIds || []).filter((id) => typeof id === "string"))].slice(0, MAX_ADD_AT_ONCE);
  if (!ids.length) return { added: [], skipped: [] };

  const sources = await database.select().from(candidates)
    .where(and(inArray(candidates.id, ids), eq(candidates.userId, job.userId), ne(candidates.jobId, job.id)));
  const added = [];
  const skipped = ids.filter((id) => !sources.some((s) => s.id === id)).map((id) => ({ candidateId: id, name: null, reason: "not found" }));

  for (const source of sources) {
    const email = String(source.email).toLowerCase();
    const resumeKey = await copyResume(source.resumeKey, job.id, deps);
    // Same guard as the apply form: one row per email per job, even with two clicks at once
    const created = await database.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${job.id}:${email}`}))`);
      const [dup] = await tx.select({ id: candidates.id }).from(candidates)
        .where(and(eq(candidates.jobId, job.id), sql`lower(${candidates.email}) = ${email}`)).limit(1);
      if (dup) return null;
      const [row] = await tx.insert(candidates).values({
        jobId: job.id,
        userId: job.userId,
        name: source.name,
        email: source.email,
        linkedinUrl: source.linkedinUrl,
        resumeUrl: source.resumeUrl,
        resumeKey,
        parsedData: source.parsedData,
        source: TALENT_POOL_SOURCE,
        sourceData: { fromCandidateId: source.id, fromJobId: source.jobId, addedAt: new Date().toISOString() },
        status: CANDIDATE_STATUS.NEW,
        appliedAt: new Date(),
      }).returning({ id: candidates.id, name: candidates.name });
      return row;
    });
    if (created) added.push(created);
    else skipped.push({ candidateId: source.id, name: source.name, reason: "already in this job" });
  }

  if (added.length) {
    try {
      await queue(added.map((a) => a.id), { database });
    } catch (error) {
      // They are added either way; the worker's sweep queues screenings the queue never got
      console.error("Talent pool screening could not be queued:", error?.message);
    }
  }
  return { added, skipped };
}
