# 24 — Pipeline review (December 2026) and Talent Rediscovery

A pass over the whole hiring pipeline: apply → screening → shortlist → invite → interview → analysis →
final decision. What was wrong, what changed, and the feature added on top.

## 1. Bugs fixed

| # | Stage | What went wrong | Fix |
|---|---|---|---|
| 1 | Apply | The public apply form had no limit: a script could post thousands of applications, filling resume storage and running the AI screening on each. | 10 accepted applications per address per hour (`libs/hiring/apply-guard.js`; the real address comes from `cf-connecting-ip` behind the Cloudflare tunnel, else `x-forwarded-for`). Typos and duplicates don't count. HTTP 429 with `Retry-After`. Fails open when Redis is down. |
| 2 | Apply | Every application was stored with source `linkedin` (the column default), so the "Applicants by source" chart in Analytics was wrong. | Apply links in job posts carry `?src=linkedin` / `rozee` / `indeed`; the form sends it; the server keeps only known values, anything else is `direct`. |
| 3 | Apply | Name, LinkedIn URL and cover note had no length limit. | Caps in `FIELD_LIMITS` (name 120, email 254, LinkedIn 300, cover note 4000). |
| 4 | Screening | An application that arrived while the queue (Redis) was unreachable stayed "new" forever. | The worker's 15-minute sweep "screen missed applications" queues them (`findMissedScreenings`: status new, never queued, older than 15 min, from the last 3 days, job screens on apply). The apply form now uses `queueScreening`, which marks `fit_analysis.queuedAt`, so a slow queue is never queued twice. |
| 5 | Shortlist | An unreadable resume (score 0 without being judged, `manualReview`) was marked "not shortlisted" by the automatic shortlist. The agent already left these for a person. | `applyShortlist` leaves them out of its decision; they stay "screened" for the recruiter. Demo case S6-07 updated. |
| 6 | Invites | Two invites for one candidate at the same moment (the agent and a click) both created an interview; the second cancelled the first, whose email had already gone out with a dead link. | Inside the per-candidate lock, a non-resend send checks again and keeps the invite that won. |
| 7 | Decisions | A recruiter's decision made while a re-analysis ran could be overwritten (both wrote the whole `final_analysis`); same for the outcome-email record. | Decisions and outcome emails merge their key in the database (`mergeFinalAnalysis`); finalize keeps `decision` / `outcomeEmail` from the row as it is at write time. |
| 8 | Analysis | When a recording join finished while another analysis run held the interview, the queued run was re-queued without its marker and started a second 30-second checking loop. | That run is dropped: the run holding the interview analyses it or queues its own next check. |

## 2. Faster (fewer round trips to the database, ~300 ms each from Pakistan to us-east-1)

- Invites and reminders read candidate, job and owner in one query (was 3).
- Decisions, outcome emails and screening read candidate and job in one query (was 2).
- Bulk approve reads the job and the waiting candidates together, only the columns it needs (not the parsed resumes), and passes them to each decision instead of reading each candidate again (was 2 extra queries per candidate).
- Finalize writes the interview and the candidate in parallel.
- The decisions list joins interviews on the uuid primary key instead of a text cast, so the index is used.

## 3. Talent Rediscovery

**What it does.** When a recruiter opens a job's Screening step, a card shows past applicants from their other
jobs whose resume proves this job's required skills, best first, for example "Talent Rediscovery: 3 past
applicants fit this job". Each row shows how many of the skills are proven (with the skills themselves), which
job they applied for and how far they got: "Runner-up: made the final shortlist", "Interviewed: final score 74",
"Resume fit 61 for that job". One click (or a selection) adds them to the job as new candidates, and the AI
screening and shortlist take it from there.

**How it works** (`libs/hiring/talent-pool.js`, `app/api/hiring/jobs/[jobId]/talent-pool/route.js`,
`components/hiring/TalentRediscovery.js`):

- Pool: the 300 most recent applicants of the same owner's other jobs. Another recruiter's applicants are never visible.
- Match: stage-1 screening's synonym-aware skill check (`skillAppearsIn` over `evidenceText`) against the job's required skills; no AI call, so it is instant and free. At least half the skills, at least one.
- One row per person (their best application); people already in the job and people hired elsewhere are left out. Ties: interview score, then resume fit.
- Adding: a new candidate row (`source = "talent_pool"`, `source_data.fromCandidateId / fromJobId`), the resume file copied under the new job, the same one-row-per-email lock as the apply form, screening queued. The old application is not changed. At most 20 at a time; closed jobs refuse.
- The card hides itself when nobody fits, when the job has no required skills, and in sample-data mode.

**Tests.** `tests/hiring/talent-pool.test.js` (ranking rules, and the real database: owner-only, add once,
old application untouched), `tests/hiring/pipeline-guards.test.js` (missed-screening sweep, final-analysis merge),
`tests/hiring/apply-guard.test.js` (source, address, field caps, tagged apply links).
