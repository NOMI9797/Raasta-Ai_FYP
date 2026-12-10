// Everything the campaign workspace header needs, read for one campaign: the campaign, its funnel,
// its agent and what waits for the user. The rules live in campaign-summary.js (pure). Relative imports only.
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "../db";
import { agentActions, agentRuns, agentSteps, campaigns, leads, meetings, messages } from "../schema";
import { ACTIVE_RUN_STATUSES, SALES_PIPELINE } from "../agent/runs";
import { ACTION_STATUS } from "../agent/actions";
import { agentStuck, campaignFunnel, campaignNextStep, funnelStages, tabBadges } from "./campaign-summary";
import { campaignStatus, isLeadFinished } from "./campaign-status";

/** The campaign if this user may open it (admins open every campaign), else null. */
export async function findCampaignForUser(campaignId, user, { database = db } = {}) {
  const conditions = [eq(campaigns.id, campaignId)];
  if (user.role !== "admin") conditions.push(eq(campaigns.userId, user.id));
  const [campaign] = await database.select().from(campaigns).where(and(...conditions)).limit(1);
  return campaign || null;
}

export async function loadCampaignSummary(campaign, { database = db, now = new Date() } = {}) {
  const id = campaign.id;
  const [leadRows, messageRows, meetingRows, runs, pending] = await Promise.all([
    database.select({
      id: leads.id, source: leads.source, status: leads.status, sourceData: leads.sourceData, messageSent: leads.messageSent,
      messageError: leads.messageError, conversationStatus: leads.conversationStatus,
    }).from(leads).where(eq(leads.campaignId, id)),
    database.select({ leadId: messages.leadId, content: messages.content, status: messages.status, channel: messages.channel, recipient: messages.recipient, createdAt: messages.createdAt })
      .from(messages).where(eq(messages.campaignId, id)),
    database.select({ leadId: meetings.leadId, status: meetings.status, startAt: meetings.startAt, endAt: meetings.endAt }).from(meetings).where(eq(meetings.campaignId, id)),
    database.select().from(agentRuns)
      .where(and(eq(agentRuns.campaignId, id), eq(agentRuns.pipelineType, SALES_PIPELINE)))
      .orderBy(desc(agentRuns.createdAt)).limit(10),
    database.select({ id: agentActions.id }).from(agentActions)
      .where(and(eq(agentActions.campaignId, id), eq(agentActions.status, ACTION_STATUS.PENDING), isNotNull(agentActions.leadId))),
  ]);

  // Lead stats per platform, so each platform tab can show its own numbers
  const byPlatform = {};
  for (const l of leadRows) byPlatform[l.source || "linkedin"] = (byPlatform[l.source || "linkedin"] || 0) + 1;

  const activeRun = runs.find((r) => ACTIVE_RUN_STATUSES.includes(r.status)) || null;
  const steps = activeRun ? await database.select().from(agentSteps).where(inArray(agentSteps.agentRunId, [activeRun.id])).orderBy(agentSteps.stepIndex) : [];
  const counts = campaignFunnel({ leads: leadRows, messages: messageRows, meetings: meetingRows, now });
  const agent = activeRun ? { status: activeRun.status, mode: activeRun.mode, stuck: agentStuck(activeRun.results, activeRun.config?.minFitScore ?? 50) } : null;
  const pendingApprovals = pending.length;

  // The status as it stands now (the campaigns list stores it; the header shouldn't wait for that)
  const status = campaignStatus({ current: campaign.status, leadCount: leadRows.length, finishedCount: leadRows.filter(isLeadFinished).length });

  return {
    campaign: { ...campaign, status },
    counts,
    byPlatform,
    funnel: funnelStages(counts),
    next: campaignNextStep(counts, { agent, pendingApprovals, lastStop: !activeRun ? runs[0]?.results?.stopReason || null : null }),
    badges: tabBadges(counts, { pendingApprovals }),
    agent: {
      active: activeRun ? { ...activeRun, campaignName: campaign.name, steps } : null,
      lastRun: activeRun ? null : runs[0] ? { id: runs[0].id, status: runs[0].status, mode: runs[0].mode, completedAt: runs[0].completedAt, createdAt: runs[0].createdAt, errorMessage: runs[0].errorMessage, stopReason: runs[0].results?.stopReason || null } : null,
      pendingApprovals,
    },
  };
}
