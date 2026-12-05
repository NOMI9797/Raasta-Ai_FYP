"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bot, Hand } from "lucide-react";
import SalesPageShell from "@/components/sales/SalesPageShell";
import SalesApprovals from "@/components/sales/agent/SalesApprovals";
import { activityLine } from "@/components/sales/agent/SalesRunCard";
import { campaignHref } from "@/libs/sales/stages";

const ACTIVE = ["queued", "running", "waiting", "paused", "paused_at_checkpoint"];
const MODE_LABEL = { assisted: "Semi-auto", autopilot: "Auto" };

/** Which campaigns have an agent working, each linking to its campaign. */
function WorkingAgents() {
  const [runs, setRuns] = useState(null);
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/sales/agent");
      const json = await res.json();
      if (res.ok) setRuns(json.runs.filter((r) => ACTIVE.includes(r.status)));
    } catch {
      setRuns((r) => r || []);
    }
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);

  if (!runs || runs.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-base-content/50">Agents working</h2>
      <div className="grid gap-2 md:grid-cols-2">
        {runs.map((run) => {
          const pending = run.results?.pendingApprovals || 0;
          return (
            <Link key={run.id} href={campaignHref(run.campaignId)} className="group flex items-center gap-3 rounded-xl border border-base-300 bg-base-100 px-4 py-3 transition-colors hover:border-primary/40">
              <Bot className={`h-5 w-5 shrink-0 ${run.status === "paused" ? "text-warning" : "text-primary"}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium group-hover:text-primary">{run.campaignName || "Campaign"}</p>
                <p className="truncate text-xs text-base-content/55">{MODE_LABEL[run.mode] || run.mode} · {activityLine(run)}</p>
              </div>
              {pending > 0 && <span className="badge badge-warning badge-sm">{pending}</span>}
              <ArrowRight className="h-4 w-4 text-base-content/30 group-hover:text-primary" />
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
