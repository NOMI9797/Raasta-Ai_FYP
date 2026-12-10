/**
 * Statistics Charts Component
 *
 * The invite conversion funnel and the three key rates
 */

"use client";

import { Users, Send, CheckCircle, XCircle, Clock, Target, Filter, Gauge } from "lucide-react";
import { Panel, BarRow } from "@/app/dashboard/analytics/components/parts";

export default function StatsCharts({ stats, loading }) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="skeleton h-80 rounded-2xl lg:col-span-2" />
        <div className="skeleton h-80 rounded-2xl" />
      </div>
    );
  }

  // Conversion rates for the funnel
  const totalLeads = stats.total || 1;
  const invitesSent = stats.totalInvitesSent || 0;
  const accepted = stats.accepted || 0;
  const rejected = stats.rejected || 0;
  const failed = stats.failed || 0;
  const pending = stats.sent || 0;

  const funnelSteps = [
    { label: "Total Leads", value: totalLeads, percentage: 100, tone: "primary", icon: Users, conversionRate: null },
    {
      label: "Invites Sent",
      value: invitesSent,
      percentage: totalLeads > 0 ? Math.round((invitesSent / totalLeads) * 100) : 0,
      tone: "primary",
      icon: Send,
      conversionRate: totalLeads > 0 ? Math.round((invitesSent / totalLeads) * 100) : 0,
    },
    {
      label: "Accepted",
      value: accepted,
      percentage: invitesSent > 0 ? Math.round((accepted / invitesSent) * 100) : 0,
      tone: "success",
      icon: CheckCircle,
      conversionRate: invitesSent > 0 ? Math.round((accepted / invitesSent) * 100) : 0,
    },
    {
      label: "Pending",
      value: pending,
      percentage: invitesSent > 0 ? Math.round((pending / invitesSent) * 100) : 0,
      tone: "warning",
      icon: Clock,
      conversionRate: invitesSent > 0 ? Math.round((pending / invitesSent) * 100) : 0,
    },
    {
      label: "Rejected/Failed",
      value: rejected + failed,
      percentage: invitesSent > 0 ? Math.round(((rejected + failed) / invitesSent) * 100) : 0,
      tone: "error",
      icon: XCircle,
      conversionRate: invitesSent > 0 ? Math.round(((rejected + failed) / invitesSent) * 100) : 0,
    },
  ].filter((step) => step.value > 0 || step.label === "Total Leads");

  const maxValue = Math.max(...funnelSteps.map((s) => s.value), 1);

  const additionalMetrics = [
    { title: "Conversion Rate", value: `${stats.acceptanceRate}%`, description: "Invites to Accepted", icon: Target },
    { title: "Invite Rate", value: `${totalLeads > 0 ? Math.round((invitesSent / totalLeads) * 100) : 0}%`, description: "Leads to Invites", icon: Send },
    { title: "Success Rate", value: `${totalLeads > 0 ? Math.round((accepted / totalLeads) * 100) : 0}%`, description: "Leads to Accepted", icon: CheckCircle },
  ];

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-3">
      <Panel title="Invite conversion funnel" icon={Filter} className="lg:col-span-2">
        {stats.total === 0 ? (
          <p className="py-16 text-center text-sm text-base-content/50">No data available</p>
        ) : (
          <ul className="space-y-5">
            {funnelSteps.map((step, index) => (
              <BarRow
                key={step.label}
                icon={step.icon}
                label={step.label}
                note={step.conversionRate !== null && index > 0 ? `${step.conversionRate}% conversion` : null}
                value={step.value.toLocaleString()}
                extra={`${step.percentage}%`}
                share={(step.value / maxValue) * 100}
                tone={step.tone}
              />
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Key metrics" icon={Gauge} bodyClassName="divide-y divide-base-300">
        {additionalMetrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <div key={metric.title} className="flex items-center gap-4 px-5 py-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-primary">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold tracking-tight">{metric.title}</p>
                <p className="text-xs text-base-content/60">{metric.description}</p>
              </div>
              <p className="text-2xl font-semibold tabular-nums text-base-content/85">{metric.value}</p>
            </div>
          );
        })}
      </Panel>
    </div>
  );
}
