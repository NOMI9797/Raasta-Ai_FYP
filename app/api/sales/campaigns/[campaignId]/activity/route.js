import { NextResponse } from "next/server";
import { withAuth } from "@/libs/auth-middleware";
import { findCampaignForUser } from "@/libs/sales/campaign-workspace";
import { activityTotals, loadCampaignActivity } from "@/libs/sales/campaign-activity";

// GET /api/sales/campaigns/[campaignId]/activity?limit= — one timeline of what you, the agent and the leads did
export const GET = withAuth(async (request, { params, user }) => {
  try {
    const campaign = await findCampaignForUser(params.campaignId, user);
    if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    const limit = Math.min(Math.max(Number(new URL(request.url).searchParams.get("limit")) || 200, 1), 500);
    const events = await loadCampaignActivity(campaign.id, { limit });
    return NextResponse.json({ success: true, events, totals: activityTotals(events) });
  } catch (error) {
    console.error("Campaign activity error:", error);
    return NextResponse.json({ error: "Could not load the activity" }, { status: 500 });
  }
}, { requireUser: true });
