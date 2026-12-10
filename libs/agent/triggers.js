// Wake the supervised agent when something it cares about happens (new screening result,
// finished interview, recruiter approval). Several events close together share one tick.
// Never throws: a missed tick is caught up by the worker's periodic sweep. Relative imports only.
import { getRedisClient } from "../redis";
import { enqueue } from "../hiring/queue";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db";
import { agentRuns } from "../schema";
import { ACTIVE_RUN_STATUSES, findActiveRecruiterRun } from "./runs";

export const AGENT_ADVANCE_JOB = "agent-advance";
const DEFAULT_DELAY_MS = 2000;

/** Queue one agent-advance for the run; repeated calls within the delay coalesce. */
export async function requestAgentTick(runId, { delayMs = DEFAULT_DELAY_MS, redis, enqueueJob = enqueue } = {}) {
  try {
    const client = redis || getRedisClient();
    const fresh = await client.set(`agent:tick:${runId}`, "1", "PX", Math.max(delayMs, 500), "NX");
    if (!fresh) return { coalesced: true };
    await enqueueJob(AGENT_ADVANCE_JOB, { runId }, { delayMs }, client);
    return { queued: true };
  } catch (error) {
    console.error("Failed to queue agent tick:", error?.message);
    return { error: true };
  }
}

/**
 * Wake the sales agents working on this campaign (new leads, a new contact). Without it they saw new
 * leads only at the worker's 15-minute sweep, which looked like the agent was stuck.
 */
export async function requestAgentTickForCampaign(campaignId, { database = db, ...options } = {}) {
  try {
    const runs = await database.select({ id: agentRuns.id }).from(agentRuns)
      .where(and(eq(agentRuns.campaignId, campaignId), eq(agentRuns.pipelineType, "sales_operator"), inArray(agentRuns.status, ACTIVE_RUN_STATUSES)));
    await Promise.all(runs.map((r) => requestAgentTick(r.id, { delayMs: 0, ...options })));
    return runs.map((r) => r.id);
  } catch (error) {
    console.error("Failed to wake the campaign's agent:", error?.message);
    return [];
  }
}

/** Wake the agent that manages this job, if any. Returns the run id or null. */
export async function requestAgentTickForJob(jobId, options = {}) {
  try {
    const run = await findActiveRecruiterRun(jobId, options);
    if (!run) return null;
    await requestAgentTick(run.id, options);
    return run.id;
  } catch (error) {
    console.error("Failed to find the job's agent:", error?.message);
    return null;
  }
}
