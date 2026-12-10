"use client";

import { ArrowRight, ListChecks, Loader2, Route } from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import SetupSwitch from "@/components/system/SetupSwitch";
import Checklist from "@/app/dashboard/recruiter/setup/components/Checklist";
import { Panel } from "@/app/dashboard/analytics/components/parts";
import { MetricTile } from "@/components/ui/dashboard";
import { salesKeys, useSalesData } from "@/components/sales/salesQueries";
import { PLATFORM_KIND } from "@/libs/sales/stages";
import { PLATFORM_LIST } from "@/libs/platforms/meta";

// How each platform fits into the sales steps, so the difference between people and companies is clear up front
const PLATFORM_FLOW = {
  person: "Add people → Read profile and posts → AI message → Invite → Message once connected",
  company: "Find hiring companies → Research company and decision-maker → AI message → Email or LinkedIn",
};

export default function SalesSetupPage() {
  // The checklist, cached like the other sales screens (docs/ai-hiring/21 §11)
  const [data, , , guidanceQuery] = useSalesData(salesKeys.guidance, "/api/sales/guidance");
  const guidance = data?.guidance || null;
  const error = !guidance && guidanceQuery.error ? guidanceQuery.error.message || "Could not load the setup guide" : null;
  const steps = guidance?.steps || [];
  const done = steps.filter((s) => s.done).length;
  const requiredLeft = steps.filter((s) => !s.done && !s.optional).length;
  const onlyOptional = requiredLeft === 0 && done < steps.length;

  return (
    <DashboardShell title="Setup guide" activeSection="sales-setup">
      <div className="w-full space-y-5 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <SetupSwitch current="sales" />
        </div>

        {error ? (
          <div role="alert" className="rounded-2xl border border-error/30 bg-error/[0.06] px-5 py-3 text-sm text-error">{error}</div>
        ) : !guidance ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <MetricTile icon={ListChecks} label="Steps done" value={`${done} / ${steps.length}`} sub={done === steps.length ? "all done" : onlyOptional ? "only optional steps left" : `${requiredLeft} to go`} />
              <MetricTile icon={Route} label="Next step" value={guidance.next?.title || "All set"} />
            </div>
            <Panel title="Where you are" icon={ListChecks} bodyClassName="">
              <Checklist guidance={guidance} />
            </Panel>
          </>
        )}

        <Panel title="How each platform works" icon={Route}>
          <div className="grid gap-4 md:grid-cols-3">
            {PLATFORM_LIST.map((p) => (
              <div key={p.id} className="space-y-2.5 rounded-xl border border-base-300 p-4">
                <div className="flex items-center gap-2.5">
                  <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white ${p.accent}`}>{p.initials}</span>
                  <span className="font-bold tracking-tight">{p.label}</span>
                  <span className="ml-auto rounded-full bg-base-200 px-2 py-0.5 text-[11px] font-semibold text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300">
                    {PLATFORM_KIND[p.id] === "company" ? "Companies" : "People"}
                  </span>
                </div>
                <ol className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-base-content/70">
                  {PLATFORM_FLOW[PLATFORM_KIND[p.id]].split(" → ").map((stage, i) => (
                    <li key={stage} className="flex items-center gap-1.5">
                      {i > 0 && <ArrowRight className="h-3 w-3 text-base-content/35" aria-hidden="true" />}
                      <span className="rounded-md bg-base-200 px-2 py-1 [[data-theme=reachly-dark]_&]:bg-base-300">{stage}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </DashboardShell>
  );
}
