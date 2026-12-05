// A campaign's timeline: what you did, what the agent did and what the leads did, in one list.
// buildCampaignActivity is pure (unit-tested); loadCampaignActivity reads the rows for one campaign.
// Relative imports only.
import { desc, eq } from "drizzle-orm";
import { db } from "../db";
import { agentActions, conversationMessages, leads, meetings, messages } from "../schema";
import { SALES_ACTION, SALES_POLICY } from "./agent/policy";
import { INTENT_LABELS } from "./conversation/status";

export const ACTOR = { YOU: "you", AGENT: "agent", LEAD: "lead" };

// Which tab an event belongs to, so the timeline can link to it
export const EVENT_TAB = {
  lead_added: "find",
  researched: "research",
  scored: "research",
  skipped: "research",
  message_written: "messages",
  message_approved: "messages",
  email_sent: "outreach",
  linkedin_sent: "outreach",
  invite_sent: "outreach",
  invite_accepted: "outreach",
  reply_received: "conversations",
  reply_sent: "conversations",
  follow_up_sent: "conversations",
  conversation_closed: "conversations",
  meeting_offered: "meetings",
  meeting_booked: "meetings",
  meeting_held: "meetings",
  meeting_no_show: "meetings",
  meeting_cancelled: "meetings",
  agent_request: "overview",
  agent: "activity",
};

// An agent action and the record it left behind describe the same event
const ACTION_EVENT = {
  [SALES_ACTION.WRITE_MESSAGE]: "message_written",
  [SALES_ACTION.SEND_EMAIL]: "email_sent",
  [SALES_ACTION.SEND_INVITE]: "invite_sent",
  [SALES_ACTION.SEND_LINKEDIN_MESSAGE]: "linkedin_sent",
  [SALES_ACTION.SEND_REPLY]: "reply_sent",
  [SALES_ACTION.SEND_FOLLOW_UP]: "follow_up_sent",
  [SALES_ACTION.RESEARCH]: "researched",
  [SALES_ACTION.SCORE]: "scored",
  [SALES_ACTION.SKIP_LEAD]: "skipped",
  [SALES_ACTION.CLOSE_CONVERSATION]: "conversation_closed",
};
const MATCH_WINDOW_MS = 15 * 60 * 1000;
// Several leads added together are one event ("12 leads added from Indeed")
const BATCH_WINDOW_MS = 10 * 60 * 1000;
const PLATFORM_LABEL = { linkedin: "LinkedIn", rozee: "Rozee.pk", indeed: "Indeed" };

const time = (d) => (d ? new Date(d).getTime() : NaN);
const nameOf = (lead) => lead?.company || lead?.sourceData?.company?.name || lead?.name || "a lead";

/**
 * @param leads    lead rows of the campaign
 * @param messages outreach messages: [{ id, leadId, channel, status, createdAt, approvedAt, sentAt }]
 * @param thread   conversation messages: [{ id, leadId, direction, kind, status, intent, sentAt, receivedAt, createdAt }]
 * @param meetings [{ id, leadId, status, bookedBy, createdAt, updatedAt, startAt }]
 * @param actions  the agent's actions on this campaign: [{ id, leadId, action, status, summary, decidedBy, createdAt, executedAt }]
 * @returns events, newest first: { id, at, actor, kind, tab, text, leadId, leadName, status?, approvedByYou? }
 */
export function buildCampaignActivity({ leads: leadRows = [], messages: messageRows = [], thread = [], meetings: meetingRows = [], actions = [], limit = 200 }) {
  const leadById = new Map(leadRows.map((l) => [l.id, l]));
  const events = [];
  const push = (e) => {
    if (!Number.isFinite(time(e.at))) return;
    const lead = e.leadId ? leadById.get(e.leadId) : null;
    events.push({ actor: ACTOR.YOU, tab: EVENT_TAB[e.kind] || "activity", leadName: lead ? nameOf(lead) : null, ...e });
  };

  // Leads added, grouped by platform and time
  const added = [...leadRows].filter((l) => Number.isFinite(time(l.addedAt || l.createdAt))).sort((a, b) => time(a.addedAt || a.createdAt) - time(b.addedAt || b.createdAt));
  let batch = null;
  const flush = () => {
    if (!batch) return;
    const n = batch.leads.length;
    const where = PLATFORM_LABEL[batch.source] || batch.source;
    push({
      id: `added-${batch.leads[0].id}`,
      at: batch.at,
      kind: "lead_added",
      text: n === 1 ? `${nameOf(batch.leads[0])} added from ${where}` : `${n} leads added from ${where}`,
      leadId: n === 1 ? batch.leads[0].id : null,
      count: n,
    });
    batch = null;
  };
  for (const l of added) {
    const at = l.addedAt || l.createdAt;
    const source = l.source || "linkedin";
    if (batch && batch.source === source && time(at) - time(batch.last) <= BATCH_WINDOW_MS) {
      batch.leads.push(l);
      batch.last = at;
    } else {
      flush();
      batch = { source, at, last: at, leads: [l] };
    }
  }
  flush();

  for (const m of messageRows) {
    const email = m.channel === "email";
    push({ id: `msg-w-${m.id}`, at: m.createdAt, kind: "message_written", leadId: m.leadId, text: `${email ? "Email" : "Message"} written for {lead}` });
    if (m.approvedAt) push({ id: `msg-a-${m.id}`, at: m.approvedAt, kind: "message_approved", leadId: m.leadId, text: `${email ? "Email" : "Message"} to {lead} approved` });
    if (m.sentAt) push({ id: `msg-s-${m.id}`, at: m.sentAt, kind: email ? "email_sent" : "linkedin_sent", leadId: m.leadId, text: email ? "Email sent to {lead}" : "LinkedIn message sent to {lead}" });
  }

  for (const l of leadRows) {
    if (l.inviteSentAt) push({ id: `inv-${l.id}`, at: l.inviteSentAt, kind: "invite_sent", leadId: l.id, text: "LinkedIn invite sent to {lead}" });
    if (l.inviteAcceptedAt) push({ id: `acc-${l.id}`, at: l.inviteAcceptedAt, kind: "invite_accepted", actor: ACTOR.LEAD, leadId: l.id, text: "{lead} accepted the LinkedIn invite" });
  }

  for (const t of thread) {
    if (t.direction === "in") {
      const intent = t.intent ? INTENT_LABELS[t.intent] || t.intent : null;
      push({ id: `in-${t.id}`, at: t.receivedAt || t.createdAt, kind: "reply_received", actor: ACTOR.LEAD, leadId: t.leadId, text: `{lead} replied${intent ? `: ${intent}` : ""}` });
    } else if (t.status === "sent" && (t.kind === "reply" || t.kind === "follow_up")) {
      const followUp = t.kind === "follow_up";
      push({ id: `out-${t.id}`, at: t.sentAt || t.createdAt, kind: followUp ? "follow_up_sent" : "reply_sent", leadId: t.leadId, text: followUp ? "Follow-up sent to {lead}" : "Answer sent to {lead}" });
    }
  }

  const MEETING_EVENT = {
    proposed: ["meeting_offered", "Meeting times offered to {lead}"],
    confirmed: ["meeting_booked", "Meeting booked with {lead}"],
    completed: ["meeting_held", "Meeting held with {lead}"],
    no_show: ["meeting_no_show", "{lead} didn't show up for the meeting"],
    cancelled: ["meeting_cancelled", "Meeting with {lead} cancelled"],
  };
  for (const m of meetingRows) {
    const [kind, text] = MEETING_EVENT[m.status] || [];
    if (!kind) continue;
    const at = m.status === "proposed" ? m.createdAt : m.updatedAt || m.createdAt;
    push({ id: `mtg-${m.id}`, at, kind, leadId: m.leadId, text, actor: m.bookedBy === "agent" && ["meeting_offered", "meeting_booked"].includes(kind) ? ACTOR.AGENT : kind === "meeting_no_show" ? ACTOR.LEAD : ACTOR.YOU });
  }

  // The agent's actions: one that left a record above marks that record as the agent's;
  // the rest (requests waiting for you, research, scores, skips…) are events of their own
  for (const a of actions) {
    const kind = ACTION_EVENT[a.action];
    const at = a.executedAt || a.createdAt;
    if (a.status === "executed" && kind) {
      const match = events.find((e) => e.kind === kind && e.leadId === a.leadId && e.actor !== ACTOR.AGENT && Math.abs(time(e.at) - time(at)) <= MATCH_WINDOW_MS);
      if (match) {
        match.actor = ACTOR.AGENT;
        if (a.decidedBy && a.decidedBy !== "agent") match.approvedByYou = true;
        continue;
      }
    }
    if (a.status === "superseded") continue;
    if (a.status === "pending") {
      push({ id: `act-${a.id}`, at: a.createdAt, kind: "agent_request", actor: ACTOR.AGENT, status: "pending", leadId: a.leadId, text: `Asks to ${(SALES_POLICY[a.action]?.label || a.action).toLowerCase()}: {lead}`, actionId: a.id });
      continue;
    }
    push({
      id: `act-${a.id}`,
      at,
      kind: kind || "agent",
      actor: ACTOR.AGENT,
      status: a.status,
      leadId: a.leadId,
      text: a.summary || SALES_POLICY[a.action]?.label || a.action,
      approvedByYou: Boolean(a.decidedBy && a.decidedBy !== "agent" && a.status !== "rejected"),
      rejectedByYou: a.status === "rejected",
    });
  }

  return events
    .map((e) => ({ ...e, at: new Date(e.at).toISOString(), text: e.text.replace("{lead}", e.leadName || "a lead") }))
    .sort((a, b) => time(b.at) - time(a.at))
    .slice(0, limit);
}

/** Count events per actor: how much of the work the agent did. */
export function activityTotals(events) {
  const t = { you: 0, agent: 0, lead: 0, pending: 0 };
  for (const e of events) {
    if (e.status === "pending") t.pending++;
    else t[e.actor] = (t[e.actor] || 0) + 1;
  }
  return t;
}

export async function loadCampaignActivity(campaignId, { database = db, limit = 200 } = {}) {
  const [leadRows, messageRows, thread, meetingRows, actions] = await Promise.all([
    database.select({
      id: leads.id, name: leads.name, company: leads.company, source: leads.source, sourceData: leads.sourceData,
      addedAt: leads.addedAt, createdAt: leads.createdAt, inviteSentAt: leads.inviteSentAt, inviteAcceptedAt: leads.inviteAcceptedAt,
    }).from(leads).where(eq(leads.campaignId, campaignId)),
    database.select({ id: messages.id, leadId: messages.leadId, channel: messages.channel, status: messages.status, createdAt: messages.createdAt, approvedAt: messages.approvedAt, sentAt: messages.sentAt })
      .from(messages).where(eq(messages.campaignId, campaignId)),
    database.select({
      id: conversationMessages.id, leadId: conversationMessages.leadId, direction: conversationMessages.direction, kind: conversationMessages.kind,
      status: conversationMessages.status, intent: conversationMessages.intent, sentAt: conversationMessages.sentAt, receivedAt: conversationMessages.receivedAt, createdAt: conversationMessages.createdAt,
    }).from(conversationMessages).where(eq(conversationMessages.campaignId, campaignId)),
    database.select({ id: meetings.id, leadId: meetings.leadId, status: meetings.status, bookedBy: meetings.bookedBy, createdAt: meetings.createdAt, updatedAt: meetings.updatedAt, startAt: meetings.startAt })
      .from(meetings).where(eq(meetings.campaignId, campaignId)),
    database.select({
      id: agentActions.id, leadId: agentActions.leadId, action: agentActions.action, status: agentActions.status, summary: agentActions.summary,
      decidedBy: agentActions.decidedBy, createdAt: agentActions.createdAt, executedAt: agentActions.executedAt,
    }).from(agentActions).where(eq(agentActions.campaignId, campaignId)).orderBy(desc(agentActions.createdAt)).limit(1000),
  ]);
  return buildCampaignActivity({ leads: leadRows, messages: messageRows, thread, meetings: meetingRows, actions, limit });
}
