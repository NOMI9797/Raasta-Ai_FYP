// Job workspace: each job is one page holding all its hiring steps, its agent and its timeline.
// Checks the funnel, the "next step" line, the tab badges, the links into the workspace, the timeline
// that merges your work, the agent's, the AI's and the candidates', and (database) the header and
// timeline read for a real job. Expected values are worked out by hand from the inputs.
// Run: npm run test:hiring:workspace   (or: npx tsx --test tests/hiring/job-workspace.test.js)
import "../../libs/load-env"; // first: the database client reads DATABASE_URL when it loads
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { eq, sql } from "drizzle-orm";
import { db } from "../../libs/db";
import { agentActions, agentRuns, candidates, interviewQuestions, interviews, jobPublications, jobs, users } from "../../libs/schema";
import { CANDIDATE_STATUS as S } from "../../libs/hiring/statuses";
import { isPublished, jobFunnel, jobFunnelStages, jobNextStep, jobTabBadges } from "../../libs/hiring/job-summary";
import { buildJobActivity, jobActivityTotals } from "../../libs/hiring/job-activity";
import { JOB_STEPS, JOB_TABS, jobHref, tabForStage } from "../../libs/hiring/job-tabs";
import { findJobForUser, loadJobSummary } from "../../libs/hiring/job-workspace";
import { loadJobActivity } from "../../libs/hiring/job-activity";

const ZERO = jobFunnel({});
const next = (changes, opts) => jobNextStep({ ...ZERO, published: true, ...changes }, opts);

// ─── Funnel and badges ───
describe("Job funnel", () => {
  // a: new, not screened · b: new, screening queued · c: new, scored (shortlist hasn't looked) · d: screened
  // e: shortlisted · f: invited · g: invite expired · h: interviewing · i: interviewed · j: final shortlist
  // k: hired · l: rejected without screening · m: not shortlisted
  const people = [
    { id: "a", status: S.NEW },
    { id: "b", status: S.NEW, fitAnalysis: { queuedAt: "2026-12-05T10:00:00Z" } },
    { id: "c", status: S.NEW, fitScore: 80, screenedAt: "2026-12-05T09:00:00Z" },
    { id: "d", status: S.SCREENED, fitScore: 60, screenedAt: "2026-12-05T09:00:00Z" },
    { id: "e", status: S.SHORTLISTED, fitScore: 90 },
    { id: "f", status: S.INTERVIEW_INVITED },
    { id: "g", status: S.INTERVIEW_EXPIRED },
    { id: "h", status: S.INTERVIEW_IN_PROGRESS },
    { id: "i", status: S.INTERVIEW_COMPLETED },
    { id: "j", status: S.FINAL_SHORTLISTED },
    { id: "k", status: S.HIRED },
    { id: "l", status: S.REJECTED },
    { id: "m", status: S.NOT_SHORTLISTED, fitScore: 30 },
  ];

  test("counts how far every candidate got, and the work waiting at each step", () => {
    const c = jobFunnel({ candidates: people, questions: 6, job: { published: { linkedin: null, rozee: { url: "x" }, indeed: null } } });
    assert.deepEqual(c, {
      applied: 13,
      screened: 10,    // c, d (scored) + e-k, m (got past screening); not a, b (waiting) or l (rejected unscreened)
      shortlisted: 7,  // e f g h i j k
      invited: 6,      // f g h i j k
      interviewed: 3,  // i j k
      final: 2,        // j k
      hired: 1,        // k
      toScreen: 1,     // a
      screeningQueued: 1, // b
      toShortlist: 2,  // c (scored, still new) + d
      toInvite: 1,     // e
      expiredInvites: 1, // g
      interviewing: 2, // f h
      toDecide: 1,     // i
      toHire: 1,       // j
      questions: 6,
      published: true, // live on Rozee.pk
    });
  });

  test("the funnel stages link to the tab where that work happens", () => {
    const stages = jobFunnelStages(jobFunnel({ candidates: people }));
    assert.deepEqual(stages.map((s) => [s.key, s.tab, s.count]), [
      ["applied", "screening", 13], ["screened", "screening", 10], ["shortlisted", "shortlist", 7],
      ["invited", "interviews", 6], ["interviewed", "interviews", 3], ["final", "decisions", 2],
    ]);
  });

  test("tab badges count the work waiting in each tab", () => {
    assert.deepEqual(jobTabBadges(jobFunnel({ candidates: people }), { pendingApprovals: 2 }), { overview: 2, screening: 1, shortlist: 2, interviews: 2, decisions: 1 });
  });

  test("a job is published when its post is live anywhere, or its status says so", () => {
    assert.equal(isPublished({ published: { linkedin: null, rozee: null, indeed: null } }), false);
    assert.equal(isPublished({ published: { indeed: { url: "u" } } }), true);
    assert.equal(isPublished({ status: "published" }), true);
    assert.equal(isPublished(null), false);
  });
});

// ─── Next step ───
describe("Next step", () => {
  test("the agent's requests come first, then interviewed candidates waiting for a decision", () => {
    const req = next({ applied: 5, toDecide: 1 }, { pendingApprovals: 2 });
    assert.deepEqual([req.tab, req.title], ["overview", "Review 2 requests from the agent"]);
    const decide = next({ applied: 5, toDecide: 2, toScreen: 3 });
    assert.deepEqual([decide.tab, decide.title], ["decisions", "Decide on 2 interviewed candidates"]);
  });

  test("a new job is published first; once live it waits for applications", () => {
    assert.deepEqual([next({ published: false }).tab, next({ published: false }).title], ["post", "Publish the job post"]);
    const waiting = next({});
    assert.deepEqual([waiting.tab, waiting.title, waiting.tone], ["post", "Waiting for applications", "waiting"]);
  });

  test("a paused agent is pointed out; a working agent sends you to the timeline", () => {
    assert.equal(next({ applied: 3, toScreen: 3 }, { agent: { status: "paused" } }).title, "The agent is paused");
    const working = next({ applied: 3, toScreen: 3 }, { agent: { status: "waiting", mode: "autopilot" } });
    assert.deepEqual([working.tab, working.tone], ["activity", "waiting"]);
    assert.match(working.detail, /^Auto mode/);
  });

  test("by hand, the steps follow the pipeline: screen, shortlist, questions, invite", () => {
    assert.deepEqual([next({ applied: 4, toScreen: 2, toShortlist: 1 }).tab, next({ applied: 4, toScreen: 2 }).title], ["screening", "Screen 2 new applications"]);
    assert.deepEqual([next({ applied: 4, toShortlist: 1, toInvite: 1 }).tab, next({ applied: 4, toShortlist: 1 }).title], ["shortlist", "Shortlist 1 screened candidate"]);
    const noQuestions = next({ applied: 4, toInvite: 2 });
    assert.deepEqual([noQuestions.tab, noQuestions.title], ["interviews", "Prepare the interview questions"]);
    assert.equal(next({ applied: 4, toInvite: 2, questions: 5 }).title, "Invite 2 shortlisted candidates to an interview");
  });

  test("then expired invites, screening in progress, interviews under way, the final shortlist, then nothing", () => {
    assert.equal(next({ applied: 4, expiredInvites: 1, screeningQueued: 2 }).title, "1 interview invite expired");
    assert.deepEqual([next({ applied: 4, screeningQueued: 2 }).tab, next({ applied: 4, screeningQueued: 2 }).tone], ["screening", "waiting"]);
    assert.equal(next({ applied: 4, interviewing: 3 }).title, "Waiting for 3 interviews");
    assert.equal(next({ applied: 4, toHire: 1 }).title, "1 candidate is on the final shortlist");
    const done = next({ applied: 4, hired: 1 });
    assert.deepEqual([done.tab, done.tone, done.detail], ["board", "done", "1 person hired."]);
  });
});

// ─── Links into the workspace ───
describe("Workspace links", () => {
  test("the workspace has an overview, the five steps numbered 1-5, the board and the timeline", () => {
    assert.deepEqual(JOB_TABS.map((t) => t.key), ["overview", "post", "screening", "shortlist", "interviews", "decisions", "board", "activity"]);
    assert.deepEqual(JOB_STEPS.map((s) => s.step), [1, 2, 3, 4, 5]);
  });

  test("jobHref builds the address of a tab; unknown tabs and the overview have none", () => {
    assert.equal(jobHref("j1"), "/dashboard/recruiter/jobs/j1");
    assert.equal(jobHref("j1", "overview"), "/dashboard/recruiter/jobs/j1");
    assert.equal(jobHref("j1", "interviews"), "/dashboard/recruiter/jobs/j1?tab=interviews");
    assert.equal(jobHref("j1", "nope"), "/dashboard/recruiter/jobs/j1");
    assert.equal(jobHref("j1", "decisions", { candidate: "c9", empty: "" }), "/dashboard/recruiter/jobs/j1?tab=decisions&candidate=c9");
    assert.equal(jobHref(null, "screening"), "/dashboard/recruiter/jobs");
  });

  test("a candidate opens on the tab of their stage", () => {
    assert.deepEqual(["applied", "shortlisted", "closed", "interview", "evaluation", "decision", undefined].map(tabForStage),
      ["screening", "shortlist", "shortlist", "interviews", "decisions", "decisions", "screening"]);
  });
});

// ─── Timeline ───
describe("Activity timeline", () => {
  const job = { id: "j1", title: "React developer", createdAt: "2026-12-01T08:00:00Z" };
  const people = [
    { id: "c1", name: "Ayesha", source: "indeed", status: S.INTERVIEW_COMPLETED, appliedAt: "2026-12-02T09:00:00Z", screenedAt: "2026-12-02T09:05:00Z", fitScore: 82 },
    { id: "c2", name: "Bilal", source: "indeed", status: S.SHORTLISTED, appliedAt: "2026-12-02T09:04:00Z", screenedAt: "2026-12-02T09:06:00Z", fitScore: 74 },
    { id: "c3", name: "Sara", source: "direct", status: S.FINAL_SHORTLISTED, appliedAt: "2026-12-03T10:00:00Z", finalDecidedAt: "2026-12-04T12:00:00Z", decidedBy: "user-1" },
  ];
  const publications = [
    { id: "p1", platform: "linkedin", status: "published", initiatedBy: "agent", completedAt: "2026-12-01T09:00:00Z" },
    { id: "p2", platform: "rozee", status: "failed", initiatedBy: "user", completedAt: "2026-12-01T09:10:00Z" },
  ];
  const ivs = [{ id: "i1", candidateId: "c1", status: "completed", invitedAt: "2026-12-03T08:00:00Z", startedAt: "2026-12-03T15:00:00Z", endedAt: "2026-12-03T15:20:00Z" }];
  const actions = [
    // the agent sent c1's invite after you approved it: the invite event becomes the agent's
    { id: "a1", candidateId: "c1", action: "send_invites", status: "executed", decidedBy: "user-1", createdAt: "2026-12-03T07:50:00Z", executedAt: "2026-12-03T08:01:00Z", summary: "Invite Ayesha" },
    { id: "a2", candidateId: "c2", action: "shortlist", status: "executed", decidedBy: "agent", createdAt: "2026-12-02T10:00:00Z", executedAt: "2026-12-02T10:00:00Z", summary: "Shortlisted Bilal (fit 74)" },
    { id: "a3", candidateId: "c2", action: "send_invites", status: "pending", createdAt: "2026-12-04T09:00:00Z", summary: "Invite Bilal" },
    { id: "a4", candidateId: "c3", action: "hold_back", status: "superseded", createdAt: "2026-12-03T11:00:00Z", summary: "old" },
  ];
  const events = buildJobActivity({ job, publications, candidates: people, interviews: ivs, actions });

  test("merges your work, the agent's, the AI's and the candidates', newest first", () => {
    assert.deepEqual(events.map((e) => [e.text, e.actor]), [
      ["Final decision for Sara: Final shortlist", "you"],
      ["Asks to send interview invite: Bilal", "agent"],
      ["Ayesha finished the interview", "candidate"],   // 3 Dec 15:20
      ["Ayesha started the interview", "candidate"],    // 3 Dec 15:00
      ["Sara applied through the apply page", "candidate"], // 3 Dec 10:00
      ["Ayesha invited to an AI interview", "agent"],
      ["Bilal shortlisted", "agent"],     // carried out: what it did, not the request's wording
      ["Bilal screened: fit 74/100", "ai"],
      ["Ayesha screened: fit 82/100", "ai"],
      ["2 people applied through Indeed", "candidate"],
      ["Job post published on LinkedIn", "agent"],
      ["Job created: React developer", "you"],
    ]);
  });

  test("an agent action that left a record marks it as the agent's (approved by you); withdrawn ones are left out", () => {
    const invite = events.find((e) => e.kind === "invited");
    assert.deepEqual([invite.actor, invite.approvedByYou, invite.interviewId], ["agent", true, "i1"]);
    assert.equal(events.filter((e) => e.kind === "invited").length, 1, "one line, not two");
    assert.equal(events.some((e) => e.text === "old"), false);
    assert.equal(events.find((e) => e.status === "pending").tab, "overview");
  });

  test("every event links to its step; a failed post isn't shown as published", () => {
    const tabs = Object.fromEntries(events.map((e) => [e.kind, e.tab]));
    assert.deepEqual(tabs, {
      final_decision: "decisions", agent_request: "overview", applied: "screening", interview_completed: "interviews",
      interview_started: "interviews", invited: "interviews", shortlisted: "shortlist", screened: "screening",
      post_published: "post", job_created: "post",
    });
    assert.equal(events.filter((e) => e.kind === "post_published").length, 1);
  });

  test("totals per actor show how much the agent and the AI did", () => {
    assert.deepEqual(jobActivityTotals(events), { you: 2, agent: 3, ai: 2, candidate: 4, pending: 1 });
  });
});

// ─── Database: the header and timeline for a real job ───
describe("Job workspace header and timeline (database)", () => {
  let ready = false;
  let owner;
  let other;
  let job;
  let run;

  before(async () => {
    try {
      await db.execute(sql`select 1`);
      ready = true;
    } catch {
      return;
    }
    owner = { id: `test-hiring-${randomUUID()}`, role: "recruiter" };
    other = { id: `test-hiring-${randomUUID()}`, role: "recruiter" };
    await db.insert(users).values([
      { id: owner.id, email: `${owner.id}@raasta.test`, name: "Test Recruiter", role: "recruiter", modes: ["recruiter"] },
      { id: other.id, email: `${other.id}@raasta.test`, name: "Other Recruiter", role: "recruiter", modes: ["recruiter"] },
    ]);
    [job] = await db.insert(jobs).values({ userId: owner.id, title: "Workspace test job", status: "published" }).returning();
    await db.insert(jobPublications).values({ jobId: job.id, userId: owner.id, platform: "indeed", mode: "handoff", status: "published", postUrl: "https://indeed.test/p", completedAt: new Date() });
    await db.insert(interviewQuestions).values({ userId: owner.id, jobId: job.id, question: "Tell us about React hooks", idealAnswer: "State and effects in function components", category: "technical", difficulty: "medium", orderIndex: 0 });
    const people = await db.insert(candidates).values([
      { jobId: job.id, userId: owner.id, name: "New One", email: "new@cand.test", source: "direct", status: S.NEW },
      { jobId: job.id, userId: owner.id, name: "Short Listed", email: "short@cand.test", source: "indeed", status: S.SHORTLISTED, fitScore: 88, screenedAt: new Date() },
      { jobId: job.id, userId: owner.id, name: "Inter Viewed", email: "iv@cand.test", source: "indeed", status: S.INTERVIEW_COMPLETED, fitScore: 79, screenedAt: new Date() },
    ]).returning();
    const interviewed = people.find((p) => p.status === S.INTERVIEW_COMPLETED);
    await db.insert(interviews).values({ userId: owner.id, jobId: job.id, candidateId: interviewed.id, tokenHash: `test-${randomUUID()}`, expiresAt: new Date(Date.now() + 86400000), status: "completed", startedAt: new Date(Date.now() - 3600000), endedAt: new Date(Date.now() - 1800000) });
    [run] = await db.insert(agentRuns).values({ userId: owner.id, pipelineType: "recruiter", jobId: job.id, mode: "assisted", status: "waiting", totalSteps: 13, config: { jobId: job.id } }).returning();
    const shortlisted = people.find((p) => p.status === S.SHORTLISTED);
    await db.insert(agentActions).values({ agentRunId: run.id, userId: owner.id, jobId: job.id, candidateId: shortlisted.id, action: "send_invites", route: "ask", status: "pending", summary: "Invite Short Listed" });
  });

  after(async () => {
    if (owner) await db.delete(users).where(eq(users.id, owner.id));
    if (other) await db.delete(users).where(eq(users.id, other.id));
  });

  test("only the owner (or an admin) can open a job", async (t) => {
    if (!ready) return t.skip("database not reachable");
    assert.equal((await findJobForUser(job.id, owner))?.id, job.id);
    assert.equal(await findJobForUser(job.id, other), null);
    assert.equal((await findJobForUser(job.id, { id: other.id, role: "admin" }))?.id, job.id);
  });

  test("the header shows the funnel, the agent, what waits for you and the next step", async (t) => {
    if (!ready) return t.skip("database not reachable");
    const s = await loadJobSummary(job);
    assert.deepEqual(s.funnel.map((f) => f.count), [3, 2, 2, 1, 1, 0]);
    assert.equal(s.job.published.indeed.url, "https://indeed.test/p");
    assert.equal(s.counts.questions, 1);
    assert.equal(s.agent.active.id, run.id);
    assert.equal(s.agent.pendingApprovals, 1);
    assert.deepEqual([s.next.tab, s.next.title], ["overview", "Review 1 request from the agent"]);
    assert.deepEqual(s.badges, { overview: 1, screening: 1, shortlist: 0, interviews: 1, decisions: 1 });
  });

  test("the timeline has the post, the applications, the interview and the agent's waiting request", async (t) => {
    if (!ready) return t.skip("database not reachable");
    const events = await loadJobActivity(job.id);
    const kinds = events.map((e) => e.kind);
    for (const k of ["post_published", "applied", "screened", "invited", "interview_started", "interview_completed", "agent_request", "job_created"]) {
      assert.ok(kinds.includes(k), `has ${k}`);
    }
    assert.equal(events.find((e) => e.kind === "agent_request").text, "Asks to send interview invite: Short Listed");
  });
});
