"use client";

import { Gavel } from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
import HiringDecisions from "@/components/hiring/HiringDecisions";
import useRecruiterAccess from "@/components/hiring/useRecruiterAccess";

// Decisions: everything that waits for you, from every job, in one queue: the hiring agent's requests
// and evaluated candidates waiting for a final decision. Each job shows its own in its workspace.
export default function DecisionsPage() {
  const { ready } = useRecruiterAccess();
  return (
    <DashboardShell title="Decisions" activeSection="recruiter-decisions">
      <div className="p-4 md:p-6 space-y-6 max-w-5xl">
        <PageHeader
          icon={Gavel}
          title="Decisions"
          description="Everything waiting for you across all jobs: the agent's requests and candidates ready for a final decision."
        />
        {ready && <HiringDecisions />}
      </div>
    </DashboardShell>
  );
}
