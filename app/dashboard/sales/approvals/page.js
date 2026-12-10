"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Bot, Hand } from "lucide-react";
import SalesPageShell from "@/components/sales/SalesPageShell";
import SalesApprovals from "@/components/sales/agent/SalesApprovals";
import { activityLine } from "@/components/sales/agent/SalesRunCard";
import { campaignHref } from "@/libs/sales/stages";
import { IconChip, SURFACE } from "@/components/ui/dashboard";
import { salesKeys, useSalesData } from "@/components/sales/salesQueries";

const ACTIVE = ["queued", "running", "waiting", "paused", "paused_at_checkpoint"];
const MODE_LABEL = { assisted: "Semi-auto", autopilot: "Auto" };

/** Which campaigns have an agent working, each linking to its campaign. */
function WorkingAgents() {
  // The agent runs, cached (docs/ai-hiring/21 §11) and read again every 15 s
  const [data] = useSalesData(salesKeys.agentRuns, "/api/sales/agent", { refetchInterval: 15000 });
  const runs = useMemo(() => (data?.runs || []).filter((r) => ACTIVE.includes(r.status)), [data]);

  if (!runs || runs.length === 0) return null;
  return (
    <section className="space-y-3" aria-label="Agents working">
      <h2 className="text-sm font-bold tracking-tight">
        Agents working <span className="ml-1 rounded-full bg-base-300/70 px-1.5 py-px text-[11px] font-semibold tabular-nums text-base-content/70">{runs.length}</span>
      </h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {runs.map((run) => {
          const pending = run.results?.pendingApprovals || 0;
          const paused = run.status === "paused";
          return (
            <Link key={run.id} href={campaignHref(run.campaignId)} className={`group flex items-center gap-3 px-4 py-3.5 ${SURFACE}`}>
              <IconChip icon={Bot} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold tracking-tight group-hover:text-primary">{run.campaignName || "Campaign"}</p>
                <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-base-content/60">
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${paused ? "bg-warning" : "bg-success"}`} aria-hidden="true" />
                  <span className="font-semibold text-base-content/70">{MODE_LABEL[run.mode] || run.mode}</span> · <span className="truncate">{activityLine(run)}</span>
                </p>
              </div>
              {pending > 0 && <span className="rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-warning" title={`${pending} waiting for you`}>{pending}</span>}
              <ArrowRight className="h-4 w-4 shrink-0 text-base-content/30 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}

// Approvals: everything the agent asks before it acts, from every campaign, in one queue.
// The same requests also show in each campaign's Overview.
export default function ApprovalsPage() {
  return (
    <SalesPageShell
      title="Approvals"
      icon={Hand}
      bare
      activeSection="sales-approvals"
      summary="What the agent wants to send, from every campaign. Check each message, edit it if you like, then approve or skip it. Each campaign shows its own in its Overview."
    >
      <div className="space-y-6">
        <WorkingAgents />
        <SalesApprovals />
      </div>
    </SalesPageShell>
  );
}
