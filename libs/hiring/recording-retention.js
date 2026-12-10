// Recording retention (docs/ai-hiring/21-performance.md §10): interview recordings are deleted
// RECORDING_RETENTION_DAYS after the interview ended (default 90; 0 keeps them forever), the same way
// a recruiter's "Delete recording" does: every file under recordings/{id}/ goes, and the scores,
// transcript and analysis stay. The hiring worker runs purgeExpiredRecordings every sweep.
// Relative imports only — runs in the hiring worker.
import { and, eq, inArray, isNull, lt, ne, notInArray, or, sql } from "drizzle-orm";
import { db } from "../db";
import { interviews } from "../schema";
import { INTERVIEW_STATUS } from "./statuses";
import { deleteObject, listKeys } from "./storage";

export const DEFAULT_RETENTION_DAYS = 90;
// Same value as RECORDING_DELETED in interview-views.js (which imports this file, so not imported from there)
const RECORDING_DELETED = "deleted";
const DAY_MS = 24 * 60 * 60 * 1000;
// Recordings that exist (or may: failed joins keep their parts); "none" has nothing to delete
const STORED = ["uploading", "complete", "failed"];
// Interviews that can still be recording
const LIVE = [INTERVIEW_STATUS.INVITED, INTERVIEW_STATUS.OPENED, INTERVIEW_STATUS.IN_PROGRESS];

/** Days a recording is kept; 0 means forever. A missing or unusable value is the default. */
export function retentionDays(env = process.env) {
  const raw = env.RECORDING_RETENTION_DAYS;
  if (raw === undefined || String(raw).trim() === "") return DEFAULT_RETENTION_DAYS;
  const days = Number(raw);
  return Number.isFinite(days) && days >= 0 ? Math.floor(days) : DEFAULT_RETENTION_DAYS;
}

/** When this interview's recording will be deleted, or null when it is kept forever (or not over yet). */
export function recordingDeletesOn(interview, days = retentionDays()) {
  if (!days || !interview || LIVE.includes(interview.status)) return null;
  const ended = interview.endedAt || interview.updatedAt;
  return ended ? new Date(new Date(ended).getTime() + days * DAY_MS) : null;
}

/**
 * Delete the recordings of interviews that ended more than `days` ago, at most `limit` per call.
 * An interview is marked deleted only when all of its files are gone; one that couldn't be emptied
 * is tried again at the next sweep. Returns { purged, files, failed } (or { disabled } for 0 days).
 */
export async function purgeExpiredRecordings({
  database = db,
  list = listKeys,
  remove = deleteObject,
  now = () => new Date(),
  days = retentionDays(),
  limit = 25,
} = {}) {
  if (!days) return { disabled: true, purged: 0, files: 0, failed: 0 };
  const cutoff = new Date(now().getTime() - days * DAY_MS);
  const due = await database
    .select({ id: interviews.id })
    .from(interviews)
    .where(and(
      inArray(interviews.recordingStatus, STORED),
      notInArray(interviews.status, LIVE),
      // Never under an analysis that is reading the files right now
      or(isNull(interviews.analysisStatus), ne(interviews.analysisStatus, "processing")),
      lt(sql`coalesce(${interviews.endedAt}, ${interviews.updatedAt})`, cutoff),
    ))
    .limit(limit);

  let purged = 0;
  let files = 0;
  let failed = 0;
  for (const { id } of due) {
    const keys = await list(`recordings/${id}/`);
    let left = 0;
    for (const key of keys) {
      try {
        await remove(key);
        files += 1;
      } catch {
        left += 1;
      }
    }
    if (left) {
      failed += 1;
      continue;
    }
    await database.update(interviews)
      .set({ recordingAudioKey: null, recordingVideoKey: null, recordingStatus: RECORDING_DELETED, updatedAt: now() })
      .where(and(eq(interviews.id, id), ne(interviews.recordingStatus, RECORDING_DELETED)));
    purged += 1;
  }
  return { purged, files, failed };
}
