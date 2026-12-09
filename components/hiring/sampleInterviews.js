// Made-up interviews to preview the Interviews page, a job's Interviews step and the interview page while
// there are no real ones. Switched on by SAMPLE_INTERVIEWS (app/dashboard/recruiter/interviews/page.js) and
// SAMPLE_JOB_CANDIDATES_ON (the job workspace). Nothing here is ever sent to the server.

import { CANDIDATE_STATUS as C, INTERVIEW_STATUS as I } from "@/libs/hiring/statuses";
import { SAMPLE_JOB_CANDIDATES, sampleInterviewsFor } from "./sampleJobCandidates";

export const isSampleInterviewId = (id) => String(id).startsWith("sample-");

const hoursAgo = (h) => new Date(Date.now() - h * 3600000).toISOString();

export const SAMPLE_INTERVIEW_JOBS = [
  { id: "sample-devops", title: "DevOps Engineer" },
  { id: "sample-react", title: "React developer" },
  { id: "sample-senior", title: "Senior" },
];

const iv = (id, name, candidateStatus, jobId, status, invitedH, startedH = null, mins = null, scores = []) => ({
  id,
  candidateName: name,
  candidateStatus,
  jobId,
  jobTitle: SAMPLE_INTERVIEW_JOBS.find((j) => j.id === jobId).title,
  status,
  invitedAt: hoursAgo(invitedH),
  startedAt: startedH == null ? null : hoursAgo(startedH),
  endedAt: mins == null ? null : hoursAgo(startedH - mins / 60),
  durationSec: mins == null ? null : mins * 60,
  interviewScore: scores[0] ?? null,
  communicationScore: scores[1] ?? null,
  finalScore: scores[2] ?? null,
});

// The Interviews page's rows
export const SAMPLE_INTERVIEWS = {
  jobs: SAMPLE_INTERVIEW_JOBS,
  interviews: [
    iv("sample-iv-a1", "Ayesha Khan", C.INTERVIEW_IN_PROGRESS, "sample-devops", I.IN_PROGRESS, 6, 0.2),
    iv("sample-iv-a2", "Bilal Ahmed", C.INTERVIEW_COMPLETED, "sample-devops", I.COMPLETED, 30, 26, 24, [82, 76, 80]),
    iv("sample-iv-a3", "Omar Farooq", C.HIRED, "sample-react", I.COMPLETED, 120, 110, 28, [91, 88, 90]),
    iv("sample-iv-a4", "Ali Hassan", C.FINAL_REJECTED, "sample-senior", I.COMPLETED, 96, 90, 19, [48, 55, 51]),
    iv("sample-iv-a5", "Sara Malik", C.INTERVIEW_INVITED, "sample-react", I.OPENED, 20),
    iv("sample-iv-a6", "Usman Tariq", C.INTERVIEW_INVITED, "sample-react", I.INVITED, 3),
    iv("sample-iv-a7", "Hira Siddiqui", C.INTERVIEW_COMPLETED, "sample-senior", I.ABANDONED, 50, 47, 6),
    iv("sample-iv-a8", "Zainab Iqbal", C.INTERVIEW_EXPIRED, "sample-devops", I.EXPIRED, 200),
  ],
};

const QUESTIONS = [
  {
    q: "Walk me through how you would roll out a new version of a service on Kubernetes with no downtime.",
    category: "technical",
    difficulty: "medium",
    keywords: ["rolling update", "readiness probe", "rollback"],
    answer:
      "I'd use a rolling update with a readiness probe so traffic only reaches pods that are ready, keep maxUnavailable at zero, and watch the error rate. If it goes up I roll back with kubectl rollout undo.",
    ideal: "Rolling or blue-green deployment, readiness and liveness probes, surge settings, monitoring during the rollout and a quick rollback.",
  },
  {
    q: "A production pod keeps restarting. How do you find out why?",
    category: "technical",
    difficulty: "medium",
    keywords: ["logs", "describe", "OOMKilled", "events"],
    answer:
      "First kubectl describe to see the events and the last state, then the logs of the previous container. Very often it's OOMKilled, so I'd compare memory usage with the limits.",
    ideal: "Describe the pod, read events and previous logs, check exit codes (OOMKilled, CrashLoopBackOff), probes and resource limits.",
  },
  {
    q: "How do you keep secrets out of your CI/CD pipelines and Git?",
    category: "technical",
    difficulty: "hard",
    keywords: ["secret manager", "OIDC", "rotation"],
    answer: "We keep them in AWS Secrets Manager and the pipeline gets short-lived credentials through OIDC, so there are no long-lived keys in GitHub.",
    ideal: "A secret manager or sealed secrets, short-lived credentials (OIDC), least privilege, scanning for leaked secrets and rotation.",
  },
  {
    q: "Tell me about an incident you handled. What did you change afterwards?",
    category: "behavioral",
    difficulty: "medium",
    keywords: ["postmortem", "alerting", "root cause"],
    answer:
      "Our database ran out of connections during a sale. I scaled the pool and added a connection limit per service, then wrote the postmortem and added an alert at 80% of the limit.",
    ideal: "A clear timeline, the root cause, the fix, a blameless postmortem and the follow-up actions that prevent a repeat.",
  },
  {
    q: "Why does this role interest you?",
    category: "role",
    difficulty: "easy",
    keywords: ["platform", "growth"],
    answer: "I like building the platform other engineers rely on, and your team is moving to GitOps, which is exactly where I want to grow.",
    ideal: "Connects their experience and goals to the team's work.",
  },
];

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));

/** The interview page's data for one sample interview, in the shape GET /api/hiring/interviews/:id returns. */
export function sampleInterviewDetail(id, { jobId, jobTitle } = {}) {
  const jobRows = sampleInterviewsFor({ id: jobId || "sample-job", title: jobTitle || "This job" }).interviews;
  const row = SAMPLE_INTERVIEWS.interviews.find((r) => r.id === id) || jobRows.find((r) => r.id === id);
  if (!row) return null;
  const person = SAMPLE_JOB_CANDIDATES.find((c) => c.name === row.candidateName);

  const completed = row.status === I.COMPLETED;
  const started = Boolean(row.startedAt);
  const answeredCount = completed ? QUESTIONS.length : row.status === I.ABANDONED ? 2 : 0;
  const base = row.interviewScore ?? 70;
  const startMs = row.startedAt ? new Date(row.startedAt).getTime() : Date.now();

  const questions = QUESTIONS.map((q, i) => ({
    id: `${id}-q${i + 1}`,
    question: q.q,
    category: q.category,
    difficulty: q.difficulty,
    idealAnswer: q.ideal,
  }));
  const responses = QUESTIONS.slice(0, answeredCount).map((q, i) => {
    const score = clamp(base + [6, 2, -8, 4, 9][i]);
    return {
      id: `${id}-r${i + 1}`,
      questionId: `${id}-q${i + 1}`,
      questionText: q.q,
      answer: q.answer,
      answeredAt: new Date(startMs + (i + 1) * 180000).toISOString(),
      isFollowUp: false,
      score,
      scoreReasoning: score >= 75 ? "Covers the key points with a concrete example." : "Partly right; misses some of what the ideal answer covers.",
      keywordsCovered: q.keywords.slice(0, score >= 75 ? 3 : 1),
      keywordsMissed: q.keywords.slice(score >= 75 ? 3 : 1),
    };
  });

  const turns = [];
  if (started) {
    let seq = 0;
    const turn = (speaker, kind, text, sec) => turns.push({ id: `${id}-t${++seq}`, seq, speaker, kind, text, offsetMs: sec * 1000 });
    turn("ai", "greeting", `Hi ${row.candidateName.split(" ")[0]}, I'm the Raasta AI Interviewer. Thanks for joining. Shall we start?`, 2);
    turn("candidate", "answer", "Yes, I'm ready.", 9);
    QUESTIONS.slice(0, Math.max(answeredCount, row.status === I.IN_PROGRESS ? 1 : 0)).forEach((q, i) => {
      turn("ai", "question", q.q, 15 + i * 180);
      if (i < answeredCount) turn("candidate", "answer", q.answer, 25 + i * 180);
    });
    if (completed) turn("ai", "closing", "That's all my questions. Thank you, the team will be in touch soon.", 15 + QUESTIONS.length * 180);
  }

  const comm = row.communicationScore ?? clamp(base + 3);
  const analysis = completed
    ? {
        voice: { wpm: 132, durationSec: (row.durationSec || 1200) * 0.55, fillerPerMin: 2.4, pauseRatio: 0.18, longPauses: 3, longestPauseSec: 3.2, fillerTop: ["um", "like"] },
        emotion: { dominant: "calm", confidenceAvg: 0.71, distribution: { calm: 0.52, neutral: 0.31, happy: 0.12, fear: 0.05 } },
        gaze: { eyeContactScore: 78, attentionScore: 84, lookAwayCount: 6, longestLookAwaySec: 2.8, faceDetectionRate: 0.97, source: "camera", scope: "answering" },
        integrity: { tabHiddenCount: 1, tabHiddenSec: 4, micMutedCount: 0, offlineCount: 0, languageNoticeCount: 0 },
        errors: { behavior: "This is a sample interview, so there is no camera tracking to show." },
      }
    : null;

  const finalScore = row.finalScore ?? (completed ? clamp(base + 1) : null);
  const passed = finalScore != null && finalScore >= 70;
  const finalAnalysis = completed
    ? {
        breakdown: { resume: person?.fitScore ?? clamp(base + 4), interview: base, communication: comm, threshold: 70, weights: { resume: 0.3, interview: 0.5, communication: 0.2 } },
        recommendation: finalScore >= 85 ? "strong_yes" : passed ? "yes" : finalScore >= 55 ? "maybe" : "no",
        suggestedDecision: passed ? C.FINAL_SHORTLISTED : C.FINAL_REJECTED,
        answered: answeredCount,
        totalQuestions: QUESTIONS.length,
        summary: passed
          ? `${row.candidateName} gave clear, practical answers, backed by real incidents, and showed solid Kubernetes and CI/CD experience.`
          : `${row.candidateName} knows the basics but stayed general on deployment and secrets questions.`,
        strengths: passed ? ["Hands-on Kubernetes troubleshooting", "Calm, structured answers"] : ["Good Linux fundamentals"],
        risks: passed ? ["Light on secrets management"] : ["Little production Kubernetes", "Answers lacked concrete examples"],
        suggestedNextSteps: passed ? ["Technical deep-dive with the platform lead"] : ["Keep on file for a junior role"],
        communication: { score: comm, components: { pace: 82, fluency: 74, eyeContact: 78, composure: 80 }, weights: { pace: 0.25, fluency: 0.25, eyeContact: 0.25, composure: 0.25 } },
      }
    : null;

  return {
    sample: true,
    interview: {
      id,
      status: row.status,
      invitedAt: row.invitedAt,
      startedAt: row.startedAt,
      endedAt: row.endedAt,
      durationSec: row.durationSec,
      expiresAt: new Date(new Date(row.invitedAt).getTime() + 7 * 86400000).toISOString(),
      totalQuestions: started ? QUESTIONS.length : null,
      totalAnswers: started ? answeredCount : null,
      interviewScore: row.interviewScore,
      communicationScore: completed ? comm : null,
      analysisStatus: completed ? "complete" : null,
      analysis,
      integrityEvents: completed ? [{ type: "tab_hidden", at: new Date(startMs + 400000).toISOString() }, { type: "tab_visible", at: new Date(startMs + 404000).toISOString() }] : [],
    },
    candidate: {
      id: person?.id || `${id}-candidate`,
      name: row.candidateName,
      email: person?.email || `${row.candidateName.toLowerCase().replace(/ /g, ".")}@example.com`,
      status: row.candidateStatus,
      finalScore,
      finalAnalysis,
    },
    job: { id: jobId || row.jobId, title: jobTitle || row.jobTitle },
    questions: started ? questions : [],
    responses,
    turns,
    recording: { status: "none", parts: {}, deleted: false },
  };
}
