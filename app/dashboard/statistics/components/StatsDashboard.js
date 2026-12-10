/**
 * Statistics Dashboard Component
 *
 * Main container for the sales (LinkedIn invite) analytics:
 * number tiles, the conversion funnel with key rates, and the per-campaign breakdown.
 */

"use client";

import { Send } from "lucide-react";
import { IconChip, TABLE_PANEL } from "@/components/ui/dashboard";
import SummaryCards from "./SummaryCards";
import StatsCharts from "./StatsCharts";
import DetailedBreakdown from "./DetailedBreakdown";

export default function StatsDashboard({ data, loading }) {
  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <SummaryCards stats={{}} loading={true} />
        <StatsCharts stats={{}} byCampaign={[]} loading={true} />
        <DetailedBreakdown byCampaign={[]} loading={true} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className={`flex flex-col items-center px-6 py-14 text-center ${TABLE_PANEL}`}>
        <IconChip icon={Send} size="lg" />
        <p className="mt-4 text-lg font-bold tracking-tight">No statistics available</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-base-content/70">Start sending invites to see your stats</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SummaryCards stats={data.global} loading={false} />
      <StatsCharts stats={data.global} byCampaign={data.byCampaign} loading={false} />
      <DetailedBreakdown byCampaign={data.byCampaign} loading={false} />
    </div>
  );
}
