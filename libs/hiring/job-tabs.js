// The job workspace: one page per job holding every step of the hiring pipeline, its agent and its
// timeline (/dashboard/recruiter/jobs/<id>?tab=...). Pure, shared by pages, APIs, the agent and the
// worker (notification links). Relative imports only.

export const JOBS_PATH = "/dashboard/recruiter/jobs";
export const HIRING_CANDIDATES_PATH = "/dashboard/recruiter/candidates";
export const HIRING_INTERVIEWS_PATH = "/dashboard/recruiter/interviews";
export const HIRING_DECISIONS_PATH = "/dashboard/recruiter/decisions";

/** The numbered steps, in the order a job moves through them (the agent follows the same order). */
export const JOB_STEPS = [
  { key: "post", step: 1, label: "Post & publish", summary: "Write the job post for each platform, publish it and share the apply link." },
  { key: "screening", step: 2, label: "Screening", summary: "Applications arrive here. The AI reads each resume and scores the fit with the job." },
  { key: "shortlist", step: 3, label: "Shortlist", summary: "Who goes on to an interview. The shortlist follows the job's settings; you can move anyone by hand." },
  { key: "interviews", step: 4, label: "Interviews", summary: "The questions the Raasta AI Interviewer asks, the invites, and every interview with its results." },
  { key: "decisions", step: 5, label: "Decisions", summary: "Interviewed candidates are evaluated; you make the final call. Nobody is rejected without you." },
];

/** Every tab of the workspace: the overview, the steps, the whole board and the timeline. */
export const JOB_TABS = [
  { key: "overview", label: "Overview", summary: "Where this job stands, what the agent is doing and what waits for you." },
  ...JOB_STEPS,
  { key: "board", label: "Board", summary: "Every candidate of this job by stage. Drag a card to move it where the rules allow." },
  { key: "activity", label: "Activity", summary: "Everything that happened for this job: what you did, what the agent did and what candidates did." },
];

export function getJobTab(key) {
  return JOB_TABS.find((t) => t.key === key) || null;
}

/** The address of a job's tab, e.g. jobHref(id, "interviews") or jobHref(id, "screening", { candidate }). */
export function jobHref(jobId, tab = "overview", extra = {}) {
  if (!jobId) return JOBS_PATH;
  const params = new URLSearchParams();
  if (tab && tab !== "overview" && getJobTab(tab)) params.set("tab", tab);
  Object.entries(extra || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
  });
  const qs = params.toString();
  return `${JOBS_PATH}/${jobId}${qs ? `?${qs}` : ""}`;
}

// Where a candidate is worked on, by the stage of their status (statuses.js STATUS_META[...].stage)
const STAGE_TAB = { applied: "screening", shortlisted: "shortlist", closed: "shortlist", interview: "interviews", evaluation: "decisions", decision: "decisions" };

/** The job tab where a candidate with this stage is, e.g. tabForStage(STATUS_META[status].stage). */
export function tabForStage(stage) {
  return STAGE_TAB[stage] || "screening";
}
