// Talent Rediscovery (libs/hiring/talent-pool.js): the ranking rules, and adding people against the real
// database (run with the local database: DATABASE_URL=<local> DATABASE_SSL=false).
import "../../libs/load-env"; // first: the database client reads DATABASE_URL when it loads
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "../../libs/db";
import { candidates, jobs, users } from "../../libs/schema";
import { CANDIDATE_STATUS as S } from "../../libs/hiring/statuses";
import { MAX_MATCHES, TALENT_POOL_SOURCE, addFromTalentPool, findTalentMatches, pastHighlight, rankTalent } from "../../libs/hiring/talent-pool";

const job = { id: "job-new", userId: "u1", requiredSkills: ["React", "Node.js", "PostgreSQL", "Docker"] };
const person = (id, email, text, extra = {}) => ({
  id, name: `Person ${id}`, email, status: S.NOT_SHORTLISTED, fitScore: 50, finalScore: null,
  parsedData: { _resumeText: text }, jobTitle: "Old job", appliedAt: "2026-11-01T00:00:00Z", ...extra,
});

describe("rankTalent", () => {
  test("ranks by proven required skills, synonym-aware, and drops weak matches", () => {
    const pool = [
      person("a", "a@x.test", "Built apps with reactjs, node, postgres and docker"),         // 4/4 via synonyms
      person("b", "b@x.test", "React and Node.js developer"),                                 // 2/4 = 50%
      person("c", "c@x.test", "React only"),                                                  // 1/4 = 25%: dropped
      person("d", "d@x.test", "Accountant, Excel, SAP"),                                      // 0: dropped
    ];
    const { matches, requiredSkills, reason } = rankTalent(job, pool);
    assert.deepEqual(requiredSkills, job.requiredSkills);
    assert.equal(reason, null);
    assert.deepEqual(matches.map((m) => [m.candidateId, m.matchPercent]), [["a", 100], ["b", 50]]);
    assert.deepEqual(matches[1].matched, ["React", "Node.js"]);
    assert.deepEqual(matches[1].missing, ["PostgreSQL", "Docker"]);
  });

  test("leaves out people already in the job and people hired elsewhere", () => {
    const pool = [
      person("a", "A@x.test", "React Node.js PostgreSQL Docker"),
      person("b", "b@x.test", "React Node.js PostgreSQL Docker", { status: S.HIRED }),
    ];
    assert.equal(rankTalent(job, pool, new Set(["a@x.test"])).matches.length, 0);
    assert.equal(rankTalent(job, pool, new Set(["a@x.test"])).reason, "no_matches");
  });

  test("one row per person: their best application, and an interview score breaks a tie", () => {
    const pool = [
      person("a1", "same@x.test", "React Node.js"),
      person("a2", "same@x.test", "React Node.js PostgreSQL"),
      person("b", "b@x.test", "React Node.js PostgreSQL", { finalScore: 81, status: S.FINAL_SHORTLISTED }),
    ];
    const { matches } = rankTalent(job, pool);
    assert.deepEqual(matches.map((m) => m.candidateId), ["b", "a2"]);
    assert.equal(matches[0].highlight.text, "Runner-up: made the final shortlist");
  });

  test("a job without required skills can't be matched, and the list is capped", () => {
    assert.equal(rankTalent({ ...job, requiredSkills: [] }, [person("a", "a@x.test", "React")]).reason, "no_required_skills");
    const many = Array.from({ length: MAX_MATCHES + 5 }, (_, i) => person(`p${i}`, `p${i}@x.test`, "React Node.js PostgreSQL Docker"));
    assert.equal(rankTalent(job, many).matches.length, MAX_MATCHES);
  });

  test("pastHighlight says how far they got last time", () => {
    assert.equal(pastHighlight({ status: S.FINAL_REJECTED, finalScore: 64 }).text, "Interviewed: final score 64");
    assert.equal(pastHighlight({ status: S.NOT_SHORTLISTED, fitScore: 55, finalScore: null }).text, "Resume fit 55 for that job");
    assert.equal(pastHighlight({ status: S.NEW, fitScore: null, finalScore: null }).text, "Applied, not screened");
  });
});

describe("Talent pool in the database", () => {
  let ready = false;
  let owner;
  let other;
  let oldJob;
  let newJob;
  const ids = {};

  before(async () => {
    try {
      await db.execute(sql`select 1`);
      ready = true;
    } catch {
      return;
    }
    owner = `test-talent-${randomUUID()}`;
    other = `test-talent-${randomUUID()}`;
    await db.insert(users).values([
      { id: owner, email: `${owner}@raasta.test`, name: "Talent Owner", role: "recruiter", modes: ["recruiter"] },
      { id: other, email: `${other}@raasta.test`, name: "Someone Else", role: "recruiter", modes: ["recruiter"] },
    ]);
    [oldJob] = await db.insert(jobs).values({ userId: owner, title: "Backend Developer", status: "closed", requiredSkills: ["Node.js"] }).returning();
    [newJob] = await db.insert(jobs).values({ userId: owner, title: "Full-stack Developer", status: "published", requiredSkills: ["React", "Node.js", "PostgreSQL"] }).returning();
    const [otherJob] = await db.insert(jobs).values({ userId: other, title: "Other company's job", status: "published", requiredSkills: ["React"] }).returning();
    const rows = await db.insert(candidates).values([
      { jobId: oldJob.id, userId: owner, name: "Runner Up", email: "runner@cand.test", source: "direct", status: S.FINAL_SHORTLISTED, fitScore: 84, finalScore: 79, parsedData: { _resumeText: "React, Node.js and PostgreSQL for five years", yearsExperience: 5 } },
      { jobId: oldJob.id, userId: owner, name: "Not Enough", email: "weak@cand.test", source: "direct", status: S.NOT_SHORTLISTED, fitScore: 30, parsedData: { _resumeText: "React" } },
      { jobId: otherJob.id, userId: other, name: "Other Recruiter's Applicant", email: "private@cand.test", source: "direct", status: S.NOT_SHORTLISTED, parsedData: { _resumeText: "React Node.js PostgreSQL" } },
    ]).returning();
    for (const r of rows) ids[r.email] = r.id;
  });

  after(async () => {
    if (!ready) return;
    await db.delete(users).where(eq(users.id, owner));
    await db.delete(users).where(eq(users.id, other));
  });

  test("finds only the owner's own past applicants who fit", async (t) => {
    if (!ready) return t.skip("no database");
    const result = await findTalentMatches(newJob);
    assert.deepEqual(result.matches.map((m) => m.name), ["Runner Up"]);
    assert.equal(result.matches[0].matchPercent, 100);
    assert.equal(result.matches[0].fromJob, "Backend Developer");
    assert.equal(result.matches[0].yearsExperience, 5);
  });

  test("adds them as new candidates, queues screening once, and never twice", async (t) => {
    if (!ready) return t.skip("no database");
    const queued = [];
    const deps = { queueScreening: async (list) => { queued.push(...list); } };
    const first = await addFromTalentPool(newJob, [ids["runner@cand.test"], ids["private@cand.test"]], deps);
    assert.deepEqual(first.added.map((a) => a.name), ["Runner Up"]);
    // Another recruiter's applicant is not visible to this one
    assert.deepEqual(first.skipped.map((s) => s.reason), ["not found"]);
    assert.deepEqual(queued, first.added.map((a) => a.id));

    const [row] = await db.select().from(candidates).where(eq(candidates.id, first.added[0].id));
    assert.equal(row.jobId, newJob.id);
    assert.equal(row.status, S.NEW);
    assert.equal(row.source, TALENT_POOL_SOURCE);
    assert.equal(row.fitScore, null);
    assert.equal(row.sourceData.fromCandidateId, ids["runner@cand.test"]);
    // The old application is untouched
    const [old] = await db.select().from(candidates).where(eq(candidates.id, ids["runner@cand.test"]));
    assert.equal(old.status, S.FINAL_SHORTLISTED);

    const again = await addFromTalentPool(newJob, [ids["runner@cand.test"]], deps);
    assert.equal(again.added.length, 0);
    assert.equal(again.skipped[0].reason, "already in this job");
    // …and they no longer show up as a match for this job
    assert.equal((await findTalentMatches(newJob)).matches.length, 0);
  });
});
