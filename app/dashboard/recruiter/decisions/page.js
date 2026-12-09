"use client";

import DashboardShell from "@/components/layout/DashboardShell";
import HiringDecisions from "@/components/hiring/HiringDecisions";
import useRecruiterAccess from "@/components/hiring/useRecruiterAccess";
import { SAMPLE_DECISIONS as SAMPLE } from "@/components/hiring/sampleDecisions";

// Sample requests to preview the queue while nothing is waiting.
// Set SAMPLE_DECISIONS to false (or delete this block) to show the real queue again.
const SAMPLE_DECISIONS = false; // the requests live in components/hiring/sampleDecisions.js
// Decisions: everything that waits for you, from every job, in one queue: the hiring agent's requests
// and evaluated candidates waiting for a final decision. Each job shows its own in its workspace.
// Same layout as Home, Jobs, Candidates and Interviews: full width, the page name lives in the top bar.
export default function DecisionsPage() {
  const { ready } = useRecruiterAccess();
  return (
    <DashboardShell title="Decisions" activeSection="recruiter-decisions">
      <div className="w-full p-4 md:p-6">{ready && <HiringDecisions showSummary sample={SAMPLE_DECISIONS ? SAMPLE : null} />}</div>
    </DashboardShell>
  );
}
