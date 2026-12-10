// One campaign at a glance: the funnel in the workspace header, the "next step" line and the tab badges.
// Pure (no database, also used in the browser), so every rule is unit-tested. Relative imports only.
import { PLATFORM_KIND } from "./stages";
import { OUTREACH_STATUS, outreachStatus } from "./outreach-status";
import { CONVERSATION_STATUS } from "./conversation/status";
import { CONTACT_ROUTE, contactRoute } from "./contact-route";

const REPLIED = [
  CONVERSATION_STATUS.REPLIED,
  CONVERSATION_STATUS.IN_CONVERSATION,
  CONVERSATION_STATUS.MEETING_PROPOSED,
  CONVERSATION_STATUS.MEETING_BOOKED,
  CONVERSATION_STATUS.NOT_INTERESTED,
  CONVERSATION_STATUS.UNSUBSCRIBED,
];
const BOOKED = ["confirmed", "completed"];
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Has this lead been researched? Companies: the research is stored; people: the profile was read. */
export function isResearched(lead) {
  return PLATFORM_KIND[lead.source || "linkedin"] === "company" ? Boolean(lead.sourceData?.research) : lead.status === "completed";
}

/**
 * Counts for one campaign.
 * @param leads    [{ id, source, status, sourceData, messageSent, messageError, conversationStatus }]
 * @param messages [{ leadId, content, status, channel, recipient, createdAt }] (any order; the newest per lead counts)
 * @param meetings [{ leadId, status, startAt, endAt }]
 */
export function campaignFunnel({ leads = [], messages = [], meetings = [], now = new Date() }) {
  const latest = new Map();
  for (const m of messages) {
    const prev = latest.get(m.leadId);
    if (!prev || new Date(m.createdAt || 0) > new Date(prev.createdAt || 0)) latest.set(m.leadId, m);
  }

  const c = { leads: leads.length, researched: 0, written: 0, toApprove: 0, needsAddress: 0, ready: 0, contacted: 0, replied: 0, needsYou: 0, meetings: 0, upcoming: 0, unresearched: 0, unwritten: 0, noContact: 0 };
  for (const lead of leads) {
    const message = latest.get(lead.id);
    const researched = isResearched(lead);
    if (researched) c.researched++;
    else if (!lead.messageSent) c.unresearched++;
    if (message?.content || lead.messageSent) c.written++;
    // A company research found no email or LinkedIn contact for gets no message until someone adds one
    else if (researched && PLATFORM_KIND[lead.source || "linkedin"] === "company" && contactRoute(lead, message) === CONTACT_ROUTE.NO_CONTACT) c.noContact++;
    else if (researched) c.unwritten++;
    if (lead.messageSent) c.contacted++;
    if (REPLIED.includes(lead.conversationStatus)) c.replied++;
    if (lead.conversationStatus === CONVERSATION_STATUS.REPLIED) c.needsYou++;

    switch (outreachStatus({ lead, message })) {
      case OUTREACH_STATUS.NOT_APPROVED: c.toApprove++; break;
      case OUTREACH_STATUS.NEEDS_ADDRESS: c.needsAddress++; break;
      case OUTREACH_STATUS.READY: c.ready++; break;
      default: break;
    }
  }

  const booked = new Set();
  for (const m of meetings) {
    if (!BOOKED.includes(m.status) || booked.has(m.leadId)) continue;
    booked.add(m.leadId);
    c.meetings++;
    if (m.status === "confirmed" && m.endAt && new Date(m.endAt) >= now) c.upcoming++;
  }
  return c;
}

/** The funnel as the header draws it: each stage links to the tab where that work happens. */
export function funnelStages(c) {
  return [
    { key: "leads", label: "Leads", tab: "find", count: c.leads },
    { key: "researched", label: "Researched", tab: "research", count: c.researched },
    { key: "written", label: "Messages written", tab: "messages", count: c.written },
    { key: "contacted", label: "Contacted", tab: "outreach", count: c.contacted },
    { key: "replied", label: "Replied", tab: "conversations", count: c.replied },
    { key: "meetings", label: "Meetings", tab: "meetings", count: c.meetings },
  ];
}

/**
 * The one thing to do next in this campaign, whoever does the work.
 * @param c     campaignFunnel() counts
 * @param agent { status, mode } of the campaign's active run, or null
 * @param pendingApprovals the agent's requests waiting for the user
 * @returns {{ tab, title, detail, tone: "action"|"waiting"|"done" }}
 */
/**
 * The agent has leads but none it may write to: every one scored below the minimum fit, has no
 * contact, or is blocked, and none was contacted. It waits until new leads come in, so the person
 * must be told plainly (the card, the "Next" line and one notification). Null when not stuck.
 * `results` is agent_runs.results (counts by lead stage).
 */
export function agentStuck(results, minFit = 50) {
  const c = results?.counts || {};
  const total = Object.values(c).reduce((n, v) => n + (Number(v) || 0), 0);
  const skipped = c.skipped || 0;
  const needsContact = c.needs_contact || 0;
  const blocked = c.blocked || 0;
  if (!total || c.done || results?.pendingApprovals || results?.conversations?.open) return null;
  if (skipped + needsContact + blocked < total) return null;
  return { total, skipped, needsContact, blocked, minFit };
}

/** The reason in one sentence, e.g. "1 lead scored below your minimum fit of 50". */
export function stuckReason(s) {
  if (!s) return "";
  return [
    s.skipped ? `${plural(s.skipped, "lead", "leads")} scored below your minimum fit of ${s.minFit}` : null,
    s.needsContact ? `${plural(s.needsContact, "company has", "companies have")} no contact` : null,
    s.blocked ? `${s.blocked} blocked` : null,
  ].filter(Boolean).join(", ");
}

export function campaignNextStep(c, { agent = null, pendingApprovals = 0, lastStop = null } = {}) {
  const working = agent && agent.status !== "paused";
  if (pendingApprovals > 0) {
    return { tab: "overview", tone: "action", title: `Review ${plural(pendingApprovals, "request", "requests")} from the agent`, detail: "The agent is waiting for your approval before it sends anything." };
  }
  if (c.needsYou > 0) {
    return { tab: "conversations", tone: "action", title: `${plural(c.needsYou, "reply needs", "replies need")} an answer`, detail: working ? "The agent drafts answers from your knowledge base; open the conversation to check." : "Open the conversation and answer it." };
  }
  // The agent stopped itself because no lead fitted (sales-agent.js): say so until it is started again
  if (lastStop === "nothing_to_send" && c.leads > 0) {
    return c.unresearched > 0
      ? { tab: "overview", tone: "alert", title: "The agent stopped: new leads added, start it again", detail: "It stopped because no lead fitted the campaign. Start it again to research the new leads." }
      : { tab: "find", tone: "alert", title: "The agent stopped: no lead fits this campaign", detail: "Every lead scored below the minimum fit, so nothing was sent. Add leads that fit, then start the agent again." };
  }
  if (c.leads === 0) {
    return { tab: "find", tone: "action", title: "Add the first leads", detail: working ? "The agent is searching for leads." : "Import LinkedIn profiles or find companies that are hiring." };
  }
  if (agent?.status === "paused") {
    return { tab: "overview", tone: "action", title: "The agent is paused", detail: "Nothing is sent or answered until you resume it." };
  }
  if (working && agent.stuck) {
    return { tab: "find", tone: "alert", title: "The agent has nothing to send: add leads that fit", detail: `${stuckReason(agent.stuck)}. It continues by itself when new leads come in.` };
  }
  if (working) {
    return { tab: "activity", tone: "waiting", title: "The agent is working on this campaign", detail: `${agent.mode === "autopilot" ? "Auto" : "Semi-auto"} mode. Everything it does is in the Activity tab and on each step.` };
  }
  if (c.unresearched > 0) {
    return { tab: "research", tone: "action", title: `Research ${plural(c.unresearched, "lead", "leads")}`, detail: "Learn who they are before writing to them." };
  }
  if (c.unwritten > 0) {
    return { tab: "messages", tone: "action", title: `Write messages for ${plural(c.unwritten, "lead", "leads")}`, detail: "The AI drafts one personal message per lead." };
  }
  if (c.toApprove + c.needsAddress > 0) {
    return { tab: "messages", tone: "action", title: `Approve ${plural(c.toApprove + c.needsAddress, "message", "messages")}`, detail: c.needsAddress ? `${plural(c.needsAddress, "email needs", "emails need")} an address first.` : "Check each message, edit it if you like, then approve it." };
  }
  if (c.ready > 0) {
    return { tab: "outreach", tone: "action", title: `Send ${plural(c.ready, "approved message", "approved messages")}`, detail: "They are approved and ready to go." };
  }
  if (c.upcoming > 0) {
    return { tab: "meetings", tone: "waiting", title: `${plural(c.upcoming, "meeting", "meetings")} coming up`, detail: "Add notes after each call." };
  }
  if (c.noContact > 0) {
    return { tab: "messages", tone: "action", title: `Find a contact for ${plural(c.noContact, "company", "companies")}`, detail: "Research found no email or LinkedIn profile. Add one under No contact in Messages, or leave them out." };
  }
  if (c.contacted > 0) {
    return { tab: "conversations", tone: "waiting", title: "Waiting for replies", detail: "Replies arrive in Conversations; follow-ups go out if leads stay quiet." };
  }
  return { tab: "results", tone: "done", title: "Nothing to do right now", detail: "Every lead has been handled." };
}

/** Small counters next to the tab names: work waiting in that tab. */
export function tabBadges(c, { pendingApprovals = 0 } = {}) {
  return {
    overview: pendingApprovals || 0,
    messages: c.toApprove + c.needsAddress,
    outreach: c.ready,
    conversations: c.needsYou,
    meetings: c.upcoming,
  };
}
