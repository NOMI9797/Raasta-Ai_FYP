// The sales agent: one tick of plan → act → observe for a campaign. Runs in the hiring worker
// (job "agent-advance"), woken by approvals, by its own follow-up ticks and by the periodic sweep.
// Nothing ever waits inside a tick: waiting for an approval or a LinkedIn acceptance is a run
// state, and a later tick picks up where this one stopped. Relative imports only.
import { and, desc, eq, gte, inArray, ne, sql } from "drizzle-orm";
import { db } from "../../db";
import { agentActions, agentRuns, agentSteps, campaigns, leads, messages, users } from "../../schema";
import { notify, NOTIFICATION_TYPES } from "../../notifications";
import { ACTION_STATUS, markExecuted, markFailed, proposeAction, supersedeActions } from "../../agent/actions";
import { FINISHED_RUN_STATUSES, RUN_STATUS } from "../../agent/runs";
import { requestAgentTick } from "../../agent/triggers";
import { getAdapter, PLATFORM_META } from "../../platforms";
import { PLATFORM_KIND, campaignHref } from "../stages";
import { companyNameOf, leadCompanyKey } from "../companies";
import { importLeadProfiles } from "../import-leads";
import { researchCompanyLead, topPosts, writeLeadMessage } from "../lead-actions";
import { PROFILE_READS_PER_DAY, readLinkedInProfiles } from "../linkedin-research";
import { syncLinkedInReplies } from "../linkedin-inbox";
import { sendSalesEmail, isEmailAddress } from "../send/email";
import { checkAcceptances, getLinkedInAccount, linkedInAllowance, sendInvites, sendLinkedInMessage } from "../send/linkedin";
import { agentStuck, stuckReason } from "../campaign-summary";
import { CONVERSATION_SENDS, DEFAULTS, ROUTE, SALES_ACTION, SALES_PIPELINE, normaliseMode } from "./policy";
import { LEAD_STAGE, acceptanceCheckDue, buildSalesPlan, isCampaignFinished, keyFor } from "./plan";
import { scoreLead } from "./scoring";
import { recordOutbound } from "../conversation/thread";
import { emailsSentToday } from "../outreach";
import { CLOSED_STATUSES, CONVERSATION_STATUS } from "../conversation/status";
import { getSalesSettings } from "../meetings/settings";
import { conversationDeps, executeConversationSend, handleConversations } from "./conversations";

// The agent works inside a campaign (its workspace); its requests from every campaign are in Approvals
export const SALES_AGENT_LINK = "/dashboard/sales/approvals";
export const SALES_APPROVALS_LINK = "/dashboard/sales/approvals";

// Work done per tick, so one tick stays well inside the worker's 5-minute limit.
// When more is left, the agent queues its next tick straight away.
const TICK_BUDGET = { research: 4, score: 8, write: 6, profiles: 3 };
const FIND_REPEAT_MS = 24 * 3600 * 1000;

export const SALES_STEPS = [
  { key: "find_leads", label: "Find leads" },
  { key: "research", label: "Research" },
  { key: "score", label: "Score fit" },
  { key: "write_messages", label: "Write messages" },
  { key: "approvals", label: "Your approvals" },
  { key: "outreach", label: "Outreach" },
  { key: "follow_up", label: "Replies & follow-ups" },
];

const STEP = { PENDING: "pending", RUNNING: "running", WAITING: "waiting", AWAITING_APPROVAL: "awaiting_approval", COMPLETED: "completed", SKIPPED: "skipped" };

function defaults(deps = {}) {
  return {
    database: deps.database || db,
    now: deps.now || (() => new Date()),
    notifyFn: deps.notifyFn || notify,
    tick: deps.tick || ((runId, opts) => requestAgentTick(runId, opts)),
    // Job boards that need no account for lead search: Indeed (JobSpy) and Rozee.pk (search engine)
    searchFn: deps.searchFn || ((filters) => getAdapter(filters.platform || "indeed").search(null, filters)),
    researchFn: deps.researchFn || researchCompanyLead,
    profileFn: deps.profileFn || readLinkedInProfiles,
    linkedinRepliesFn: deps.linkedinRepliesFn || syncLinkedInReplies,
    scoreFn: deps.scoreFn || scoreLead,
    writeFn: deps.writeFn || writeLeadMessage,
    emailFn: deps.emailFn || sendSalesEmail,
    linkedin: deps.linkedin || { getLinkedInAccount, linkedInAllowance, sendInvites, checkAcceptances, sendLinkedInMessage },
    settingsFn: deps.settingsFn || getSalesSettings,
    conversation: conversationDeps(deps.conversation),
  };
}

// Dedupe keys are per run: a send rejected in an earlier, stopped run must not block a new one
const runKey = (ctx, action, leadId) => `${ctx.run.id}:${keyFor(action, leadId)}`;

const startOfDay = (now) => new Date(now.getFullYear(), now.getMonth(), now.getDate());

/** Run config with defaults, as the planner and executors need it. */
export function salesConfig(run) {
  const c = run.config || {};
  return {
    ...DEFAULTS,
    ...Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined && v !== null && v !== "")),
  };
}

// ─── Entry point ───

export async function advanceSalesRun(runId, deps = {}) {
  const d = defaults(deps);
  const [run] = await d.database.select().from(agentRuns).where(eq(agentRuns.id, runId)).limit(1);
  if (!run) return { skipped: "run not found" };
  if (run.pipelineType !== SALES_PIPELINE) return { skipped: "not a sales run" };
  if (FINISHED_RUN_STATUSES.includes(run.status)) return { skipped: `run is ${run.status}` };
  if (run.status === RUN_STATUS.PAUSED) return { skipped: "paused" };

  const ctx = { d, run, mode: normaliseMode(run.mode), config: salesConfig(run), out: { newApprovals: 0, done: [], progress: 0 } };
  if (!run.campaignId) {
    // Started by the old in-request sales runner, which this agent replaced
    return finishRun(ctx, RUN_STATUS.CANCELLED, "This run was started by the previous sales agent. Start a new one.");
  }
  // Independent reads at once: the database is in the cloud, so each one waited for the last (docs/ai-hiring/21 §12)
  const [[campaign], [sender], settings] = await Promise.all([
    d.database.select().from(campaigns).where(eq(campaigns.id, run.campaignId)).limit(1),
    d.database.select({ name: users.name }).from(users).where(eq(users.id, run.userId)).limit(1),
    d.settingsFn(run.userId, { database: d.database }),
  ]);
  if (!campaign) return finishRun(ctx, RUN_STATUS.FAILED, "The campaign this agent works on no longer exists");
  ctx.campaign = campaign;
  ctx.senderName = sender?.name || null;
  ctx.settings = settings;
  ctx.c = d.conversation;
  ctx.emailAllowance = async () => (await allowance(ctx)).email;

  await ensureSteps(ctx);
  if (run.status === RUN_STATUS.QUEUED) {
    await d.database.update(agentRuns).set({ status: RUN_STATUS.RUNNING, startedAt: d.now() }).where(eq(agentRuns.id, run.id));
  }

  try {
    ctx.account = ctx.config.accountId ? await d.linkedin.getLinkedInAccount(ctx.config.accountId).catch(() => null) : null;
    await findLeads(ctx);
    await executeApproved(ctx);
    await maybeCheckAcceptance(ctx);
    await maybeCheckLinkedInReplies(ctx);
    // Replies first: a client waiting for an answer matters more than a new lead
    const conversationsLeft = await handleConversations(ctx);

    let state = await loadState(ctx);
    let plan = buildSalesPlan(state, { mode: ctx.mode, config: ctx.config });
    // Each phase reads everything again only when it had something to do: with the database in the
    // cloud a reload is a wait of about half a second, and a quiet check used to do three
    if (hasPrepareWork(plan)) {
      await prepare(ctx, plan);
      // Plan again on the updated leads, then propose (and in Auto, carry out) the sends
      state = await loadState(ctx);
      plan = buildSalesPlan(state, { mode: ctx.mode, config: ctx.config });
    }
    if (plan.sends.length) {
      await proposeSends(ctx, plan);
      state = await loadState(ctx);
      plan = buildSalesPlan(state, { mode: ctx.mode, config: ctx.config });
    }
    // Research leads to scoring, scoring to writing: keep going straight away while this tick got
    // something done. When nothing moved (an outage, say), the 15-minute sweep tries again.
    const moreToPrepare = plan.research.length + plan.score.length + plan.write.length > 0;
    const moreWork = moreToPrepare || conversationsLeft;
    [ctx.conversations, ctx.pendingApprovals] = await Promise.all([conversationCounts(ctx), pendingApprovalCount(ctx)]);
    await updateSteps(ctx, plan, moreToPrepare);

    // The AI's rate limit (Groq free tier) resets within a minute: come back then rather than at the sweep
    if (moreWork && ctx.out.rateLimited) await d.tick(run.id, { delayMs: 60 * 1000 });
    else if (moreWork && ctx.out.progress > 0) await d.tick(run.id, { delayMs: 1000 });
    // Every lead dealt with and nothing open. The agent still doesn't finish: it keeps answering new
    // replies and sending follow-ups until a person stops it (a run that finished on its own left a
    // later reply unanswered). The person is told once that the outreach part is done.
    const allDone = !moreWork && isCampaignFinished(plan) && ctx.conversations.open === 0 && !ctx.pendingApprovals;
    const firstTimeDone = allDone && !run.results?.allDoneAt;
    if (firstTimeDone) ctx.allDoneAt = d.now().toISOString();
    // Leads, but none it may write to (all below the minimum fit, say): tell the person once per
    // situation, not "every lead contacted". A new lead changes the key, so a new dead end is told again.
    const stuck = moreWork ? null : agentStuck({ counts: plan.counts, pendingApprovals: ctx.pendingApprovals, conversations: ctx.conversations }, ctx.config.minFitScore);
    ctx.stuckKey = stuck ? `${stuck.total}:${stuck.skipped}:${stuck.needsContact}:${stuck.blocked}` : null;
    const newlyStuck = stuck && run.results?.stuckKey !== ctx.stuckKey;
    // Nothing it may send and no search that brings new leads: it stops itself and says why, rather
    // than waiting forever (owner decision, 10 Dec 2026). A repeating search keeps it waiting instead.
    const searchesAgain = Boolean((ctx.config.search?.query || ctx.config.search?.location) && ctx.config.repeatSearch);
    // Blocked leads wait for the person (an account to choose, research to redo), so they keep it waiting
    if (stuck && !stuck.blocked && !searchesAgain) {
      ctx.stopReason = { code: "nothing_to_send", text: `Nothing to send: ${stuckReason(stuck)}, so no message was written.` };
      await saveRun(ctx, RUN_STATUS.WAITING, plan);
      return finishRun(ctx, RUN_STATUS.COMPLETED, ctx.stopReason.text, { stuck });
    }
    await saveRun(ctx, RUN_STATUS.WAITING, plan);
    await notifyApprovals(ctx);
    if (newlyStuck) await notifyStuck(ctx, stuck);
    else if (firstTimeDone && !stuck) await notifyFinished(ctx, plan);
    return { runId, counts: plan.counts, more: moreWork, ...ctx.out };
  } catch (error) {
    await finishRun(ctx, RUN_STATUS.FAILED, error.message);
    throw error;
  }
}

// ─── Observe ───

async function loadState(ctx) {
  const { d, run, campaign } = ctx;
  // All at once (one wait instead of four): leads, messages, actions, leads contacted elsewhere, today's allowance
  const [rows, msgs, acts, contacted, todayAllowance] = await Promise.all([
    d.database.select().from(leads).where(eq(leads.campaignId, campaign.id)).orderBy(leads.createdAt),
    d.database.select().from(messages).where(eq(messages.campaignId, campaign.id)).orderBy(desc(messages.updatedAt)),
    d.database.select().from(agentActions).where(and(eq(agentActions.agentRunId, run.id), ne(agentActions.status, ACTION_STATUS.SUPERSEDED))),
    d.database.select({ url: leads.url, name: leads.name, company: leads.company, sourceData: leads.sourceData }).from(leads)
      .where(and(eq(leads.userId, run.userId), ne(leads.campaignId, campaign.id), eq(leads.messageSent, true))),
    allowance(ctx),
  ]);
  const latest = new Map();
  for (const m of msgs) if (!latest.has(m.leadId)) latest.set(m.leadId, m);
  // The planner looks actions up by action and lead (keyFor); the newest one counts
  const actions = new Map();
  for (const a of [...acts].sort((x, y) => new Date(x.createdAt) - new Date(y.createdAt))) if (a.leadId) actions.set(keyFor(a.action, a.leadId), a);

  // The same company (or person) already contacted from another campaign of this user
  const keys = rows.map(leadCompanyKey).filter(Boolean);
  const urls = rows.map((l) => l.url);
  const contactedKeys = new Set(contacted.map(leadCompanyKey).filter((k) => keys.includes(k)));
  const contactedUrls = new Set(contacted.map((l) => l.url).filter((u) => urls.includes(u)));
  const contactedElsewhere = new Set(rows.filter((l) => contactedKeys.has(leadCompanyKey(l)) || contactedUrls.has(l.url)).map((l) => l.id));

  // Research this run tried and couldn't do: the lead waits for a person (or a search key)
  // A profile that couldn't be read only because no account could read it is tried again once there is one
  const retryWithAccount = (a) => ctx.account && /doesn't read profiles yet|choose a LinkedIn account/.test(a.summary || "");
  const researchBlocked = new Map(
    acts.filter((a) => a.action === SALES_ACTION.RESEARCH && a.status === ACTION_STATUS.FAILED && a.leadId && !retryWithAccount(a))
      .map((a) => [a.leadId, a.summary])
  );

  return { leads: rows, messages: latest, actions, contactedElsewhere, researchBlocked, allowance: todayAllowance, linkedinReady: Boolean(ctx.account) };
}

/** LinkedIn profiles this campaign's agent read today (the account's daily safety limit). */
async function profileReadsToday(ctx) {
  const [{ n }] = await ctx.d.database.select({ n: sql`count(*)::int` }).from(agentActions).where(and(
    eq(agentActions.campaignId, ctx.campaign.id),
    eq(agentActions.action, SALES_ACTION.RESEARCH),
    sql`${agentActions.result}->>'profile' = 'true'`,
    gte(agentActions.createdAt, startOfDay(ctx.d.now())),
  ));
  return n;
}

async function countExecutedToday(ctx, action) {
  const [{ n }] = await ctx.d.database.select({ n: sql`count(*)::int` }).from(agentActions).where(and(
    eq(agentActions.campaignId, ctx.campaign.id),
    eq(agentActions.action, action),
    eq(agentActions.status, ACTION_STATUS.EXECUTED),
    gte(agentActions.executedAt, startOfDay(ctx.d.now())),
  ));
  return n;
}

/** Sends left today: the run's caps minus what it already sent, and the LinkedIn account's own limits. */
async function allowance(ctx) {
  // First emails and follow-ups, sent by the agent or by hand on the Outreach step, share the
  // daily email limit (answers to replies don't count)
  const [emailsToday, account, invitesToday] = await Promise.all([
    emailsSentToday(ctx.campaign.id, { database: ctx.d.database, now: ctx.d.now() }),
    ctx.account ? ctx.d.linkedin.linkedInAllowance(ctx.account.id).catch(() => ({ invites: 0, messages: 0 })) : null,
    ctx.account ? countExecutedToday(ctx, SALES_ACTION.SEND_INVITE) : 0,
  ]);
  const out = { email: Math.max(0, ctx.config.dailyEmailCap - emailsToday), invite: 0, linkedinMessage: 0 };
  if (ctx.account) {
    out.invite = Math.min(account.invites, Math.max(0, ctx.config.dailyInviteCap - invitesToday));
    out.linkedinMessage = account.messages;
  }
  return out;
}

// ─── Act: find, prepare ───

/** Run the campaign's saved job-board search (Indeed or Rozee.pk) once, and daily with repeatSearch. */
async function findLeads(ctx) {
  const { d, run, config, campaign } = ctx;
  const search = config.search;
  if (!search?.query && !search?.location) return;
  const last = run.results?.lastFindAt ? new Date(run.results.lastFindAt) : null;
  if (last && (!config.repeatSearch || d.now() - last < FIND_REPEAT_MS)) return;

  ctx.findAt = d.now().toISOString();
  const result = await d.searchFn({ ...search, limit: search.limit || 25 });
  if (!result?.success) {
    ctx.out.done.push(`Lead search failed: ${result?.error || "unknown error"}`);
    return;
  }
  const imported = await importLeadProfiles({ userId: run.userId, campaign, profiles: result.results || [] }, { database: d.database });
  await proposeAction(run, {
    action: SALES_ACTION.FIND_LEADS,
    route: ROUTE.AUTO,
    status: ACTION_STATUS.EXECUTED,
    summary: `Searched ${PLATFORM_META[search.platform || "indeed"]?.label || "Indeed"} for "${[search.query, search.location].filter(Boolean).join(" in ")}": ${imported.message}`,
    result: { found: (result.results || []).length, companies: imported.companiesInserted, addedToExisting: imported.jobsAddedToExisting, skipped: imported.skipped.length },
    dedupeKey: `${SALES_ACTION.FIND_LEADS}:${run.id}:${ctx.findAt.slice(0, 10)}`,
  }, { database: d.database, now: d.now() });
  ctx.out.done.push(imported.message);
}

/** Research, score, skip and write, within this tick's budget. Returns true when work is left. */
async function prepare(ctx, plan) {
  const { d, run } = ctx;
  const byId = new Map((await d.database.select().from(leads).where(eq(leads.campaignId, ctx.campaign.id))).map((l) => [l.id, l]));
  const opts = { database: d.database, now: d.now() };
  const record = (action, lead, summary, result, failed) =>
    proposeAction(run, {
      action, route: ROUTE.AUTO, leadId: lead.id, summary, result,
      status: failed ? ACTION_STATUS.FAILED : ACTION_STATUS.EXECUTED,
      dedupeKey: runKey(ctx, action, lead.id),
    }, opts);

  for (const { leadId, reason } of plan.skip) {
    const lead = byId.get(leadId);
    await record(SALES_ACTION.SKIP_LEAD, lead, `Skipped ${labelOf(lead)}: ${reason}`, { reason });
    ctx.out.progress++;
  }

  // LinkedIn people: their profile and recent posts are read with the connected LinkedIn account,
  // a few per tick and a small number per day, in one browser session
  const people = plan.research.map((id) => byId.get(id)).filter((l) => l && PLATFORM_KIND[l.source] !== "company");
  if (people.length) {
    if (!ctx.account) {
      for (const lead of people.slice(0, TICK_BUDGET.research)) {
        await record(SALES_ACTION.RESEARCH, lead, `Can't read ${labelOf(lead)}'s profile: choose a LinkedIn account when you start the agent`, null, true);
      }
    } else {
      const readToday = await profileReadsToday(ctx);
      const batch = people.slice(0, Math.max(0, Math.min(TICK_BUDGET.profiles, PROFILE_READS_PER_DAY - readToday)));
      if (!batch.length) ctx.out.done.push(`Today's ${PROFILE_READS_PER_DAY} LinkedIn profile reads are used: the rest are read tomorrow`);
      try {
        // Old "couldn't read without an account" entries are withdrawn so the new result is logged
        if (batch.length) {
          const old = await d.database.select({ id: agentActions.id, summary: agentActions.summary }).from(agentActions)
            .where(and(eq(agentActions.agentRunId, run.id), eq(agentActions.action, SALES_ACTION.RESEARCH), eq(agentActions.status, ACTION_STATUS.FAILED),
              inArray(agentActions.leadId, batch.map((l) => l.id))));
          const retry = old.filter((a) => /doesn't read profiles yet|choose a LinkedIn account/.test(a.summary || "")).map((a) => a.id);
          // supersedeActions only withdraws open requests; these are failed entries, so mark them directly
          if (retry.length) {
            await d.database.update(agentActions).set({ status: ACTION_STATUS.SUPERSEDED, result: { reason: "retried with the LinkedIn account" }, updatedAt: d.now() })
              .where(inArray(agentActions.id, retry));
          }
        }
        const results = await d.profileFn(ctx.account, batch, { database: d.database });
        for (const r of results) {
          const lead = byId.get(r.leadId);
          if (r.ok) {
            await record(SALES_ACTION.RESEARCH, lead, `Read ${r.name || labelOf(lead)}'s LinkedIn profile${r.headline ? ` (${r.headline.slice(0, 60)})` : ""}: ${r.posts} recent post${r.posts === 1 ? "" : "s"}`, { profile: true, posts: r.posts });
            ctx.out.progress++;
          } else {
            await record(SALES_ACTION.RESEARCH, lead, `Couldn't read ${labelOf(lead)}'s LinkedIn profile: ${r.error}`, { profile: true, error: r.error }, true);
          }
        }
      } catch (error) {
        // The session itself failed (signed out, LinkedIn check): nothing is marked, the next tick tries again
        ctx.out.done.push(`LinkedIn profile reading failed: ${error.message}`);
      }
    }
  }

  for (const id of plan.research.filter((rid) => PLATFORM_KIND[byId.get(rid)?.source] === "company").slice(0, TICK_BUDGET.research)) {
    const lead = byId.get(id);
    try {
      const updated = await d.researchFn(lead, { database: d.database });
      const r = updated.sourceData.research;
      await record(SALES_ACTION.RESEARCH, lead, `Researched ${labelOf(lead)}: ${researchLine(r)}`, { status: r.status, website: r.website });
      ctx.out.progress++;
    } catch (error) {
      await record(SALES_ACTION.RESEARCH, lead, `Research failed for ${labelOf(lead)}: ${error.message}`, { error: error.message }, true);
    }
  }

  for (const id of plan.score.slice(0, TICK_BUDGET.score)) {
    const lead = byId.get(id);
    try {
      const posts = PLATFORM_KIND[lead.source] === "company" ? [] : await topPosts(lead.id, { database: d.database });
      const fit = await d.scoreFn({ lead, campaign: ctx.campaign, posts });
      await d.database.update(leads).set({ sourceData: { ...(lead.sourceData || {}), fit }, updatedAt: d.now() }).where(eq(leads.id, lead.id));
      await proposeAction(run, {
        action: SALES_ACTION.SCORE, route: ROUTE.AUTO, status: ACTION_STATUS.EXECUTED, leadId: lead.id,
        summary: `Scored ${labelOf(lead)} ${fit.score}/100: ${fit.reason || ""}`.trim(), result: fit,
        dedupeKey: `${runKey(ctx, SALES_ACTION.SCORE, lead.id)}:${fit.scoredAt}`,
      }, opts);
      ctx.out.progress++;
    } catch (error) {
      // Retried by a later tick, not straight away, so an AI outage isn't hammered
      if (error?.code === "rate_limit") ctx.out.rateLimited = true;
      ctx.out.done.push(`Scoring ${labelOf(lead)} failed: ${error.message}`);
    }
  }

  if (plan.staleActions?.length) await supersedeActions(plan.staleActions, "the message moved to the other channel", opts);

  // No email and no one on LinkedIn: an unaddressed draft from before is withdrawn, so the company
  // sits under "No contact" on the Messages step until a person adds a contact
  for (const id of plan.dropDrafts || []) {
    const lead = byId.get(id);
    if (!lead) continue;
    const stale = await d.database.select({ id: agentActions.id }).from(agentActions)
      .where(and(eq(agentActions.leadId, id), inArray(agentActions.action, [SALES_ACTION.SEND_EMAIL, SALES_ACTION.SEND_INVITE, SALES_ACTION.SEND_LINKEDIN_MESSAGE]),
        inArray(agentActions.status, [ACTION_STATUS.PENDING, ACTION_STATUS.APPROVED])));
    if (stale.length) await supersedeActions(stale.map((a) => a.id), "no contact found: moved to No contact", opts);
    await d.database.delete(messages).where(and(eq(messages.leadId, id), eq(messages.status, "draft")));
    await record(SALES_ACTION.WRITE_MESSAGE, lead, `No email or LinkedIn found for ${labelOf(lead)}: moved to No contact (nothing written)`, { noContact: true });
    ctx.out.progress++;
  }

  for (const id of plan.write.slice(0, TICK_BUDGET.write)) {
    const lead = byId.get(id);
    // Sorted by research: email when an address was found, otherwise a LinkedIn message to the
    // decision-maker (it waits for a LinkedIn account). Companies with neither aren't written to.
    // (Forcing email without an account left ~60% of companies with an email and no address.)
    try {
      if (plan.rewrite?.includes(id)) {
        // The old unaddressed email is replaced: withdraw its request from the approvals inbox
        const stale = await d.database.select({ id: agentActions.id }).from(agentActions)
          .where(and(eq(agentActions.agentRunId, run.id), eq(agentActions.leadId, id), eq(agentActions.action, SALES_ACTION.SEND_EMAIL),
            inArray(agentActions.status, [ACTION_STATUS.PENDING, ACTION_STATUS.APPROVED])));
        if (stale.length) await supersedeActions(stale.map((a) => a.id), "rewritten: research found a way to reach them", opts);
      }
      const { message } = await d.writeFn({ lead, userId: run.userId, database: d.database });
      await proposeAction(run, {
        action: SALES_ACTION.WRITE_MESSAGE, route: ROUTE.AUTO, status: ACTION_STATUS.EXECUTED, leadId: lead.id,
        summary: `Wrote ${message.channel === "email" ? "an email" : "a LinkedIn message"} for ${labelOf(lead)}`,
        result: { messageId: message.id, channel: message.channel },
        dedupeKey: `${runKey(ctx, SALES_ACTION.WRITE_MESSAGE, lead.id)}:${message.id}:${message.channel}:${message.recipient ? "addressed" : "unaddressed"}`,
      }, opts);
      ctx.out.progress++;
    } catch (error) {
      if (error?.code === "rate_limit") ctx.out.rateLimited = true;
      ctx.out.done.push(`Writing to ${labelOf(lead)} failed: ${error.message}`);
    }
  }
}

const labelOf = (lead) => (PLATFORM_KIND[lead?.source] === "company" ? companyNameOf(lead) : lead?.name) || "this lead";

function researchLine(r) {
  const found = [
    r.website && "website",
    r.emails?.length && `${r.emails.length} email${r.emails.length === 1 ? "" : "s"}`,
    r.phones?.length && "phone",
    r.decisionMakers?.length && `${r.decisionMakers.length} decision-maker${r.decisionMakers.length === 1 ? "" : "s"}`,
  ].filter(Boolean);
  return found.length ? `found ${found.join(", ")}` : "nothing found";
}

// ─── Act: outreach ───

/** Propose the planned sends; automatic ones are carried out right away. */
async function proposeSends(ctx, plan) {
  const { d, run } = ctx;
  const opts = { database: d.database, now: d.now() };
  const msgs = await d.database.select().from(messages).where(eq(messages.campaignId, ctx.campaign.id)).orderBy(desc(messages.updatedAt));
  const latest = new Map();
  for (const m of msgs) if (!latest.has(m.leadId)) latest.set(m.leadId, m);
  const byId = new Map((await d.database.select().from(leads).where(eq(leads.campaignId, ctx.campaign.id))).map((l) => [l.id, l]));

  for (const send of plan.sends) {
    const lead = byId.get(send.leadId);
    const message = latest.get(send.leadId);
    const { action: row, created } = await proposeAction(run, {
      action: send.action,
      route: send.route,
      leadId: lead.id,
      summary: sendSummary(send.action, lead, message),
      payload: { messageId: message?.id || null, channel: message?.channel, recipient: message?.recipient || null },
      evidence: { fit: send.fit, approvedOnMessagesStep: send.approvedByMessage, subject: message?.subject || null },
      escalations: send.escalations,
      dedupeKey: runKey(ctx, send.action, lead.id),
    }, opts);
    if (!created) continue;
    if (send.route === ROUTE.AUTO) await executeSend(ctx, row);
    else ctx.out.newApprovals++;
  }
}

function sendSummary(action, lead, message) {
  const who = labelOf(lead);
  if (action === SALES_ACTION.SEND_EMAIL) return `Email ${who}${message?.recipient ? ` at ${message.recipient}` : ""}`;
  if (action === SALES_ACTION.SEND_INVITE) return `Send a LinkedIn invite for ${who}`;
  return `Send the LinkedIn message to ${who}`;
}

/** Approved sends that weren't carried out yet (approved by a person, or deferred by a cap). */
async function executeApproved(ctx) {
  const approved = await ctx.d.database.select().from(agentActions)
    .where(and(eq(agentActions.agentRunId, ctx.run.id), eq(agentActions.status, ACTION_STATUS.APPROVED)))
    .orderBy(agentActions.decidedAt);
  if (!approved.length) return;
  const left = await allowance(ctx);
  const capOf = { [SALES_ACTION.SEND_EMAIL]: "email", [SALES_ACTION.SEND_INVITE]: "invite", [SALES_ACTION.SEND_LINKEDIN_MESSAGE]: "linkedinMessage" };
  for (const action of approved) {
    if (CONVERSATION_SENDS.includes(action.action)) {
      if (action.action === SALES_ACTION.SEND_FOLLOW_UP) {
        if (left.email <= 0) continue;
        left.email--;
      }
      await executeConversationSend(ctx, action);
      continue;
    }
    const cap = capOf[action.action];
    if (!cap) {
      await markExecuted(action.id, action.result || null, { database: ctx.d.database, now: ctx.d.now() });
      continue;
    }
    if (left[cap] <= 0) continue; // stays approved; tomorrow's allowance carries it out
    left[cap]--;
    await executeSend(ctx, action);
  }
}

async function executeSend(ctx, action) {
  const { d } = ctx;
  const opts = { database: d.database, now: d.now() };
  try {
    const [lead] = await d.database.select().from(leads).where(eq(leads.id, action.leadId)).limit(1);
    if (!lead) return supersedeActions([action.id], "lead removed", opts);
    const [message] = await d.database.select().from(messages)
      .where(and(eq(messages.leadId, lead.id), ne(messages.status, "sent"))).orderBy(desc(messages.updatedAt)).limit(1);

    if (action.action === SALES_ACTION.SEND_EMAIL) {
      if (!message) return supersedeActions([action.id], "no unsent message", opts);
      if (!isEmailAddress(message.recipient)) throw new Error("No valid email address: add one on the Messages step");
      const sent = await d.emailFn({ to: message.recipient, subject: message.subject, body: message.content, senderName: ctx.senderName });
      await markMessageSent(ctx, lead, message);
      // Starts the lead's thread: replies are matched to it, follow-ups are timed from it
      await recordOutbound({ lead, kind: "outreach", subject: message.subject, body: message.content, toAddress: message.recipient, sent, followUpDays: ctx.settings.followUpDays }, opts);
      await markExecuted(action.id, { delivered: sent.delivered, to: sent.to, intendedTo: sent.intendedTo, redirected: sent.redirected, messageId: sent.messageId }, opts);
      ctx.out.done.push(`Emailed ${labelOf(lead)}${sent.redirected ? ` (test: sent to ${sent.to})` : ""}`);
      return;
    }

    if (!ctx.account) throw new Error("No LinkedIn account selected for this agent");
    if (action.action === SALES_ACTION.SEND_INVITE) {
      const url = message?.recipient || lead.url;
      const result = await d.linkedin.sendInvites(ctx.account, ctx.campaign.id, [{ id: lead.id, url, name: lead.name }]);
      if (result.limited && !result.sent && !result.alreadyPending && !result.alreadyConnected) return; // retried with tomorrow's allowance
      if (result.failed) throw new Error(result.errors?.[0]?.error || "Invite failed");
      await markExecuted(action.id, result, opts);
      return;
    }

    if (action.action === SALES_ACTION.SEND_LINKEDIN_MESSAGE) {
      if (!message) return supersedeActions([action.id], "no unsent message", opts);
      const result = await d.linkedin.sendLinkedInMessage(ctx.account, { url: message.recipient || lead.url, message: message.content, name: lead.name });
      if (result.limited) return;
      if (!result.success) throw new Error(result.error || "LinkedIn message failed");
      await markMessageSent(ctx, lead, message);
      // Starts the lead's LinkedIn conversation: their replies are read into it, follow-ups timed from it
      await recordOutbound({ lead, kind: "outreach", channel: "linkedin", subject: null, body: message.content, toAddress: message.recipient || lead.url, sent: { messageId: null }, followUpDays: ctx.settings.followUpDays }, opts);
      await markExecuted(action.id, { sent: true }, opts);
      ctx.out.done.push(`Messaged ${labelOf(lead)} on LinkedIn`);
    }
  } catch (error) {
    await markFailed(action.id, error, opts);
    ctx.out.done.push(`Failed: ${error.message}`);
  }
}

async function markMessageSent(ctx, lead, message) {
  const now = ctx.d.now();
  await ctx.d.database.update(messages).set({ status: "sent", sentAt: now, updatedAt: now }).where(eq(messages.id, message.id));
  await ctx.d.database.update(leads).set({ messageSent: true, messageSentAt: now, messageError: null, updatedAt: now }).where(eq(leads.id, lead.id));
}

/**
 * Read new LinkedIn replies every few minutes while LinkedIn conversations are open (or at once when a
 * person pressed "Check LinkedIn now"). New replies land in the thread and are answered below.
 */
async function maybeCheckLinkedInReplies(ctx) {
  if (!ctx.account) return;
  const last = ctx.run.results?.lastLinkedInReplyCheckAt;
  const minutes = ctx.config.linkedinReplyCheckMinutes || DEFAULTS.linkedinReplyCheckMinutes;
  if (last && ctx.d.now() - new Date(last) < minutes * 60 * 1000) return;
  ctx.linkedinReplyCheckAt = ctx.d.now().toISOString();
  try {
    const result = await ctx.d.linkedinRepliesFn(ctx.account, ctx.campaign.id, { database: ctx.d.database, now: ctx.d.now() });
    if (result.replies) ctx.out.done.push(`LinkedIn: ${result.replies} new repl${result.replies === 1 ? "y" : "ies"}`);
    if (result.replies) ctx.out.progress++;
  } catch (error) {
    ctx.out.done.push(`LinkedIn replies check failed: ${error.message}`);
  }
}

/** Check LinkedIn acceptances when someone is waiting and the last check was a while ago. */
async function maybeCheckAcceptance(ctx) {
  if (!ctx.account) return;
  const state = await loadState(ctx);
  const plan = buildSalesPlan(state, { mode: ctx.mode, config: ctx.config });
  if (!acceptanceCheckDue(plan, ctx.run.results?.lastAcceptanceCheckAt, { now: ctx.d.now(), hours: ctx.config.acceptanceCheckHours })) return;
  ctx.acceptanceCheckAt = ctx.d.now().toISOString();
  try {
    const result = await ctx.d.linkedin.checkAcceptances(ctx.account, ctx.run.userId);
    if (result) ctx.out.done.push(`Checked LinkedIn: ${result.matched || 0} new connection${result.matched === 1 ? "" : "s"}`);
  } catch (error) {
    ctx.out.done.push(`LinkedIn check failed: ${error.message}`);
  }
}

/** How the campaign's conversations stand, for the run card and the finish check. */
async function conversationCounts(ctx) {
  const rows = await ctx.d.database.select({ status: leads.conversationStatus }).from(leads).where(eq(leads.campaignId, ctx.campaign.id));
  const out = { total: 0, open: 0, replied: 0, meetings: 0 };
  for (const { status } of rows) {
    if (!status) continue;
    out.total++;
    if (!CLOSED_STATUSES.includes(status)) out.open++;
    if (![CONVERSATION_STATUS.AWAITING_REPLY, CONVERSATION_STATUS.NO_RESPONSE].includes(status)) out.replied++;
    if (status === CONVERSATION_STATUS.MEETING_BOOKED) out.meetings++;
  }
  return out;
}

// ─── Bookkeeping ───

async function ensureSteps(ctx) {
  const { d, run } = ctx;
  const existing = await d.database.select({ stepKey: agentSteps.stepKey, status: agentSteps.status, output: agentSteps.output }).from(agentSteps).where(eq(agentSteps.agentRunId, run.id));
  // What each step shows now, so updateSteps writes only the ones that change
  ctx.stepState = new Map(existing.map((s) => [s.stepKey, JSON.stringify([s.status, s.output ?? null])]));
  const have = new Set(existing.map((s) => s.stepKey));
  const missing = SALES_STEPS.map((s, i) => ({ ...s, i })).filter((s) => !have.has(s.key));
  if (missing.length) {
    await d.database.insert(agentSteps).values(missing.map((s) => ({ agentRunId: run.id, stepKey: s.key, stepIndex: s.i, status: STEP.PENDING })));
  }
}

/** Step statuses for the run card, from where the leads are. */
export function stepStatuses(plan, { searched, hasSearch, moreToPrepare, pendingApprovals, conversations = { open: 0, total: 0 } }) {
  const c = plan.counts || {};
  const n = (...stages) => stages.reduce((sum, s) => sum + (c[s] || 0), 0);
  const total = Object.values(c).reduce((a, b) => a + b, 0);
  const prepDone = (stages) => (n(...stages) === 0 && total > 0 ? STEP.COMPLETED : n(...stages) > 0 ? (moreToPrepare ? STEP.RUNNING : STEP.WAITING) : STEP.PENDING);
  return {
    find_leads: { status: !hasSearch ? STEP.SKIPPED : searched ? STEP.COMPLETED : STEP.PENDING, output: { leads: total } },
    research: { status: prepDone([LEAD_STAGE.RESEARCH]), output: { left: n(LEAD_STAGE.RESEARCH) } },
    score: { status: prepDone([LEAD_STAGE.RESEARCH, LEAD_STAGE.SCORE]), output: { left: n(LEAD_STAGE.SCORE), skipped: n(LEAD_STAGE.SKIPPED) } },
    write_messages: { status: prepDone([LEAD_STAGE.RESEARCH, LEAD_STAGE.SCORE, LEAD_STAGE.WRITE]), output: { left: n(LEAD_STAGE.WRITE), noContact: n(LEAD_STAGE.NEEDS_CONTACT) } },
    approvals: { status: pendingApprovals ? STEP.AWAITING_APPROVAL : total ? STEP.COMPLETED : STEP.PENDING, output: { pending: pendingApprovals } },
    outreach: { status: n(LEAD_STAGE.SEND) ? STEP.RUNNING : n(LEAD_STAGE.DONE) ? STEP.COMPLETED : STEP.PENDING, output: { sent: n(LEAD_STAGE.DONE), queued: n(LEAD_STAGE.SEND) } },
    follow_up: {
      status: conversations.open || n(LEAD_STAGE.AWAITING_ACCEPTANCE) ? STEP.WAITING : conversations.total ? STEP.COMPLETED : STEP.PENDING,
      output: { waiting: n(LEAD_STAGE.AWAITING_ACCEPTANCE), ...conversations },
    },
  };
}

async function pendingApprovalCount(ctx) {
  const [{ n }] = await ctx.d.database.select({ n: sql`count(*)::int` }).from(agentActions)
    .where(and(eq(agentActions.agentRunId, ctx.run.id), eq(agentActions.status, ACTION_STATUS.PENDING)));
  return n;
}

/** Whether prepare() has anything to do (it acts only on these lists of the plan). */
export function hasPrepareWork(plan) {
  return Boolean(plan.skip.length || plan.research.length || plan.score.length || plan.write.length
    || plan.staleActions?.length || plan.dropDrafts?.length);
}

async function updateSteps(ctx, plan, moreToPrepare) {
  const { d, run } = ctx;
  const pendingApprovals = ctx.pendingApprovals ?? await pendingApprovalCount(ctx);
  const statuses = stepStatuses(plan, {
    searched: Boolean(ctx.findAt || run.results?.lastFindAt),
    hasSearch: Boolean(ctx.config.search?.query || ctx.config.search?.location),
    moreToPrepare,
    pendingApprovals,
    conversations: ctx.conversations,
  });
  // Only the steps that changed, all at once (a quiet check used to rewrite all seven, one by one)
  const changed = Object.entries(statuses).filter(([key, { status, output }]) => ctx.stepState?.get(key) !== JSON.stringify([status, output ?? null]));
  await Promise.all(changed.map(([key, { status, output }]) =>
    d.database.update(agentSteps).set({ status, output }).where(and(eq(agentSteps.agentRunId, run.id), eq(agentSteps.stepKey, key)))));
  for (const [key, { status, output }] of changed) ctx.stepState?.set(key, JSON.stringify([status, output ?? null]));
  const order = SALES_STEPS.map((s) => s.key);
  ctx.currentStep = order.find((k) => statuses[k].status === STEP.AWAITING_APPROVAL)
    || order.find((k) => [STEP.RUNNING, STEP.WAITING].includes(statuses[k].status))
    || order.find((k) => statuses[k].status === STEP.PENDING)
    || order[order.length - 1];
}

async function saveRun(ctx, status, plan) {
  const { d, run } = ctx;
  const results = {
    ...(run.results || {}),
    counts: plan.counts,
    pendingApprovals: ctx.pendingApprovals || 0,
    deferred: plan.deferred.length,
    blocked: plan.blocked.length ? plan.blocked[0].reason : null,
    lastTickAt: d.now().toISOString(),
    lastDone: ctx.out.done.slice(-5),
    conversations: ctx.conversations,
    ...(ctx.findAt ? { lastFindAt: ctx.findAt } : {}),
    ...(ctx.allDoneAt ? { allDoneAt: ctx.allDoneAt } : {}),
    stuckKey: ctx.stuckKey ?? null,
    ...(ctx.acceptanceCheckAt ? { lastAcceptanceCheckAt: ctx.acceptanceCheckAt } : {}),
    ...(ctx.linkedinReplyCheckAt ? { lastLinkedInReplyCheckAt: ctx.linkedinReplyCheckAt } : {}),
  };
  ctx.savedResults = results;
  // Paused while this tick ran: keep the pause, but the counts must match the steps, which were just
  // updated (the card showed "11 need approval" next to "16 waiting", found by the end-to-end run).
  // The two updates match different statuses, so at most one changes the row: send them together.
  await Promise.all([
    d.database.update(agentRuns)
      .set({ status, currentStep: ctx.currentStep, results, totalSteps: SALES_STEPS.length, ...(status === RUN_STATUS.COMPLETED ? { completedAt: d.now() } : {}) })
      .where(and(eq(agentRuns.id, run.id), inArray(agentRuns.status, [RUN_STATUS.QUEUED, RUN_STATUS.RUNNING, RUN_STATUS.WAITING, RUN_STATUS.PAUSED_AT_CHECKPOINT]))),
    d.database.update(agentRuns)
      .set({ results, currentStep: ctx.currentStep })
      .where(and(eq(agentRuns.id, run.id), eq(agentRuns.status, RUN_STATUS.PAUSED))),
  ]);
}

async function finishRun(ctx, status, errorMessage, { stuck = null } = {}) {
  const { d, run } = ctx;
  // results was just saved by saveRun (ctx.savedResults); add why it stopped
  const stop = ctx.stopReason ? { results: { ...(ctx.savedResults || run.results || {}), stopReason: ctx.stopReason.code } } : {};
  await d.database.update(agentRuns).set({ status, errorMessage, completedAt: d.now(), ...stop }).where(eq(agentRuns.id, run.id));
  const open = await d.database.select({ id: agentActions.id }).from(agentActions)
    .where(and(eq(agentActions.agentRunId, run.id), inArray(agentActions.status, [ACTION_STATUS.PENDING, ACTION_STATUS.APPROVED])));
  await supersedeActions(open.map((a) => a.id), `run ${status}`, { database: d.database, now: d.now() });
  if (stuck) {
    await notifyStuck(ctx, stuck);
    return { runId: run.id, finished: status, stopReason: ctx.stopReason.code };
  }
  await d.notifyFn({
    userId: run.userId,
    type: status === RUN_STATUS.FAILED ? NOTIFICATION_TYPES.AGENT_RUN_FAILED : NOTIFICATION_TYPES.AGENT_RUN_FINISHED,
    title: status === RUN_STATUS.FAILED ? "Sales agent stopped" : "Sales agent finished",
    body: errorMessage,
    link: run.campaignId ? campaignHref(run.campaignId) : SALES_AGENT_LINK,
  });
  return { runId: run.id, finished: status };
}

async function notifyApprovals(ctx) {
  const n = ctx.out.newApprovals;
  if (!n) return;
  await ctx.d.notifyFn({
    userId: ctx.run.userId,
    type: NOTIFICATION_TYPES.AGENT_NEEDS_APPROVAL,
    title: "Sales agent needs your approval",
    body: `${n} message${n === 1 ? "" : "s"} ready to send for ${ctx.campaign.name}.`,
    link: ctx.campaign?.id ? campaignHref(ctx.campaign.id) : SALES_APPROVALS_LINK,
  });
}

async function notifyStuck(ctx, stuck) {
  await ctx.d.notifyFn({
    userId: ctx.run.userId,
    type: NOTIFICATION_TYPES.AGENT_NOTHING_TO_SEND,
    title: "Sales agent stopped: nothing to send",
    body: `${ctx.campaign.name}: ${stuckReason(stuck)}, so no message was written. Add leads that match the campaign, then start the agent again.`,
    link: ctx.campaign?.id ? campaignHref(ctx.campaign.id) : SALES_AGENT_LINK,
  });
}

async function notifyFinished(ctx, plan) {
  const c = plan.counts || {};
  await ctx.d.notifyFn({
    userId: ctx.run.userId,
    type: NOTIFICATION_TYPES.AGENT_RUN_FINISHED,
    title: "Sales agent: every lead contacted",
    body: `${ctx.campaign.name}: ${c[LEAD_STAGE.DONE] || 0} contacted, ${c[LEAD_STAGE.SKIPPED] || 0} skipped. It keeps answering replies until you stop it.`,
    link: ctx.campaign?.id ? campaignHref(ctx.campaign.id, "activity") : SALES_AGENT_LINK,
  });
}
