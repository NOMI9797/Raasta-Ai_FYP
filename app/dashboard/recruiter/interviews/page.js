"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import { CONTROL, CONTROL_OFF } from "@/components/ui/dashboard";
import InterviewsTable from "@/components/hiring/InterviewsTable";
import { SAMPLE_INTERVIEWS as SAMPLE } from "@/components/hiring/sampleInterviews";

// Interviews: every AI interview, from every job. Each job's own are also in its Interviews step.
// Same layout as Home, Jobs and Candidates: full width, the page name lives in the top bar.
// Sample interviews (components/hiring/sampleInterviews.js) to preview the table while there are no real ones;
// each opens a made-up interview page.
// Set SAMPLE_INTERVIEWS to false (or delete this block) to show the real interviews again.
const SAMPLE_INTERVIEWS = false;
function SampleBadge() {
  return <span className="badge badge-sm border-warning/30 bg-warning/10 font-semibold text-warning">Sample data</span>;
}

export default function InterviewsPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  return (
    <DashboardShell title="Interviews" activeSection="recruiter-interviews">
      <div className="w-full p-4 md:p-6">
        <InterviewsTable
          refreshKey={refreshKey}
          sample={SAMPLE_INTERVIEWS ? SAMPLE : null}
          actions={
            <>
              {SAMPLE_INTERVIEWS && <SampleBadge />}
              <button className={`${CONTROL} ${CONTROL_OFF}`} onClick={() => setRefreshKey((k) => k + 1)}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh
              </button>
            </>
          }
        />
      </div>
    </DashboardShell>
  );
}
