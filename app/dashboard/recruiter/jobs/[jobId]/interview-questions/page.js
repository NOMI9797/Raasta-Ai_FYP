import { redirect } from "next/navigation";
import { jobHref } from "@/libs/hiring/job-tabs";

// Old address of a job's interview questions: the job's Interviews step
export default function InterviewQuestionsRedirect({ params }) {
  redirect(jobHref(params.jobId, "interviews"));
}
