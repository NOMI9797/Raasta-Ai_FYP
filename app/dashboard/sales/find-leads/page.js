"use client";

import StepRedirect from "@/components/sales/workspace/StepRedirect";

// This step is now a tab of the campaign workspace (/dashboard/sales/campaigns/[id]?tab=find)
export default function Page() {
  return <StepRedirect tab="find" />;
}
