// A job's timeline: what you did, what the agent did, what the AI worked out and what candidates did,
// in one list. buildJobActivity is pure (unit-tested); loadJobActivity reads the rows for one job.
// Relative imports only.
import { desc, eq } from "drizzle-orm";
import { db } from "../db";
import { agentActions, candidates, interviews, jobPublications, jobs } from "../schema";
import { ACTION_POLICY, AGENT_ACTION } from "../agent/policy";
import { CANDIDATE_STATUS, STATUS_META } from "./statuses";

// you: the recruiter · agent: the hiring agent · ai: automatic work (screening, evaluation) · candidate
export const JOB_ACTOR = { YOU: "you", AGENT: "agent", AI: "ai", CANDIDATE: "candidate" };

// Which tab an event belongs to, so the timeline can link to it
export const JOB_EVENT_TAB = {
  job_created: "post",
  post_published: "post",
  applied: "screening",
  screened: "screening",
  shortlisted: "shortlist",
  not_shortlisted: "shortlist",
  invited: "interviews",
  interview_started: "interviews",
  interview_completed: "interviews",
  invite_expired: "interviews",
  final_decision: "decisions",
  hired: "decisions",
  agent_request: "overview",
  agent: "activity",
};

// An agent action and the record it left behind describe the same event
const ACTION_EVENT = {
  [AGENT_ACTION.PUBLISH_POST]: "post_published",
  [AGENT_ACTION.SCREEN]: "screened",
  [AGENT_ACTION.SHORTLIST]: "shortlisted",
  [AGENT_ACTION.HOLD_BACK]: "not_shortlisted",
  [AGENT_ACTION.SEND_INVITES]: "invited",
  [AGENT_ACTION.FINAL_DECISION]: "final_decision",
  [AGENT_ACTION.HIRE]: "hired",
};
const MATCH_WINDOW_MS = 15 * 60 * 1000;
// Several applications close together are one event ("6 people applied through Indeed")
const BATCH_WINDOW_MS = 10 * 60 * 1000;
// Rozee.pk and Indeed applicants are imported with their source; everyone else applied on the apply page
// (the apply form stores the column's default, "linkedin", so it can't say where they saw the post)
const SOURCE_LABEL = { rozee: "Rozee.pk", indeed: "Indeed" };
// What a carried-out action did, when no record of its own shows it
const DONE_TEXT = {
  [AGENT_ACTION.WRITE_POST]: "Job post written",
  [AGENT_ACTION.PUBLISH_POST]: "Job post published",
  [AGENT_ACTION.SCREEN]: "{candidate} screened",
  [AGENT_ACTION.PREPARE_QUESTIONS]: "Interview questions prepared",
  [AGENT_ACTION.SHORTLIST]: "{candidate} shortlisted",
  [AGENT_ACTION.HOLD_BACK]: "{candidate} not shortlisted",
  [AGENT_ACTION.SEND_INVITES]: "{candidate} invited to an AI interview",
  [AGENT_ACTION.FINAL_DECISION]: "Final decision for {candidate}",
  [AGENT_ACTION.HIRE]: "{candidate} hired",
};
const PLATFORM_LABEL = { linkedin: "LinkedIn", rozee: "Rozee.pk", indeed: "Indeed" };

const time = (d) => (d ? new Date(d).getTime() : NaN);

/**
 * @param job          { id, title, createdAt }
 * @param publications [{ id, platform, status, initiatedBy, completedAt, createdAt }]
 * @param candidates   [{ id, name, source, status, appliedAt, screenedAt, fitScore, finalDecidedAt, decidedBy }]
 * @param interviews   [{ id, candidateId, status, invitedAt, startedAt, endedAt, expiresAt }]
 * @param actions      the agent's actions on this job: [{ id, candidateId, action, status, summary, decidedBy, createdAt, executedAt }]
 * @returns events, newest first: { id, at, actor, kind, tab, text, candidateId, candidateName, status?, approvedByYou?, interviewId? }
 */
export function buildJobActivity({ job = null, publications = [], candidates: rows = [], interviews: interviewRows = [], actions = [], limit = 200 }) {
  const byId = new Map(rows.map((c) => [c.id, c]));
  const events = [];
  const push = (e) => {
    if (!Number.isFinite(time(e.at))) return;
    const cand = e.candidateId ? byId.get(e.candidateId) : null;
    events.push({ actor: JOB_ACTOR.YOU, tab: JOB_EVENT_TAB[e.kind] || "activity", candidateName: cand?.name || null, ...e });
  };

  if (job?.createdAt) push({ id: `job-${job.id}`, at: job.createdAt, kind: "job_created", text: `Job created: ${job.title || "untitled"}` });

  for (const p of publications) {
    if (p.status !== "published") continue;
    push({
      id: `pub-${p.id}`, at: p.completedAt || p.createdAt, kind: "post_published",
      actor: p.initiatedBy === "agent" ? JOB_ACTOR.AGENT : JOB_ACTOR.YOU,
      text: `Job post published on ${PLATFORM_LABEL[p.platform] || p.platform}`,
    });
  }

  // Applications, grouped by where they came from and when
  const applied = rows.filter((c) => Number.isFinite(time(c.appliedAt))).sort((a, b) => time(a.appliedAt) - time(b.appliedAt));
  let batch = null;
  const flush = () => {
    if (!batch) return;
    const n = batch.people.length;
    const where = SOURCE_LABEL[batch.source] || "the apply page";
    push({
      id: `applied-${batch.people[0].id}`, at: batch.at, kind: "applied", actor: JOB_ACTOR.CANDIDATE,
      text: n === 1 ? `{candidate} applied through ${where}` : `${n} people applied through ${where}`,
      candidateId: n === 1 ? batch.people[0].id : null, count: n,
    });
    batch = null;
  };
  for (const c of applied) {
    const source = SOURCE_LABEL[c.source] ? c.source : "apply";
    if (batch && batch.source === source && time(c.appliedAt) - time(batch.last) <= BATCH_WINDOW_MS) {
      batch.people.push(c);
      batch.last = c.appliedAt;
    } else {
      flush();
      batch = { source, at: c.appliedAt, last: c.appliedAt, people: [c] };
    }
  }
  flush();

  for (const c of rows) {
    if (c.screenedAt && c.fitScore != null) {
      push({ id: `scr-${c.id}`, at: c.screenedAt, kind: "screened", actor: JOB_ACTOR.AI, candidateId: c.id, text: `{candidate} screened: fit ${c.fitScore}/100` });
    }
    if (c.finalDecidedAt && [CANDIDATE_STATUS.FINAL_SHORTLISTED, CANDIDATE_STATUS.FINAL_REJECTED, CANDIDATE_STATUS.HIRED].includes(c.status)) {
      const hired = c.status === CANDIDATE_STATUS.HIRED;
      push({
        id: `fin-${c.id}`, at: c.finalDecidedAt, kind: hired ? "hired" : "final_decision", candidateId: c.id,
        actor: c.decidedBy === "system" ? JOB_ACTOR.AI : JOB_ACTOR.YOU,
        text: hired ? "{candidate} hired" : `Final decision for {candidate}: ${STATUS_META[c.status].label}`,
      });
    }
  }

  for (const iv of interviewRows) {
    push({ id: `inv-${iv.id}`, at: iv.invitedAt, kind: "invited", candidateId: iv.candidateId, interviewId: iv.id, text: "{candidate} invited to an AI interview" });
    if (iv.startedAt) push({ id: `ivs-${iv.id}`, at: iv.startedAt, kind: "interview_started", actor: JOB_ACTOR.CANDIDATE, candidateId: iv.candidateId, interviewId: iv.id, text: "{candidate} started the interview" });
    if (iv.endedAt && iv.status === "completed") push({ id: `ive-${iv.id}`, at: iv.endedAt, kind: "interview_completed", actor: JOB_ACTOR.CANDIDATE, candidateId: iv.candidateId, interviewId: iv.id, text: "{candidate} finished the interview" });
    if (iv.status === "expired") push({ id: `ivx-${iv.id}`, at: iv.expiresAt, kind: "invite_expired", actor: JOB_ACTOR.CANDIDATE, candidateId: iv.candidateId, interviewId: iv.id, text: "{candidate}'s interview invite expired unused" });
  }

  // The agent's actions: one that left a record above marks that record as the agent's;
  // the rest (requests waiting for you, shortlist decisions, steps without a record) are events of their own
  for (const a of actions) {
    const kind = ACTION_EVENT[a.action];
    const at = a.executedAt || a.createdAt;
    const label = ACTION_POLICY[a.action]?.label || a.action;
    if (a.status === "executed" && kind) {
      const match = events.find((e) => e.kind === kind && e.candidateId === (a.candidateId || null) && e.actor !== JOB_ACTOR.AGENT && Math.abs(time(e.at) - time(at)) <= MATCH_WINDOW_MS);
      if (match) {
        match.actor = JOB_ACTOR.AGENT;
        if (a.decidedBy && a.decidedBy !== "agent") match.approvedByYou = true;
        continue;
      }
    }
    if (a.status === "superseded") continue;
    if (a.status === "pending") {
      push({ id: `act-${a.id}`, at: a.createdAt, kind: "agent_request", actor: JOB_ACTOR.AGENT, status: "pending", candidateId: a.candidateId || null, text: `Asks to ${label.toLowerCase()}${a.candidateId ? ": {candidate}" : ""}`, actionId: a.id });
      continue;
    }
    // Carried out: say what it did; otherwise (failed, dismissed) show what it was about
    const done = a.status === "executed" && DONE_TEXT[a.action];
    push({
      id: `act-${a.id}`, at, kind: kind || "agent", actor: JOB_ACTOR.AGENT, status: a.status, candidateId: a.candidateId || null,
      text: done || a.summary || label,
      approvedByYou: Boolean(a.decidedBy && a.decidedBy !== "agent" && a.status !== "rejected"),
      rejectedByYou: a.status === "rejected",
    });
  }

  return events
    .map((e) => ({ ...e, at: new Date(e.at).toISOString(), text: e.text.replace("{candidate}", e.candidateName || "A candidate") }))
    .sort((a, b) => time(b.at) - time(a.at))
    .slice(0, limit);
}

/** Count events per actor: how much of the work the agent and the AI did. */
export function jobActivityTotals(events) {
  const t = { you: 0, agent: 0, ai: 0, candidate: 0, pending: 0 };
  for (const e of events) {
    if (e.status === "pending") t.pending++;
    else t[e.actor] = (t[e.actor] || 0) + 1;
  }
  return t;
}

export async function loadJobActivity(jobId, { database = db, limit = 200 } = {}) {
  const [[job], publications, rows, interviewRows, actions] = await Promise.all([
    database.select({ id: jobs.id, title: jobs.title, createdAt: jobs.createdAt }).from(jobs).where(eq(jobs.id, jobId)).limit(1),
    database.select({ id: jobPublications.id, platform: jobPublications.platform, status: jobPublications.status, initiatedBy: jobPublications.initiatedBy, completedAt: jobPublications.completedAt, createdAt: jobPublications.createdAt })
      .from(jobPublications).where(eq(jobPublications.jobId, jobId)),
    database.select({
      id: candidates.id, name: candidates.name, source: candidates.source, status: candidates.status, appliedAt: candidates.appliedAt,
      screenedAt: candidates.screenedAt, fitScore: candidates.fitScore, finalDecidedAt: candidates.finalDecidedAt, decidedBy: candidates.decidedBy,
    }).from(candidates).where(eq(candidates.jobId, jobId)),
    database.select({ id: interviews.id, candidateId: interviews.candidateId, status: interviews.status, invitedAt: interviews.invitedAt, startedAt: interviews.startedAt, endedAt: interviews.endedAt, expiresAt: interviews.expiresAt })
      .from(interviews).where(eq(interviews.jobId, jobId)),
    database.select({
      id: agentActions.id, candidateId: agentActions.candidateId, action: agentActions.action, status: agentActions.status, summary: agentActions.summary,
      decidedBy: agentActions.decidedBy, createdAt: agentActions.createdAt, executedAt: agentActions.executedAt,
    }).from(agentActions).where(eq(agentActions.jobId, jobId)).orderBy(desc(agentActions.createdAt)).limit(1000),
  ]);
  return buildJobActivity({ job, publications, candidates: rows, interviews: interviewRows, actions, limit });
}
