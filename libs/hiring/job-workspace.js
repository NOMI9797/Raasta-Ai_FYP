// Everything the job workspace header needs, read for one job: the job, its funnel, its agent and what
// waits for the person. The rules live in job-summary.js (pure). Relative imports only.
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "../db";
import { agentActions, agentConfigs, agentRuns, agentSteps, candidates, interviewQuestions, jobPublications, jobs } from "../schema";
import { ACTIVE_RUN_STATUSES, RECRUITER_PIPELINE } from "../agent/runs";
import { ACTION_STATUS } from "../agent/actions";
import { getRunActivity } from "../agent/run-summary";
import { RECRUITER_STEPS } from "../agent/recruiter-agent";
import { jobFunnel, jobFunnelStages, jobNextStep, jobTabBadges } from "./job-summary";

/** The job if this user may open it (admins open every job), else null. */
export async function findJobForUser(jobId, user, { database = db } = {}) {
  const conditions = [eq(jobs.id, jobId)];
  if (user.role !== "admin") conditions.push(eq(jobs.userId, user.id));
  const [job] = await database.select().from(jobs).where(and(...conditions)).limit(1);
  return job || null;
}

/** Where the job's post is live: { linkedin, rozee, indeed } = { url, at } | null (as the jobs list gives it). */
async function loadPublished(job, database) {
  const rows = await database
    .select({ platform: jobPublications.platform, url: jobPublications.postUrl, at: jobPublications.completedAt })
    .from(jobPublications)
    .where(and(eq(jobPublications.jobId, job.id), eq(jobPublications.status, "published")))
    .orderBy(desc(jobPublications.completedAt));
  const mine = {};
  for (const r of rows) if (!mine[r.platform]) mine[r.platform] = { url: r.url, at: r.at };
  return {
    linkedin: mine.linkedin || (job.linkedinPostUrl ? { url: job.linkedinPostUrl, at: job.publishedAt } : null),
    rozee: mine.rozee || (job.rozeePublishedAt ? { url: job.rozeePostUrl, at: job.rozeePublishedAt } : null),
    indeed: mine.indeed || (job.indeedPublishedAt ? { url: job.indeedPostUrl, at: job.indeedPublishedAt } : null),
  };
}

export async function loadJobSummary(job, { database = db } = {}) {
  const [candidateRows, [questions], runs, pending, configs, published] = await Promise.all([
    database.select({ id: candidates.id, status: candidates.status, fitScore: candidates.fitScore, screenedAt: candidates.screenedAt, fitAnalysis: candidates.fitAnalysis })
      .from(candidates).where(eq(candidates.jobId, job.id)),
    database.select({ n: sql`count(*)::int` }).from(interviewQuestions).where(and(eq(interviewQuestions.jobId, job.id), eq(interviewQuestions.isActive, true))),
    database.select().from(agentRuns).where(and(eq(agentRuns.jobId, job.id), eq(agentRuns.pipelineType, RECRUITER_PIPELINE))).orderBy(desc(agentRuns.createdAt)).limit(10),
    database.select({ id: agentActions.id }).from(agentActions).where(and(eq(agentActions.jobId, job.id), eq(agentActions.status, ACTION_STATUS.PENDING))),
    // The saved agent settings for this job (the newest), so Start can reuse them
    database.select().from(agentConfigs).where(and(eq(agentConfigs.pipelineType, RECRUITER_PIPELINE), sql`${agentConfigs.config}->>'jobId' = ${job.id}`)).orderBy(desc(agentConfigs.updatedAt)).limit(1),
    loadPublished(job, database),
  ]);

  const jobWithPublishing = { ...job, published };
  const activeRun = runs.find((r) => ACTIVE_RUN_STATUSES.includes(r.status)) || null;
  const [steps, activity] = activeRun
    ? await Promise.all([
      database.select().from(agentSteps).where(eq(agentSteps.agentRunId, activeRun.id)).orderBy(agentSteps.stepIndex),
      getRunActivity([activeRun], { database, stepLabels: Object.fromEntries(RECRUITER_STEPS.map((s) => [s.key, s.label])) }),
    ])
    : [[], new Map()];
  const counts = jobFunnel({ candidates: candidateRows, questions: questions?.n || 0, job: jobWithPublishing });
  const agent = activeRun ? { status: activeRun.status, mode: activeRun.mode } : null;
  const pendingApprovals = pending.length;

  return {
    job: jobWithPublishing,
    counts,
    funnel: jobFunnelStages(counts),
    next: jobNextStep(counts, { agent, pendingApprovals }),
    badges: jobTabBadges(counts, { pendingApprovals }),
    agent: {
      active: activeRun ? { ...activeRun, jobTitle: job.title, steps, activity: activity.get(activeRun.id) || null } : null,
      lastRun: activeRun ? null : runs[0] ? { id: runs[0].id, status: runs[0].status, mode: runs[0].mode, completedAt: runs[0].completedAt, createdAt: runs[0].createdAt } : null,
      config: configs[0] || null,
      pendingApprovals,
    },
  };
}
