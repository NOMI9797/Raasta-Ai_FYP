// One job at a glance: the funnel in the job workspace header, the "next step" line and the tab badges.
// Pure (no database), so every rule is unit-tested. Statuses come from statuses.js. Relative imports only.
import { CANDIDATE_STATUS as S } from "./statuses";

// Everyone who got at least this far (a later rejection doesn't undo the step they reached)
const REACHED_SHORTLIST = [S.SHORTLISTED, S.INTERVIEW_INVITED, S.INTERVIEW_EXPIRED, S.INTERVIEW_IN_PROGRESS, S.INTERVIEW_COMPLETED, S.FINAL_SHORTLISTED, S.FINAL_REJECTED, S.HIRED];
const REACHED_INVITE = [S.INTERVIEW_INVITED, S.INTERVIEW_EXPIRED, S.INTERVIEW_IN_PROGRESS, S.INTERVIEW_COMPLETED, S.FINAL_SHORTLISTED, S.FINAL_REJECTED, S.HIRED];
const REACHED_INTERVIEW = [S.INTERVIEW_COMPLETED, S.FINAL_SHORTLISTED, S.FINAL_REJECTED, S.HIRED];
const FINAL = [S.FINAL_SHORTLISTED, S.HIRED];
const WAITING_TO_SCREEN = [S.NEW];
const SCREENED_UNDECIDED = [S.SCREENED, S.REVIEWED];

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Is the candidate's AI screening queued right now (asked for after its last score)? */
export function isScreeningQueued(c) {
  const a = c.fitAnalysis || {};
  if (!a.queuedAt) return false;
  return !c.screenedAt || new Date(a.queuedAt) > new Date(c.screenedAt);
}

/** Has the job's post gone live anywhere? `published` is { linkedin, rozee, indeed } as the jobs API gives it. */
export function isPublished(job) {
  return Boolean(job?.published && Object.values(job.published).some(Boolean)) || job?.status === "published";
}

/**
 * Counts for one job.
 * @param candidates [{ status, fitScore, screenedAt, fitAnalysis }]
 * @param questions  how many interview questions are switched on
 */
export function jobFunnel({ candidates = [], questions = 0, job = null }) {
  const c = {
    applied: candidates.length, screened: 0, shortlisted: 0, invited: 0, interviewed: 0, final: 0, hired: 0,
    toScreen: 0, screeningQueued: 0, toShortlist: 0, toInvite: 0, expiredInvites: 0, interviewing: 0, toDecide: 0, toHire: 0,
    questions, published: isPublished(job),
  };
  for (const cand of candidates) {
    const st = cand.status;
    if (cand.fitScore != null || cand.screenedAt || (st !== S.NEW && st !== S.REJECTED)) c.screened++;
    if (REACHED_SHORTLIST.includes(st)) c.shortlisted++;
    if (REACHED_INVITE.includes(st)) c.invited++;
    if (REACHED_INTERVIEW.includes(st)) c.interviewed++;
    if (FINAL.includes(st)) c.final++;
    if (st === S.HIRED) c.hired++;

    if (WAITING_TO_SCREEN.includes(st)) {
      if (isScreeningQueued(cand)) c.screeningQueued++;
      else if (cand.fitScore == null) c.toScreen++;
      else c.toShortlist++; // scored but still "new": the shortlist hasn't looked at them
    }
    if (SCREENED_UNDECIDED.includes(st)) c.toShortlist++;
    if (st === S.SHORTLISTED) c.toInvite++;
    if (st === S.INTERVIEW_EXPIRED) c.expiredInvites++;
    if (st === S.INTERVIEW_INVITED || st === S.INTERVIEW_IN_PROGRESS) c.interviewing++;
    if (st === S.INTERVIEW_COMPLETED) c.toDecide++;
    if (st === S.FINAL_SHORTLISTED) c.toHire++;
  }
  return c;
}

/** The funnel as the header draws it: each stage links to the tab where that work happens. */
export function jobFunnelStages(c) {
  return [
    { key: "applied", label: "Applied", tab: "screening", count: c.applied },
    { key: "screened", label: "Screened", tab: "screening", count: c.screened },
    { key: "shortlisted", label: "Shortlisted", tab: "shortlist", count: c.shortlisted },
    { key: "invited", label: "Invited", tab: "interviews", count: c.invited },
    { key: "interviewed", label: "Interviewed", tab: "interviews", count: c.interviewed },
    { key: "final", label: "Final shortlist", tab: "decisions", count: c.final },
  ];
}

/**
 * The one thing to do next for this job, whoever does the work.
 * @param c     jobFunnel() counts
 * @param agent { status, mode } of the job's active run, or null
 * @param pendingApprovals the agent's requests waiting for the person
 * @returns {{ tab, title, detail, tone: "action"|"waiting"|"done" }}
 */
export function jobNextStep(c, { agent = null, pendingApprovals = 0 } = {}) {
  const working = agent && agent.status !== "paused";
  if (pendingApprovals > 0) {
    return { tab: "overview", tone: "action", title: `Review ${plural(pendingApprovals, "request", "requests")} from the agent`, detail: "The agent waits for your approval before it does anything that affects a candidate." };
  }
  if (c.toDecide > 0 && !working) {
    return { tab: "decisions", tone: "action", title: `Decide on ${plural(c.toDecide, "interviewed candidate", "interviewed candidates")}`, detail: "Their interviews are evaluated. Nobody is rejected without you." };
  }
  if (!c.published && c.applied === 0) {
    return { tab: "post", tone: "action", title: "Publish the job post", detail: working ? "The agent is writing and publishing it." : "Write a post for each platform and publish it, or share the apply link." };
  }
  if (agent?.status === "paused") {
    return { tab: "overview", tone: "action", title: "The agent is paused", detail: "Nothing is screened, sent or decided until you resume it." };
  }
  if (working) {
    return { tab: "activity", tone: "waiting", title: "The agent is working on this job", detail: `${agent.mode === "autopilot" ? "Auto" : "Semi-auto"} mode. Everything it does is in the Activity tab and on each step.` };
  }
  if (c.applied === 0) {
    return { tab: "post", tone: "waiting", title: "Waiting for applications", detail: "The post is live. Share the apply link to reach more people." };
  }
  if (c.toScreen > 0) {
    return { tab: "screening", tone: "action", title: `Screen ${plural(c.toScreen, "new application", "new applications")}`, detail: "The AI reads each resume and scores the fit with the job." };
  }
  if (c.toShortlist > 0) {
    return { tab: "shortlist", tone: "action", title: `Shortlist ${plural(c.toShortlist, "screened candidate", "screened candidates")}`, detail: "Run the shortlist with the job's settings, or move people by hand." };
  }
  if (c.toInvite > 0) {
    return c.questions === 0
      ? { tab: "interviews", tone: "action", title: "Prepare the interview questions", detail: `${plural(c.toInvite, "shortlisted candidate waits", "shortlisted candidates wait")} for an invite; the interviewer needs questions first.` }
      : { tab: "interviews", tone: "action", title: `Invite ${plural(c.toInvite, "shortlisted candidate", "shortlisted candidates")} to an interview`, detail: "The Raasta AI Interviewer asks the job's questions in the browser." };
  }
  if (c.expiredInvites > 0) {
    return { tab: "interviews", tone: "action", title: `${plural(c.expiredInvites, "interview invite", "interview invites")} expired`, detail: "Send a new invite, or move them on." };
  }
  if (c.screeningQueued > 0) {
    return { tab: "screening", tone: "waiting", title: `Screening ${plural(c.screeningQueued, "application", "applications")}`, detail: "Scores appear as soon as the AI has read each resume." };
  }
  if (c.interviewing > 0) {
    return { tab: "interviews", tone: "waiting", title: `Waiting for ${plural(c.interviewing, "interview", "interviews")}`, detail: "Results arrive here when each candidate finishes." };
  }
  if (c.toHire > 0) {
    return { tab: "decisions", tone: "action", title: `${plural(c.toHire, "candidate is", "candidates are")} on the final shortlist`, detail: "Mark who you hire when you've decided." };
  }
  return { tab: "board", tone: "done", title: "Nothing to do right now", detail: c.hired ? `${plural(c.hired, "person", "people")} hired.` : "Every candidate has been handled." };
}

/** Small counters next to the tab names: work waiting in that tab. */
export function jobTabBadges(c, { pendingApprovals = 0 } = {}) {
  return {
    overview: pendingApprovals || 0,
    screening: c.toScreen,
    shortlist: c.toShortlist,
    interviews: c.toInvite + c.expiredInvites,
    decisions: c.toDecide,
  };
}
