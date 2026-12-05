import { redirect } from "next/navigation";
import { jobHref } from "@/libs/hiring/job-tabs";

// Old address of a job's candidates: the job's workspace (its steps hold the candidates)
export default function JobCandidatesRedirect({ params }) {
  redirect(jobHref(params.jobId, "screening"));
}
