// Recording retention (libs/hiring/recording-retention.js): which recordings are deleted, when,
// and that an interview is marked deleted only once its files are really gone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_RETENTION_DAYS, purgeExpiredRecordings, recordingDeletesOn, retentionDays } from "../../libs/hiring/recording-retention";

const NOW = new Date("2026-12-09T12:00:00Z");
const daysAgo = (n) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000);

/** Rows come back as the query asked (the WHERE is checked by the SQL test below); updates are recorded. */
function fakeDb(rows) {
  const updates = [];
  return {
    updates,
    select: () => ({ from: () => ({ where: () => ({ limit: async (n) => rows.slice(0, n) }) }) }),
    update: () => ({ set: (values) => ({ where: async () => { updates.push(values); } }) }),
  };
}

test("retention days: 90 by default, 0 keeps forever, nonsense falls back to the default", () => {
  assert.equal(DEFAULT_RETENTION_DAYS, 90);
  assert.equal(retentionDays({}), 90);
  assert.equal(retentionDays({ RECORDING_RETENTION_DAYS: "30" }), 30);
  assert.equal(retentionDays({ RECORDING_RETENTION_DAYS: "0" }), 0);
  assert.equal(retentionDays({ RECORDING_RETENTION_DAYS: "-5" }), 90);
  assert.equal(retentionDays({ RECORDING_RETENTION_DAYS: "soon" }), 90);
});

test("the date shown to recruiters: N days after the interview ended; none while live or when kept forever", () => {
  assert.equal(recordingDeletesOn({ status: "completed", endedAt: daysAgo(10) }, 30).toISOString(), new Date(daysAgo(10).getTime() + 30 * 86400000).toISOString());
  assert.equal(recordingDeletesOn({ status: "in_progress", endedAt: null, updatedAt: daysAgo(1) }, 30), null);
  assert.equal(recordingDeletesOn({ status: "completed", endedAt: daysAgo(10) }, 0), null);
  assert.equal(recordingDeletesOn({ status: "abandoned", endedAt: null, updatedAt: daysAgo(2) }, 30).getTime(), daysAgo(2).getTime() + 30 * 86400000);
});

test("purge: every file of a due interview is deleted, then it is marked deleted with its keys forgotten", async () => {
  const database = fakeDb([{ id: "iv-old" }]);
  const files = ["recordings/iv-old/audio.webm", "recordings/iv-old/video.webm", "recordings/iv-old/behavior/00000.json"];
  const removed = [];
  const result = await purgeExpiredRecordings({
    database, now: () => NOW, days: 90,
    list: async (prefix) => files.filter((k) => k.startsWith(prefix)),
    remove: async (k) => { removed.push(k); },
  });
  assert.deepEqual(removed, files);
  assert.deepEqual(result, { purged: 1, files: 3, failed: 0 });
  assert.equal(database.updates[0].recordingStatus, "deleted");
  assert.equal(database.updates[0].recordingAudioKey, null);
  assert.equal(database.updates[0].recordingVideoKey, null);
});

test("purge: an interview whose files couldn't all be deleted stays as it is, for the next sweep", async () => {
  const database = fakeDb([{ id: "iv1" }]);
  const result = await purgeExpiredRecordings({
    database, now: () => NOW, days: 90,
    list: async () => ["recordings/iv1/audio.webm", "recordings/iv1/video.webm"],
    remove: async (k) => { if (k.endsWith("video.webm")) throw new Error("storage timeout"); },
  });
  assert.deepEqual(result, { purged: 0, files: 1, failed: 1 });
  assert.equal(database.updates.length, 0);
});

test("purge: 0 days keeps everything and doesn't even query", async () => {
  let queried = false;
  const database = { select: () => { queried = true; throw new Error("should not query"); } };
  assert.deepEqual(await purgeExpiredRecordings({ database, days: 0 }), { disabled: true, purged: 0, files: 0, failed: 0 });
  assert.equal(queried, false);
});

test("purge: the query picks finished interviews with stored files, past the cutoff, not being analysed", async () => {
  // Inspect the SQL drizzle builds for the WHERE clause
  const { db } = await import("../../libs/db");
  let built;
  const database = {
    select: (fields) => ({
      from: (table) => ({
        where: (where) => ({
          limit: async () => {
            built = db.select(fields).from(table).where(where).limit(25).toSQL();
            return [];
          },
        }),
      }),
    }),
  };
  await purgeExpiredRecordings({ database, now: () => NOW, days: 90, limit: 25 });
  assert.match(built.sql, /"recording_status" in \(\$1, \$2, \$3\)/);
  assert.match(built.sql, /"status" not in \(\$4, \$5, \$6\)/);
  assert.match(built.sql, /"analysis_status" is null or "interviews"\."analysis_status" <> \$7/);
  assert.match(built.sql, /coalesce\("interviews"\."ended_at", "interviews"\."updated_at"\) < \$8/);
  assert.deepEqual(built.params.slice(0, 7), ["uploading", "complete", "failed", "invited", "opened", "in_progress", "processing"]);
  assert.equal(new Date(built.params[7]).getTime(), daysAgo(90).getTime());
});
