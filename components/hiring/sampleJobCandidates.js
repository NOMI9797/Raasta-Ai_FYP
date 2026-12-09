// Made-up candidates to preview a job's steps (Screening, Shortlist, Interviews, Decisions, Board)
// while the job has no real ones. Switched on in app/dashboard/recruiter/jobs/[jobId]/page.js
// (SAMPLE_JOB_CANDIDATES); nothing here is ever sent to the server.

import { CANDIDATE_STATUS as S, INTERVIEW_STATUS as I } from "@/libs/hiring/statuses";

const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString();

const resume = (name, extra) => ({
  name,
  summary: extra.summary,
  location: extra.location || "Lahore, Pakistan",
  phone: extra.phone,
  linkedin: extra.linkedin,
  github: extra.github,
  availability: extra.availability,
  yearsExperience: extra.years,
  skills: extra.skills,
  experience: extra.experience,
  education: extra.education,
  projects: extra.projects || [],
  strengths: extra.strengths || [],
});

const screening = (score, matched, missing, rationale, years, strengths = [], concerns = []) => ({
  fitScore: score,
  screenedAt: daysAgo(3),
  fitAnalysis: {
    rationale,
    skillMatch: { matched, missing, extra: [], unverified: [] },
    experienceMatch: { verdict: years >= 4 ? "above" : years >= 2 ? "meets" : "below", candidateYears: years, required: "2-4 years" },
    educationMatch: { verdict: "relevant", note: "Computer science degree" },
    strengths,
    concerns,
  },
});

const base = (id, name, email, status, applied, source, coverNote) => ({
  id: `sample-${id}`,
  name,
  email,
  status,
  source,
  appliedAt: daysAgo(applied),
  resumeUrl: `uploaded:${name.toLowerCase().replace(/ /g, "-")}-cv.pdf`,
  coverNote,
});

export const SAMPLE_JOB_CANDIDATES = [
  {
    ...base(
      "1",
      "Hamza Raza",
      "hamza.raza@example.com",
      S.NEW,
      0,
      "apply_form",
      "I've run Kubernetes clusters for a fintech startup and would love to join your platform team.",
    ),
    parsedData: resume("Hamza Raza", {
      summary: "DevOps engineer focused on Kubernetes and GitOps.",
      years: 3,
      phone: "+92 300 1234567",
      skills: ["Kubernetes", "Docker", "ArgoCD", "AWS", "Bash"],
      experience: [
        { title: "DevOps Engineer", company: "PayFast", period: "2023 – now", bullets: ["Moved 30 services to Kubernetes", "Set up GitOps with ArgoCD"] },
      ],
      education: [{ degree: "BS Computer Science", institution: "FAST NUCES", period: "2018 – 2022" }],
    }),
  },
  {
    ...base("2", "Fatima Noor", "fatima.noor@example.com", S.SCREENED, 2, "linkedin"),
    ...screening(
      74,
      ["Docker", "AWS", "CI/CD"],
      ["Kubernetes"],
      "Good cloud and pipeline experience; Kubernetes only in side projects.",
      2,
      ["Strong AWS background"],
      ["Little production Kubernetes"],
    ),
    parsedData: resume("Fatima Noor", {
      summary: "Cloud engineer with AWS and CI/CD experience.",
      years: 2,
      skills: ["AWS", "Docker", "GitHub Actions", "Terraform", "Python"],
      experience: [{ title: "Cloud Engineer", company: "Systems Ltd", period: "2022 – now", bullets: ["Built CI/CD for 12 teams", "Cut AWS costs by 18%"] }],
      education: [{ degree: "BS Software Engineering", institution: "UET Lahore", period: "2017 – 2021" }],
    }),
  },
  {
    ...base("3", "Hira Siddiqui", "hira.s@example.com", S.SHORTLISTED, 5, "rozee"),
    ...screening(
      86,
      ["Docker", "Kubernetes", "AWS", "CI/CD"],
      ["Terraform"],
      "Covers every must-have skill; Terraform is a nice-to-have.",
      5,
      ["5 years running production clusters", "Led a move to GitHub Actions"],
      ["No Terraform on the resume"],
    ),
    parsedData: resume("Hira Siddiqui", {
      summary: "Senior DevOps engineer, production Kubernetes and observability.",
      years: 5,
      availability: "Available in 2 weeks",
      github: "github.com/hira-s",
      skills: ["Kubernetes", "Docker", "AWS", "Prometheus", "Grafana", "Helm"],
      experience: [
        {
          title: "Senior DevOps Engineer",
          company: "Careem",
          period: "2021 – now",
          bullets: ["Ran 4 production EKS clusters", "On-call lead for the platform team"],
        },
        { title: "DevOps Engineer", company: "Arbisoft", period: "2019 – 2021", bullets: ["Moved CI from Jenkins to GitHub Actions"] },
      ],
      education: [{ degree: "BS Computer Science", institution: "LUMS", period: "2015 – 2019" }],
      strengths: ["Incident response", "Mentoring"],
    }),
  },
  {
    ...base("4", "Bilal Ahmed", "bilal.ahmed@example.com", S.INTERVIEW_INVITED, 6, "linkedin"),
    ...screening(84, ["Docker", "AWS", "Kubernetes"], ["Ansible"], "Strong match; light on configuration management.", 4),
    latestInterview: { id: "sample-iv-4", status: I.OPENED, invitedAt: daysAgo(1), openedAt: daysAgo(0.5), expiresAt: inDays(6) },
    parsedData: resume("Bilal Ahmed", {
      summary: "Platform engineer who likes automating everything.",
      years: 4,
      skills: ["Docker", "Kubernetes", "AWS", "Go", "Terraform"],
      experience: [{ title: "Platform Engineer", company: "Daraz", period: "2020 – now", bullets: ["Built the internal deploy tool used by 80 engineers"] }],
      education: [{ degree: "BS Computer Science", institution: "NUST", period: "2016 – 2020" }],
    }),
  },
  {
    ...base("5", "Ali Hassan", "ali.hassan@example.com", S.INTERVIEW_COMPLETED, 9, "indeed"),
    ...screening(72, ["Linux", "Docker", "AWS"], ["Kubernetes"], "Solid Linux and AWS basics.", 3),
    latestInterview: {
      id: "sample-iv-5",
      status: I.COMPLETED,
      invitedAt: daysAgo(5),
      startedAt: daysAgo(4),
      durationSec: 1260,
      totalAnswers: 8,
      totalQuestions: 8,
      expiresAt: inDays(2),
      interviewScore: 64,
    },
    finalScore: 68,
    parsedData: resume("Ali Hassan", {
      summary: "Systems engineer moving into DevOps.",
      years: 3,
      skills: ["Linux", "Bash", "Docker", "AWS", "Nginx"],
      experience: [{ title: "Systems Engineer", company: "Jazz", period: "2021 – now", bullets: ["Looked after 200 Linux servers"] }],
      education: [{ degree: "BS Information Technology", institution: "PUCIT", period: "2017 – 2021" }],
    }),
  },
  {
    ...base("6", "Ayesha Khan", "ayesha.khan@example.com", S.FINAL_SHORTLISTED, 12, "linkedin"),
    ...screening(91, ["Docker", "Kubernetes", "AWS", "CI/CD", "Terraform"], [], "Excellent match on every skill.", 4, [
      "Clear communicator",
      "Deep Kubernetes knowledge",
    ]),
    latestInterview: {
      id: "sample-iv-6",
      status: I.COMPLETED,
      invitedAt: daysAgo(8),
      startedAt: daysAgo(7),
      durationSec: 1500,
      totalAnswers: 8,
      totalQuestions: 8,
      expiresAt: daysAgo(1),
      interviewScore: 88,
    },
    finalScore: 89,
    parsedData: resume("Ayesha Khan", {
      summary: "DevOps engineer with strong Kubernetes and Terraform.",
      years: 4,
      availability: "Available now",
      skills: ["Kubernetes", "Terraform", "AWS", "Docker", "ArgoCD", "Python"],
      experience: [
        { title: "DevOps Engineer", company: "Motive", period: "2020 – now", bullets: ["Owned Terraform for 3 AWS accounts", "Built blue-green deploys"] },
      ],
      education: [{ degree: "BS Computer Science", institution: "FAST NUCES", period: "2016 – 2020" }],
    }),
  },
  {
    ...base("7", "Omar Farooq", "omar.farooq@example.com", S.HIRED, 20, "apply_form"),
    ...screening(88, ["Docker", "Kubernetes", "AWS", "CI/CD"], [], "Strong all-round match.", 6),
    latestInterview: {
      id: "sample-iv-7",
      status: I.COMPLETED,
      invitedAt: daysAgo(16),
      startedAt: daysAgo(15),
      durationSec: 1380,
      totalAnswers: 8,
      totalQuestions: 8,
      expiresAt: daysAgo(9),
      interviewScore: 90,
    },
    finalScore: 90,
    parsedData: resume("Omar Farooq", {
      summary: "Site reliability engineer, six years in production.",
      years: 6,
      skills: ["Kubernetes", "AWS", "Docker", "Prometheus", "Go"],
      experience: [{ title: "SRE", company: "Bykea", period: "2018 – now", bullets: ["Kept 99.95% uptime for the rider app"] }],
      education: [{ degree: "BS Computer Engineering", institution: "UET Lahore", period: "2014 – 2018" }],
    }),
  },
  {
    ...base("8", "Zainab Iqbal", "zainab.iqbal@example.com", S.NOT_SHORTLISTED, 7, "rozee"),
    ...screening(48, ["Linux"], ["Kubernetes", "AWS", "CI/CD"], "Mostly support experience so far.", 1, [], ["No cloud experience"]),
    parsedData: resume("Zainab Iqbal", {
      summary: "IT support engineer learning DevOps.",
      years: 1,
      skills: ["Linux", "Windows Server", "Networking"],
      experience: [{ title: "IT Support Engineer", company: "Netsol", period: "2024 – now", bullets: ["Ran the office network"] }],
      education: [{ degree: "BS Information Technology", institution: "COMSATS", period: "2019 – 2023" }],
    }),
  },
];

// The same people's interviews, in the shape the Interviews table reads, for one job.
export const sampleInterviewsFor = (job) => ({
  jobs: [{ id: job.id, title: job.title }],
  interviews: SAMPLE_JOB_CANDIDATES.filter((c) => c.latestInterview).map((c) => {
    const iv = c.latestInterview;
    const ended = iv.startedAt && iv.durationSec ? new Date(new Date(iv.startedAt).getTime() + iv.durationSec * 1000).toISOString() : null;
    return {
      id: iv.id,
      candidateName: c.name,
      candidateStatus: c.status,
      jobId: job.id,
      jobTitle: job.title,
      status: iv.status,
      invitedAt: iv.invitedAt,
      startedAt: iv.startedAt || null,
      endedAt: ended,
      durationSec: iv.durationSec ?? null,
      interviewScore: iv.interviewScore ?? null,
      communicationScore: iv.interviewScore != null ? Math.min(100, iv.interviewScore + 3) : null,
      finalScore: c.finalScore ?? null,
    };
  }),
});

// Jobs the sample candidates are put on when the user has no real job yet.
export const SAMPLE_FALLBACK_JOBS = [
  { id: "sample-devops", title: "DevOps Engineer" },
  { id: "sample-react", title: "React developer" },
];

// The sample candidates spread over the user's real jobs (the Candidates page and the candidate page agree on who is where).
export const sampleCandidatesFor = (jobs) => {
  const list = jobs?.length ? jobs : SAMPLE_FALLBACK_JOBS;
  return SAMPLE_JOB_CANDIDATES.map((c, i) => ({ ...c, jobId: list[i % list.length].id }));
};

export const isSampleCandidateId = (id) => String(id).startsWith("sample-");
