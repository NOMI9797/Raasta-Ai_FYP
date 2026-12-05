"use client";

import { useState } from "react";
import { Video, RefreshCw } from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import GuidanceStrip from "@/components/system/GuidanceStrip";
import InterviewsTable from "@/components/hiring/InterviewsTable";

// Interviews: every AI interview, from every job. Each job's own are also in its Interviews step.
export default function InterviewsPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  return (
    <DashboardShell title="Interviews" activeSection="recruiter-interviews">
      <div className="p-6 space-y-5">
        <GuidanceStrip feature="interviews" />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2"><Video size={22} /> Interviews</h1>
            <p className="text-sm text-base-content/70 mt-1">
              AI interviews for all your jobs. Open one to see answers, the recording and communication analysis.
            </p>
          </div>
          <button className="btn btn-ghost btn-sm gap-1" onClick={() => setRefreshKey((k) => k + 1)}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
        <InterviewsTable refreshKey={refreshKey} />
      </div>
    </DashboardShell>
  );
}
