"use client";

import JobRedirect from "@/components/hiring/JobRedirect";

// The board is now inside each job (its Board tab): open the job used last
export default function PipelineRedirect() {
  return <JobRedirect tab="board" />;
}
