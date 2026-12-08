"use client";

import { useState } from "react";
import { Video, RefreshCw } from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
import GuidanceStrip from "@/components/system/GuidanceStrip";
import InterviewsTable from "@/components/hiring/InterviewsTable";

// Interviews: every AI interview, from every job. Each job's own are also in its Interviews step.
export default function InterviewsPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  return (
    <DashboardShell title="Interviews" activeSection="recruiter-interviews">
      <div className="p-4 md:p-6 space-y-6 max-w-7xl">
        <PageHeader
          icon={Video}
          title="Interviews"
          description="AI interviews for all your jobs. Open one to see the answers, the recording and the analysis."
          actions={
            <button className="btn btn-ghost btn-sm gap-1" onClick={() => setRefreshKey((k) => k + 1)}>
              <RefreshCw size={14} /> Refresh
            </button>
          }
        />
        <GuidanceStrip feature="interviews" />
        <InterviewsTable refreshKey={refreshKey} />
      </div>
    </DashboardShell>
  );
}
