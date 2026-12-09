// Pipeline guards against the real database (run with the local database): applications whose screening
// was never queued are found by the worker's sweep, and final_analysis writes merge instead of overwriting.
import "../../libs/load-env"; // first: the database client reads DATABASE_URL when it loads
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "../../libs/db";
import { candidates, jobs, users } from "../../libs/schema";
import { CANDIDATE_STATUS as S } from "../../libs/hiring/statuses";
import { MISSED_SCREENING_AFTER_MS, findMissedScreenings } from "../../libs/hiring/screening-queue";
import { mergeFinalAnalysis } from "../../libs/hiring/decisions";

describe("Pipeline guards in the database", () => {
  let ready = false;
  let owner;
  const ids = {};

  before(async () => {
    try {
      await db.execute(sql`select 1`);
      ready = true;
    } catch {
      return;
    }
    owner = `test-guards-${randomUUID()}`;
    await db.insert(users).values({ id: owner, email: `${owner}@raasta.test`, name: "Guards", role: "recruiter", modes: ["recruiter"] });
    const [screens] = await db.insert(jobs).values({ userId: owner, title: "Screens on apply", status: "published" }).returning();
    const [manual] = await db.insert(jobs).values({ userId: owner, title: "Manual screening", status: "published", hiringConfig: { autoScreen: false } }).returning();
    const ago = (ms) => new Date(Date.now() - ms);
    const rows = await db.insert(candidates).values([
      { jobId: screens.id, userId: owner, name: "Missed", email: "missed@g.test", source: "direct", status: S.NEW, appliedAt: ago(MISSED_SCREENING_AFTER_MS + 60000) },
      { jobId: screens.id, userId: owner, name: "Just applied", email: "fresh@g.test", source: "direct", status: S.NEW, appliedAt: ago(60000) },
      { jobId: screens.id, userId: owner, name: "Queued", email: "queued@g.test", source: "direct", status: S.NEW, fitAnalysis: { queuedAt: "x" }, appliedAt: ago(MISSED_SCREENING_AFTER_MS + 60000) },
      { jobId: screens.id, userId: owner, name: "Old data", email: "old@g.test", source: "rozee", status: S.NEW, appliedAt: ago(10 * 24 * 3600 * 1000) },
      { jobId: manual.id, userId: owner, name: "Manual job", email: "manual@g.test", source: "direct", status: S.NEW, appliedAt: ago(MISSED_SCREENING_AFTER_MS + 60000) },
      { jobId: screens.id, userId: owner, name: "Decided", email: "decided@g.test", source: "direct", status: S.INTERVIEW_COMPLETED, finalAnalysis: { summary: "old", suggestedDecision: "final_shortlisted" } },
    ]).returning();
    for (const r of rows) ids[r.email] = r.id;
  });

  after(async () => {
    if (ready) await db.delete(users).where(eq(users.id, owner));
  });

  test("the sweep finds only recent, never-queued applications of jobs that screen on apply", async (t) => {
    if (!ready) return t.skip("no database");
    const found = new Set(await findMissedScreenings({ limit: 1000 }));
    assert.ok(found.has(ids["missed@g.test"]));
    for (const email of ["fresh@g.test", "queued@g.test", "old@g.test", "manual@g.test", "decided@g.test"]) assert.ok(!found.has(ids[email]), email);
  });

  test("mergeFinalAnalysis adds a key without dropping what is already stored", async (t) => {
    if (!ready) return t.skip("no database");
    const id = ids["decided@g.test"];
    await db.update(candidates).set({ finalAnalysis: mergeFinalAnalysis({ decision: { decision: "final_shortlisted", by: "u" } }) }).where(eq(candidates.id, id));
    await db.update(candidates).set({ finalAnalysis: mergeFinalAnalysis({ outcomeEmail: { outcome: "final_shortlisted" } }) }).where(eq(candidates.id, id));
    const [row] = await db.select().from(candidates).where(eq(candidates.id, id));
    assert.equal(row.finalAnalysis.summary, "old");
    assert.equal(row.finalAnalysis.decision.by, "u");
    assert.equal(row.finalAnalysis.outcomeEmail.outcome, "final_shortlisted");
  });
});
