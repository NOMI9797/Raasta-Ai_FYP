"use client";

import { useMemo } from "react";
import { Bot, Sparkles, UserRound, Users } from "lucide-react";
import ActivityFeed from "@/components/sales/workspace/ActivityFeed";
import { jobHref } from "@/libs/hiring/job-tabs";

// Who did what on a job's timeline
const JOB_ACTORS = {
  agent: { label: "Agent", icon: Bot, tone: "bg-primary/10 text-primary" },
  you: { label: "You", icon: UserRound, tone: "bg-base-200 text-base-content/70" },
  ai: { label: "AI", icon: Sparkles, tone: "bg-violet-100 text-violet-700" },
  candidate: { label: "Candidate", icon: Users, tone: "bg-sky-100 text-sky-700" },
};
const JOB_FILTERS = [
  { key: "all", label: "Everything" },
  { key: "agent", label: "Agent" },
  { key: "you", label: "You" },
  { key: "ai", label: "AI" },
  { key: "candidate", label: "Candidates" },
  { key: "pending", label: "Waiting for you" },
];

/** A job's timeline (the feed is shared with the sales campaign workspace). */
export default function JobActivity({ jobId, ...props }) {
  // One object per job: the feed re-reads when its source changes
  const source = useMemo(() => ({
    url: `/api/hiring/jobs/${jobId}/activity`,
    actors: JOB_ACTORS,
    filters: JOB_FILTERS,
    // An interview event opens that interview; the rest open their step
    href: (e) => (e.interviewId ? `/dashboard/recruiter/interviews/${e.interviewId}` : jobHref(jobId, e.tab)),
    emptyText: "Publishing the post, applications, screening, the shortlist, interviews, decisions and the agent's work all show up here.",
  }), [jobId]);
  return <ActivityFeed source={source} {...props} />;
}
