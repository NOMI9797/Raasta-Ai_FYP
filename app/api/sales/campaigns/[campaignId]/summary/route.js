import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/libs/db";
import { users } from "@/libs/schema";
import { withAuth } from "@/libs/auth-middleware";
import { findCampaignForUser, loadCampaignSummary } from "@/libs/sales/campaign-workspace";
import { SALES_STEPS } from "@/libs/sales/agent/sales-agent";

// GET /api/sales/campaigns/[campaignId]/summary — the campaign workspace header: funnel, next step,
// tab badges and the campaign's agent (its active run with steps, and requests waiting for the user)
export const GET = withAuth(async (request, { params, user }) => {
  try {
    const campaign = await findCampaignForUser(params.campaignId, user);
    if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    const summary = await loadCampaignSummary(campaign);
    // Admins can open every campaign, but the step pages only work on your own campaigns
    const ownedByYou = campaign.userId === user.id;
    let owner = null;
    if (!ownedByYou) {
      const [row] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, campaign.userId)).limit(1);
      owner = row?.name || row?.email || null;
    }
    return NextResponse.json({ success: true, ...summary, ownedByYou, owner, stepLabels: Object.fromEntries(SALES_STEPS.map((s) => [s.key, s.label])) });
  } catch (error) {
    console.error("Campaign summary error:", error);
    return NextResponse.json({ error: "Could not load the campaign" }, { status: 500 });
  }
}, { requireUser: true });
