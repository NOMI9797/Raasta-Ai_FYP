// Queue stage-1 screening and mark candidates as queued so the UI can show it.
// Relative imports only.
import { and, eq, gt, inArray, isNull, lt, sql } from "drizzle-orm";
import { db } from "../db";
import { candidates, jobs } from "../schema";
import { enqueue } from "./queue";
import { CANDIDATE_STATUS } from "./statuses";
import { getHiringConfig } from "./config";

/**
 * Enqueue screen-candidate for each id. fit_analysis gets { queuedAt } and loses any
 * previous error. Throws if the queue is unreachable (nothing is marked in that case).
 */
export async function queueScreening(candidateIds, { database = db, enqueueJob = enqueue } = {}) {
  if (!candidateIds.length) return { queued: 0 };
  for (const candidateId of candidateIds) {
    await enqueueJob("screen-candidate", { candidateId });
  }
  await database
    .update(candidates)
    .set({
      fitAnalysis: sql`((coalesce(${candidates.fitAnalysis}::jsonb, '{}'::jsonb) - 'error') || jsonb_build_object('queuedAt', now()))::json`,
    })
    .where(inArray(candidates.id, candidateIds));
  return { queued: candidateIds.length };
}

// An application is "missed" when nothing has touched it this long after it arrived
export const MISSED_SCREENING_AFTER_MS = 15 * 60 * 1000;
// …and only recent ones: older unscreened candidates (imports, old data) are the recruiter's to screen
export const MISSED_SCREENING_WITHIN_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Applications that were never queued for screening: the apply form couldn't reach the queue (Redis was
 * down), so they would stay "new" forever. Only jobs that screen on apply; a screening that was queued
 * or failed has fit_analysis set and is left alone (the recruiter retries failures). Only applications from
 * the last 3 days. Returns candidate ids.
 */
export async function findMissedScreenings({ database = db, now = new Date(), limit = 50 } = {}) {
  const before = new Date(now.getTime() - MISSED_SCREENING_AFTER_MS);
  const since = new Date(now.getTime() - MISSED_SCREENING_WITHIN_MS);
  const rows = await database
    .select({ id: candidates.id, hiringConfig: jobs.hiringConfig })
    .from(candidates)
    .innerJoin(jobs, eq(jobs.id, candidates.jobId))
    .where(and(
      eq(candidates.status, CANDIDATE_STATUS.NEW),
      isNull(candidates.screenedAt),
      isNull(candidates.fitAnalysis),
      lt(candidates.appliedAt, before),
      gt(candidates.appliedAt, since),
    ))
    .limit(limit);
  return rows.filter((row) => getHiringConfig({ hiringConfig: row.hiringConfig }).autoScreen).map((row) => row.id);
}
