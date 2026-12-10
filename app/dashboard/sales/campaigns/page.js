"use client";

import { Target } from "lucide-react";
import SalesPageShell from "@/components/sales/SalesPageShell";
import SalesCampaignsList from "@/components/sales/campaigns/SalesCampaignsList";

// Campaigns: every campaign with its numbers. Opening one shows its workspace, where all its steps live.
export default function SalesCampaignsPage() {
  return (
    <SalesPageShell
      title="Campaigns"
      icon={Target}
      bare
      activeSection="sales-campaigns"
      summary="A campaign is who you want to reach and where. Open one to work through its steps, by hand or with the agent."
    >
      <SalesCampaignsList />
    </SalesPageShell>
  );
}
