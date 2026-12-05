import { NextResponse } from "next/server";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/libs/db";
import { withAuth } from "@/libs/auth-middleware";
import { agentActions, campaigns, conversationMessages, leads, messages } from "@/libs/schema";
import { ACTION_STATUS } from "@/libs/agent/actions";
import { SALES_ESCALATION_LABELS, SALES_POLICY } from "@/libs/sales/agent/policy";

// GET /api/sales/agent/inbox?campaign= — the sales agent's requests waiting for approval, oldest first,
// each with its lead, the message it would send and why it asks (one campaign's, or all of them)
export const GET = withAuth(async (request, { user }) => {
  try {
    const conditions = [eq(agentActions.status, ACTION_STATUS.PENDING), isNotNull(agentActions.campaignId)];
    if (user.role !== "admin") conditions.push(eq(agentActions.userId, user.id));
    const campaignId = new URL(request.url).searchParams.get("campaign");
    if (campaignId) conditions.push(eq(agentActions.campaignId, campaignId));

    const rows = await db
      .select({ action: agentActions, lead: leads, campaignName: campaigns.name })
      .from(agentActions)
      .innerJoin(leads, eq(leads.id, agentActions.leadId))
      .leftJoin(campaigns, eq(campaigns.id, agentActions.campaignId))
      .where(and(...conditions))
      .orderBy(agentActions.createdAt);

    const messageIds = rows.map((r) => r.action.payload?.messageId).filter(Boolean);
    const msgs = messageIds.length ? await db.select().from(messages).where(inArray(messages.id, messageIds)) : [];
    const byId = new Map(msgs.map((m) => [m.id, m]));
    // Replies and follow-ups are drafts in the lead's thread
    const draftIds = rows.map((r) => r.action.payload?.draftId).filter(Boolean);
    const drafts = draftIds.length ? await db.select().from(conversationMessages).where(inArray(conversationMessages.id, draftIds)) : [];
    const draftById = new Map(drafts.map((d) => [d.id, { id: d.id, kind: "conversation", draftKind: d.kind, channel: d.channel, recipient: d.toAddress, subject: d.subject, content: d.body, meta: d.meta }]));

    const items = rows.map(({ action, lead, campaignName }) => ({
      id: action.id,
      runId: action.agentRunId,
      action: action.action,
      actionLabel: SALES_POLICY[action.action]?.label || action.action,
      summary: action.summary,
      createdAt: action.createdAt,
      escalations: (action.escalations || []).map((key) => ({ key, label: SALES_ESCALATION_LABELS[key] || key })),
      fit: action.evidence?.fit || null,
      campaignId: action.campaignId,
      campaignName,
      lead: { id: lead.id, name: lead.name, company: lead.company, title: lead.title, source: lead.source, url: lead.url },
      message: action.payload?.draftId ? draftById.get(action.payload.draftId) || null : byId.get(action.payload?.messageId) || null,
      conversation: action.payload?.draftId
        ? { theyWrote: action.evidence?.theyWrote || null, intent: action.evidence?.intent || null, passages: action.evidence?.passages || [], slots: action.evidence?.slots || [], plan: action.evidence?.plan || null }
        : null,
    }));
    return NextResponse.json({ success: true, items });
  } catch (error) {
    console.error("Sales agent inbox error:", error);
    return NextResponse.json({ error: "Could not load approvals" }, { status: 500 });
  }
}, { requireUser: true });
