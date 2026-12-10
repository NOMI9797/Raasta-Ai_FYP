// Campaign workspace: each campaign is one page holding all its steps, its agent and its timeline.
// Checks the funnel, the "next step" line, the tab badges, the links into the workspace, the
// timeline that merges your work, the agent's work and the leads' replies, and (database) the
// header and timeline read for a real campaign. Expected values are worked out by hand from the inputs.
// Run: npm run test:sales:workspace   (or: npx tsx --test tests/sales/campaign-workspace.test.js)
import "../../libs/load-env"; // first: the database client reads DATABASE_URL when it loads
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { agentStuck, campaignFunnel, campaignNextStep, funnelStages, stuckReason, tabBadges } from "../../libs/sales/campaign-summary";
import { campaignStatus, isLeadFinished } from "../../libs/sales/campaign-status";
import { activityTotals, buildCampaignActivity } from "../../libs/sales/campaign-activity";
import { CAMPAIGN_STEPS, CAMPAIGN_TABS, campaignHref, stageHref } from "../../libs/sales/stages";
import { INTENT_LABELS } from "../../libs/sales/conversation/status";

const NOW = new Date("2026-12-05T12:00:00Z");
const FUTURE = "2026-12-09T10:30:00Z";
const ZERO = { leads: 0, researched: 0, written: 0, toApprove: 0, needsAddress: 0, ready: 0, contacted: 0, replied: 0, needsYou: 0, meetings: 0, upcoming: 0, unresearched: 0, unwritten: 0, noContact: 0 };

// ─── Funnel and badges ───
describe("Campaign funnel", () => {
  // a: contacted and replied · b: approved email, ready · c: email with no address · d: researched, an address
  // found, nothing written yet · e: company not researched · f: LinkedIn person read, message not approved
  // g: LinkedIn person not read · h: researched, but no email and nobody on LinkedIn (no contact)
  const research = { research: { website: "https://x.test" } };
  const leads = [
    { id: "a", source: "indeed", sourceData: research, messageSent: true, conversationStatus: "replied" },
    { id: "b", source: "indeed", sourceData: research },
    { id: "c", source: "rozee", sourceData: research },
    { id: "d", source: "indeed", sourceData: { research: { website: "https://d.test", emails: ["hr@d.test"] } } },
    { id: "e", source: "indeed", sourceData: {} },
    { id: "f", source: "linkedin", status: "completed" },
    { id: "g", source: "linkedin", status: "pending" },
    { id: "h", source: "rozee", sourceData: research },
  ];
  const messages = [
    { leadId: "a", content: "Hi A", status: "sent", channel: "email", recipient: "hr@a.test", createdAt: "2026-12-01T09:00:00Z" },
    { leadId: "b", content: "Old draft", status: "draft", channel: "email", recipient: "hr@b.test", createdAt: "2026-12-01T09:00:00Z" },
    { leadId: "b", content: "Hi B", status: "approved", channel: "email", recipient: "hr@b.test", createdAt: "2026-12-02T09:00:00Z" },
    { leadId: "c", content: "Hi C", status: "draft", channel: "email", recipient: "", createdAt: "2026-12-02T09:00:00Z" },
    { leadId: "f", content: "Hi F", status: "draft", channel: "linkedin", createdAt: "2026-12-02T09:00:00Z" },
  ];
  const meetings = [
    { leadId: "a", status: "confirmed", endAt: FUTURE },
    { leadId: "a", status: "completed", endAt: "2026-12-01T10:00:00Z" }, // same lead: one meeting
    { leadId: "b", status: "proposed" },                                  // only offered: not a meeting
  ];

  test("counts every stage of the campaign, whichever platform the lead came from", () => {
    const c = campaignFunnel({ leads, messages, meetings, now: NOW });
    assert.deepEqual(c, {
      leads: 8,
      researched: 6,   // a b c d h (company research stored) + f (profile read)
      written: 4,      // a b c f
      toApprove: 1,    // f: LinkedIn draft
      needsAddress: 1, // c: email without an address
      ready: 1,        // b: the newest message is approved
      contacted: 1,    // a
      replied: 1,      // a
      needsYou: 1,     // a replied and nobody answered yet
      meetings: 1,     // a, counted once
      upcoming: 1,     // a's confirmed meeting is still ahead
      unresearched: 2, // e g
      unwritten: 1,    // d: has an address, so a message can be written
      noContact: 1,    // h: nothing to write until someone adds a contact (not "to write")
    });
  });

  test("the funnel stages link to the tab where that work happens", () => {
    const stages = funnelStages(campaignFunnel({ leads, messages, meetings, now: NOW }));
    assert.deepEqual(stages.map((s) => [s.key, s.tab, s.count]), [
      ["leads", "find", 8], ["researched", "research", 6], ["written", "messages", 4],
      ["contacted", "outreach", 1], ["replied", "conversations", 1], ["meetings", "meetings", 1],
    ]);
  });

  test("tab badges count the work waiting in each tab", () => {
    const c = campaignFunnel({ leads, messages, meetings, now: NOW });
    assert.deepEqual(tabBadges(c, { pendingApprovals: 3 }), { overview: 3, messages: 2, outreach: 1, conversations: 1, meetings: 1 });
  });

  test("a meeting that is over is no longer upcoming", () => {
    const c = campaignFunnel({ leads: [{ id: "a", source: "indeed" }], meetings: [{ leadId: "a", status: "confirmed", endAt: "2026-12-01T10:00:00Z" }], now: NOW });
    assert.deepEqual([c.meetings, c.upcoming], [1, 0]);
  });
});

// ─── Next step ───
describe("Next step", () => {
  const next = (changes, opts) => campaignNextStep({ ...ZERO, ...changes }, opts);

  test("the agent's requests come first, then replies that need an answer", () => {
    assert.equal(next({ leads: 5, needsYou: 2 }, { pendingApprovals: 1 }).title, "Review 1 request from the agent");
    assert.equal(next({ leads: 5, needsYou: 2 }, { pendingApprovals: 1 }).tab, "overview");
    const reply = next({ leads: 5, needsYou: 2 });
    assert.deepEqual([reply.tab, reply.title], ["conversations", "2 replies need an answer"]);
  });

  test("an agent with leads but nothing it may send says so, and points to Find leads", () => {
    // The campaign from the end-to-end test: one lead, fit 20, minimum 50
    const stuck = agentStuck({ counts: { skipped: 1 } }, 50);
    assert.deepEqual(stuck, { total: 1, skipped: 1, needsContact: 0, blocked: 0, minFit: 50 });
    assert.equal(stuckReason(stuck), "1 lead scored below your minimum fit of 50");
    const n = next({ leads: 1 }, { agent: { status: "waiting", mode: "semi", stuck } });
    assert.deepEqual([n.tab, n.tone, n.title], ["find", "alert", "The agent has nothing to send: add leads that fit"]);
    assert.equal(n.detail, "1 lead scored below your minimum fit of 50. It continues by itself when new leads come in.");
    assert.equal(stuckReason(agentStuck({ counts: { skipped: 2, needs_contact: 1 } }, 60)), "2 leads scored below your minimum fit of 60, 1 company has no contact");
  });

  test("after the agent stopped itself (no lead fits), the Next line says so until it is started again", () => {
    const stopped = next({ leads: 1 }, { lastStop: "nothing_to_send" });
    assert.deepEqual([stopped.tab, stopped.tone, stopped.title], ["find", "alert", "The agent stopped: no lead fits this campaign"]);
    const added = next({ leads: 3, unresearched: 2 }, { lastStop: "nothing_to_send" });
    assert.deepEqual([added.tab, added.title], ["overview", "The agent stopped: new leads added, start it again"]);
    // Approvals and replies still come first; another stop reason changes nothing
    assert.equal(next({ leads: 1, needsYou: 1 }, { lastStop: "nothing_to_send" }).tab, "conversations");
    assert.notEqual(next({ leads: 1 }, { lastStop: null }).tone, "alert");
  });

  test("not stuck: no leads, someone contacted, a lead still being prepared, or a request waiting", () => {
    assert.equal(agentStuck({ counts: {} }), null);
    assert.equal(agentStuck({ counts: { skipped: 1, done: 1 } }), null);
    assert.equal(agentStuck({ counts: { skipped: 1, score: 1 } }), null);
    assert.equal(agentStuck({ counts: { skipped: 1 }, pendingApprovals: 1 }), null);
    assert.equal(agentStuck({ counts: { skipped: 1 }, conversations: { open: 1 } }), null);
    assert.equal(agentStuck(null), null);
  });

  test("with no leads, the next step is finding them", () => {
    assert.deepEqual([next({}).tab, next({}).title], ["find", "Add the first leads"]);
  });

  test("a paused agent is pointed out; a working agent sends you to the timeline", () => {
    assert.deepEqual([next({ leads: 3, unresearched: 3 }, { agent: { status: "paused", mode: "assisted" } }).tab, next({ leads: 3 }, { agent: { status: "paused" } }).title], ["overview", "The agent is paused"]);
    const working = next({ leads: 3, unresearched: 3 }, { agent: { status: "waiting", mode: "autopilot" } });
    assert.deepEqual([working.tab, working.tone], ["activity", "waiting"]);
    assert.match(working.detail, /^Auto mode/);
  });

  test("by hand, the steps follow the pipeline order: research, write, approve, send", () => {
    assert.deepEqual([next({ leads: 4, unresearched: 1, unwritten: 2 }).tab, next({ leads: 4, unresearched: 1 }).title], ["research", "Research 1 lead"]);
    assert.deepEqual([next({ leads: 4, unwritten: 2, toApprove: 1 }).tab, next({ leads: 4, unwritten: 2 }).title], ["messages", "Write messages for 2 leads"]);
    const approve = next({ leads: 4, toApprove: 1, needsAddress: 2, ready: 3 });
    assert.deepEqual([approve.tab, approve.title], ["messages", "Approve 3 messages"]);
    assert.match(approve.detail, /2 emails need an address/);
    assert.deepEqual([next({ leads: 4, ready: 1 }).tab, next({ leads: 4, ready: 1 }).title], ["outreach", "Send 1 approved message"]);
  });

  test("companies with no contact are not \"to write\": they come after sending, before waiting", () => {
    // found in the end-to-end run: 3 no-contact companies made the line say "Write messages for 3 leads"
    const c = campaignFunnel({ leads: [{ id: "x", source: "indeed", sourceData: { research: { website: "https://x.test" } } }] });
    assert.deepEqual([c.unwritten, c.noContact], [0, 1]);
    assert.equal(next({ leads: 2, noContact: 1, ready: 1 }).tab, "outreach");
    const find = next({ leads: 4, contacted: 3, noContact: 1 });
    assert.deepEqual([find.tab, find.title], ["messages", "Find a contact for 1 company"]);
  });

  test("after sending: upcoming meetings, then waiting for replies, then nothing to do", () => {
    assert.equal(next({ leads: 4, contacted: 4, upcoming: 2 }).tab, "meetings");
    assert.deepEqual([next({ leads: 4, contacted: 4 }).tab, next({ leads: 4, contacted: 4 }).title], ["conversations", "Waiting for replies"]);
    assert.deepEqual([next({ leads: 4 }).tab, next({ leads: 4 }).tone], ["results", "done"]);
  });
});

// ─── Campaign status ───
describe("Campaign status", () => {
  const status = (leads, current = "active") => campaignStatus({ current, leadCount: leads.length, finishedCount: leads.filter(isLeadFinished).length });

  test("researched leads don't make a campaign Completed; ended conversations do", () => {
    // found in the end-to-end run: the campaign showed Completed right after research, before any email
    const researched = [{ status: "completed" }, { status: "completed", conversationStatus: null }];
    assert.equal(status(researched), "active");
    assert.equal(status([{ conversationStatus: "meeting_booked" }, { conversationStatus: "awaiting_reply" }]), "active");
    assert.equal(status([{ conversationStatus: "meeting_booked" }, { conversationStatus: "not_interested" }, { conversationStatus: "no_response" }, { conversationStatus: "unsubscribed" }]), "completed");
  });

  test("no leads is a draft; a paused campaign stays paused; a wrongly completed one goes back to active", () => {
    assert.equal(status([]), "draft");
    assert.equal(status([{ conversationStatus: "meeting_booked" }], "paused"), "paused");
    assert.equal(status([{ conversationStatus: "replied" }], "completed"), "active");
  });
});

// ─── Links into the workspace ───
describe("Workspace links", () => {
  test("the workspace has an overview, the seven steps numbered 1-7, then the activity timeline", () => {
    assert.deepEqual(CAMPAIGN_TABS.map((t) => t.key), ["overview", "find", "research", "messages", "outreach", "conversations", "meetings", "results", "activity"]);
    assert.deepEqual(CAMPAIGN_STEPS.map((s) => s.step), [1, 2, 3, 4, 5, 6, 7]);
  });

  test("campaignHref builds the address of a tab, with the platform and extra values", () => {
    assert.equal(campaignHref("c1"), "/dashboard/sales/campaigns/c1");
    assert.equal(campaignHref("c1", "overview"), "/dashboard/sales/campaigns/c1");
    assert.equal(campaignHref("c1", "find", { platform: "indeed" }), "/dashboard/sales/campaigns/c1?tab=find&platform=indeed");
    assert.equal(campaignHref("c1", "conversations", { lead: "l1", empty: "" }), "/dashboard/sales/campaigns/c1?tab=conversations&lead=l1");
    assert.equal(campaignHref(null, "find"), "/dashboard/sales/campaigns", "no campaign: the campaigns list");
  });

  test("stageHref opens the campaign's tab; without a campaign, the step's old address (which redirects)", () => {
    assert.equal(stageHref("research", { campaignId: "c1", platform: "linkedin" }), "/dashboard/sales/campaigns/c1?tab=research&platform=linkedin");
    assert.equal(stageHref("research"), "/dashboard/sales/research");
    assert.equal(stageHref("campaigns", { campaignId: "c1" }), "/dashboard/sales/campaigns");
    assert.equal(stageHref("unknown"), "/dashboard/sales/campaigns");
  });
});

// ─── Activity timeline ───
describe("Activity timeline", () => {
  const leads = [
    { id: "l1", company: "Acme", source: "indeed", addedAt: "2026-12-01T09:00:00Z" },
    { id: "l2", company: "Beta", source: "indeed", addedAt: "2026-12-01T09:02:00Z" },
    { id: "l3", name: "Sara", source: "linkedin", addedAt: "2026-12-01T10:00:00Z", inviteSentAt: "2026-12-01T11:00:00Z", inviteAcceptedAt: "2026-12-01T14:00:00Z" },
  ];
  const messages = [{ id: "m1", leadId: "l1", channel: "email", createdAt: "2026-12-02T09:00:00Z", approvedAt: "2026-12-02T09:30:00Z", sentAt: "2026-12-02T10:00:00Z" }];
  const thread = [
    { id: "t1", leadId: "l1", direction: "in", intent: "question", receivedAt: "2026-12-03T09:00:00Z" },
    { id: "t2", leadId: "l1", direction: "out", kind: "reply", status: "sent", sentAt: "2026-12-03T10:00:00Z" },
    { id: "t3", leadId: "l1", direction: "out", kind: "reply", status: "draft", createdAt: "2026-12-03T11:00:00Z" }, // a draft is not an event
  ];
  const meetings = [{ id: "mt1", leadId: "l1", status: "confirmed", bookedBy: "agent", createdAt: "2026-12-03T11:30:00Z", updatedAt: "2026-12-03T12:00:00Z" }];
  const actions = [
    { id: "a1", leadId: "l1", action: "send_email", status: "executed", decidedBy: "user-1", createdAt: "2026-12-02T09:40:00Z", executedAt: "2026-12-02T10:01:00Z" },
    { id: "a2", leadId: "l1", action: "write_message", status: "executed", decidedBy: "agent", createdAt: "2026-12-02T09:00:00Z", executedAt: "2026-12-02T09:00:00Z" },
    { id: "a3", leadId: "l2", action: "send_email", status: "pending", createdAt: "2026-12-02T11:00:00Z" },
    { id: "a4", leadId: "l2", action: "score", status: "executed", decidedBy: "agent", summary: "Scored Beta: 82", createdAt: "2026-12-02T08:00:00Z", executedAt: "2026-12-02T08:00:00Z" },
    { id: "a5", leadId: "l2", action: "research", status: "superseded", createdAt: "2026-12-02T07:00:00Z" },
  ];
  const events = buildCampaignActivity({ leads, messages, thread, meetings, actions });

  test("merges your work, the agent's work and the leads' answers, newest first", () => {
    assert.deepEqual(events.map((e) => [e.kind, e.actor, e.text]), [
      ["meeting_booked", "agent", "Meeting booked with Acme"],
      ["reply_sent", "you", "Answer sent to Acme"],
      ["reply_received", "lead", `Acme replied: ${INTENT_LABELS.question}`],
      ["agent_request", "agent", "Asks to send email: Beta"],
      ["email_sent", "agent", "Email sent to Acme"],
      ["message_approved", "you", "Email to Acme approved"],
      ["message_written", "agent", "Email written for Acme"],
      ["scored", "agent", "Scored Beta: 82"],
      ["invite_accepted", "lead", "Sara accepted the LinkedIn invite"],
      ["invite_sent", "you", "LinkedIn invite sent to Sara"],
      ["lead_added", "you", "Sara added from LinkedIn"],
      ["lead_added", "you", "2 leads added from Indeed"],
    ]);
  });

  test("an agent action that left a record marks that record as the agent's, instead of a second line", () => {
    const sent = events.find((e) => e.kind === "email_sent");
    assert.equal(sent.approvedByYou, true, "you approved the agent's email (Semi-auto)");
    assert.equal(events.find((e) => e.kind === "message_written").approvedByYou, undefined, "written on its own");
    assert.equal(events.filter((e) => e.leadId === "l1" && e.kind === "email_sent").length, 1);
  });

  test("requests waiting for you are marked pending; withdrawn ones are left out", () => {
    const request = events.find((e) => e.kind === "agent_request");
    assert.deepEqual([request.status, request.tab, request.actionId], ["pending", "overview", "a3"]);
    assert.equal(events.some((e) => e.id === "act-a5"), false);
  });

  test("every event links to the tab where it happened", () => {
    const tabs = Object.fromEntries(events.map((e) => [e.kind, e.tab]));
    assert.deepEqual(tabs, {
      meeting_booked: "meetings", reply_sent: "conversations", reply_received: "conversations", agent_request: "overview",
      email_sent: "outreach", message_approved: "messages", message_written: "messages", scored: "research",
      invite_accepted: "outreach", invite_sent: "outreach", lead_added: "find",
    });
  });

  test("totals per actor show how much the agent did", () => {
    assert.deepEqual(activityTotals(events), { you: 5, agent: 4, lead: 2, pending: 1 });
  });

  test("leads added far apart are separate events; the limit keeps the newest", () => {
    const apart = buildCampaignActivity({
      leads: [
        { id: "x", company: "X", source: "indeed", addedAt: "2026-12-01T09:00:00Z" },
        { id: "y", company: "Y", source: "indeed", addedAt: "2026-12-01T12:00:00Z" },
      ],
    });
    assert.deepEqual(apart.map((e) => e.text), ["Y added from Indeed", "X added from Indeed"]);
    assert.deepEqual(buildCampaignActivity({ leads, messages, thread, meetings, actions, limit: 2 }).map((e) => e.kind), ["meeting_booked", "reply_sent"]);
  });
});

// ─── Workspace header and timeline (database) ───
describe("Workspace header and timeline (database)", () => {
  let fx;
  let ws;
  let activity;
  let schema;
  let ready = false;
  let user;
  let other;
  let campaign;
  let run;
  let a;
  let b;

  before(async () => {
    fx = await import("./helpers/fixtures");
    ready = await fx.databaseReady();
    if (!ready) return;
    ws = await import("../../libs/sales/campaign-workspace");
    activity = await import("../../libs/sales/campaign-activity");
    schema = await import("../../libs/schema");
    const { db } = await import("../../libs/db");

    user = await fx.createUser({ name: "Workspace Seller" });
    other = await fx.createUser({ name: "Someone Else" });
    campaign = await fx.createCampaign(user.id, { name: "Workspace campaign", sources: ["indeed"] });
    a = await fx.createCompanyLead(user.id, campaign.id, { company: "Acme Ltd", sourceData: { research: { website: "https://acme.test" } }, messageSent: true, messageSentAt: new Date("2026-12-02T10:00:00Z"), conversationStatus: "replied" });
    b = await fx.createCompanyLead(user.id, campaign.id, { company: "Beta Ltd", sourceData: { research: { website: "https://beta.test" } } });
    await db.insert(schema.messages).values([
      { userId: user.id, leadId: a.id, campaignId: campaign.id, content: "Hello Acme", status: "sent", channel: "email", source: "indeed", recipient: "hr@acme.test", subject: "Hi", approvedAt: new Date("2026-12-02T09:30:00Z"), sentAt: new Date("2026-12-02T10:00:00Z"), createdAt: new Date("2026-12-02T09:00:00Z") },
      { userId: user.id, leadId: b.id, campaignId: campaign.id, content: "Hello Beta", status: "approved", channel: "email", source: "indeed", recipient: "hr@beta.test", subject: "Hi", approvedAt: new Date("2026-12-02T11:00:00Z"), createdAt: new Date("2026-12-02T10:30:00Z") },
    ]);
    run = await fx.createRun(user.id, campaign.id, { mode: "assisted" });
    await db.insert(schema.agentActions).values([
      { agentRunId: run.id, userId: user.id, campaignId: campaign.id, leadId: a.id, action: "send_email", route: "ask", status: "executed", summary: "Email Acme Ltd", decidedBy: user.id, executedAt: new Date("2026-12-02T10:00:30Z") },
      { agentRunId: run.id, userId: user.id, campaignId: campaign.id, leadId: b.id, action: "send_email", route: "ask", status: "pending", summary: "Email Beta Ltd" },
    ]);
  });

  after(async () => {
    if (!ready) return;
    await fx.removeUser(user.id);
    await fx.removeUser(other.id);
    await fx.closeDatabase();
  });

  test("only the owner (or an admin) can open a campaign", async (t) => {
    if (!ready) return t.skip("database not reachable");
    assert.equal((await ws.findCampaignForUser(campaign.id, user))?.id, campaign.id);
    assert.equal(await ws.findCampaignForUser(campaign.id, other), null);
    assert.equal((await ws.findCampaignForUser(campaign.id, { id: other.id, role: "admin" }))?.id, campaign.id);
  });

  test("the header shows the funnel, the agent, what waits for you and the next step", async (t) => {
    if (!ready) return t.skip("database not reachable");
    const s = await ws.loadCampaignSummary(campaign, { now: NOW });
    assert.deepEqual([s.counts.leads, s.counts.researched, s.counts.written, s.counts.contacted, s.counts.ready, s.counts.needsYou], [2, 2, 2, 1, 1, 1]);
    assert.deepEqual(s.byPlatform, { indeed: 2 });
    assert.equal(s.agent.active.id, run.id);
    assert.equal(s.agent.active.campaignName, "Workspace campaign");
    assert.equal(s.agent.pendingApprovals, 1);
    assert.deepEqual([s.next.tab, s.next.title], ["overview", "Review 1 request from the agent"]);
    assert.deepEqual(s.badges, { overview: 1, messages: 0, outreach: 1, conversations: 1, meetings: 0 });
  });

  test("the timeline marks the email the agent sent (approved by you) and its waiting request", async (t) => {
    if (!ready) return t.skip("database not reachable");
    const events = await activity.loadCampaignActivity(campaign.id);
    const sent = events.find((e) => e.kind === "email_sent");
    assert.deepEqual([sent.actor, sent.approvedByYou, sent.leadName], ["agent", true, "Acme Ltd"]);
    const request = events.find((e) => e.kind === "agent_request");
    assert.deepEqual([request.status, request.leadName], ["pending", "Beta Ltd"]);
    assert.equal(events.filter((e) => e.kind === "lead_added").length, 1, "both leads were added together");
  });
});
