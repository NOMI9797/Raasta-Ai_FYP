"use client";

import StepRedirect from "@/components/sales/workspace/StepRedirect";

// This step is now a tab of the campaign workspace (/dashboard/sales/campaigns/[id]?tab=outreach)
export default function Page() {
  return <StepRedirect tab="outreach" />;
}
