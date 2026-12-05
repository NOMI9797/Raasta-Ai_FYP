import { redirect } from "next/navigation";
import { jobHref } from "@/libs/hiring/job-tabs";

export default function HiringCandidatesRedirect({ params }) {
  redirect(jobHref(params.jobId, "screening"));
}
