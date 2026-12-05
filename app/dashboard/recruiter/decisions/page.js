"use client";

import { Gavel } from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import HiringDecisions from "@/components/hiring/HiringDecisions";
import useRecruiterAccess from "@/components/hiring/useRecruiterAccess";

// Decisions: everything that waits for you, from every job, in one queue: the hiring agent's requests
// and evaluated candidates waiting for a final decision. Each job shows its own in its workspace.
export default function DecisionsPage() {
  const { ready } = useRecruiterAccess();
  return (
    <DashboardShell title="Decisions" activeSection="recruiter-decisions">
      <div className="p-6 space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-base-content flex items-center gap-2"><Gavel size={22} /> Decisions</h1>
          <p className="text-sm text-base-content/70 mt-1">
            What the hiring agent asks you to approve, and evaluated candidates waiting for your final decision, from every job.
            Each job also shows its own in its Overview.
          </p>
        </div>
        {ready && <HiringDecisions />}
      </div>
    </DashboardShell>
  );
}
