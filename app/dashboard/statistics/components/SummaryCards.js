/**
 * Summary Cards Component
 *
 * The key invite numbers as dashboard tiles, each with its share in the line under it
 */

"use client";

import { Users, Send, CheckCircle, Clock, XCircle } from "lucide-react";
import { MetricTile } from "@/components/ui/dashboard";

export default function SummaryCards({ stats, loading }) {
  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[...Array(5)].map((_, i) => (
          <MetricTile key={i} label="…" icon={Users} loading />
        ))}
      </div>
    );
  }

  const num = (v) => (Number.isFinite(v) ? v : 0).toLocaleString();
  const sentShare = stats.total > 0 ? Math.round((stats.totalInvitesSent / stats.total) * 100) : 0;
  const lostShare = stats.totalInvitesSent > 0 ? Math.round(((stats.rejected + stats.failed) / stats.totalInvitesSent) * 100) : 0;

  const cards = [
    { title: "Total Leads", value: num(stats.total), icon: Users, description: "All leads in campaigns" },
    { title: "Invites Sent", value: num(stats.totalInvitesSent), icon: Send, description: `${sentShare}% of total` },
    { title: "Accepted", value: num(stats.accepted), icon: CheckCircle, description: `${stats.acceptanceRate}% acceptance rate` },
    { title: "Pending", value: num(stats.sent + stats.pending), icon: Clock, description: "Awaiting response" },
    { title: "Rejected/Failed", value: num(stats.rejected + stats.failed), icon: XCircle, description: `${lostShare}% of sent` },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      {cards.map((card) => (
        <MetricTile key={card.title} label={card.title} value={card.value} icon={card.icon} sub={card.description} />
      ))}
    </div>
  );
}
