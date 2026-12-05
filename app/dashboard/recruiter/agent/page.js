import { redirect } from "next/navigation";

// The hiring agent now lives inside each job: start, pause and stop it from the job's header,
// its requests are in the job's Overview and in Decisions
export default function HiringAgentRedirect() {
  redirect("/dashboard/recruiter/jobs");
}
