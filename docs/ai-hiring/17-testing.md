# 17 · Testing

The repo has no JS test runner yet. Use Node's built-in runner (`node --test`) run through `tsx` so `libs/db.ts` imports work: `npm run test:hiring` (`tsx --test tests/hiring/*.test.js`; Node 21+ no longer expands a directory argument). Python tests use `pytest` in `services/ai-engine/tests/`.

## 1. Fixtures (`tests/fixtures/`)
- `jobs/devops-engineer.json`: a fixture job (title, formal description, required skills `["Docker","Kubernetes","AWS","CI/CD","Terraform","Linux"]`, experience `2-4 years`).
- `resumes/`: 10 synthetic resumes (`.txt` and a few `.pdf`/`.docx`) with **made-up people**:
  - 3 strong matches, 3 partial, 2 unrelated (e.g. graphic designer), 1 empty or unreadable PDF, 1 duplicate email.
- `interview/answers/`: short 16 kHz mono WAV clips (record your own voice or generate with TTS):
  - `greeting-ready.wav` ("Yes, I'm ready")
  - `q1-strong.wav`, `q1-weak.wav` ("I don't know, maybe Docker")
  - `q2-long-with-pause.wav` (includes a 5s pause mid-answer)
- `interview/recording/`: one short `audio.webm` and `video.webm` for ai-engine tests.

Never use real candidates' resumes or recordings in the repo.

## 2. Unit tests (`tests/hiring/`)

| File | Covers |
|---|---|
| `statuses.test.js` | `canTransition` matrix; every status has metadata; Kanban stage mapping |
| `config.test.js` | defaults merge, weight normalisation, validation bounds |
| `fit-postprocess.test.js` | clamping, synonym matching, hallucinated-skill removal, parseError handling (LLM mocked) |
| `shortlist.test.js` | threshold + top-N behaviour, ties by `appliedAt`, already-shortlisted count (DB mocked or test schema) |
| `tokens.test.js` | hash stability, ticket sign/verify/expiry/typ check |
| `interview-modules.test.js` | answer analyzer (each of the 7 conditions with fixed texts, LLM mocked), scorer (fallback formula, JSON parsing), follow-up fallback table and prompt, mappers, TTS client, Whisper/Deepgram STT adapters with fakes, weighted interview score |
| `session-engine.test.js` | **critical** (see below) |
| `session-manager.test.js` | engine attach / duplicate / close codes, audio frame limits, `answer_done` flushes STT, disconnect → resume window → abandon, restart resume, shutdown |
| `final-evaluator.test.js` | communication score formula, missing components → renormalised, final score, `needs_review` guard, autoFinalize on/off |
| `job-workspace.test.js` | the job workspace (`npm run test:hiring:workspace`, 19): funnel and work waiting per step, the Next line in pipeline order, tab badges, `jobHref` / old-address tabs, the timeline (agent actions matched to their records, approved by you, pending requests, applications grouped), and (database) header and timeline for a throw-away job |
| `client-cache.test.js` | the recruiter screens' browser cache (21 §8): shared keys (list and detail share one entry), which data each change marks out of date (jobs, candidates, interviews, decisions, unknown → all), only `hiring` keys touched, `getJson` errors with status; the interview page's recording links (kept across refreshes, replaced after 10 minutes, hidden while old ones are refreshed, applied by the cache on each refresh) |

### `session-engine.test.js` scenarios (fake timers, fake deps)
Fake deps: `llm` returns scripted JSON, `tts` returns a tiny buffer, `repo` records calls in memory, `send` collects messages, `now` is controllable.
1. Greeting → candidate says "yes ready" → Q1 asked, and the buffer is empty when Q1 is asked.
2. Answer + 8s silence → response saved → next question asked.
3. Answer + `answer_done` → immediate processing.
4. **Concurrency:** two STT finals arrive while processing → only one question is spoken.
5. **Pre-speak guard:** the candidate keeps speaking (> 10 characters) during processing → no question is spoken, the follow-up depth is rolled back, and a reschedule happens.
6. Follow-up cap: the analyzer always says follow-up → max 2 follow-ups, then the next base question.
7. Time budget: at < 1.5 min left → closing instead of a new question; `time_warning` is sent at a quarter of the length and at 1 minute. A 10-minute interview asks 3 of 8 questions; follow-ups stop when the questions to come need the remaining time (`tests/hiring/interview-time-plan.test.js`, `session-engine.test.js`).
7c. English only: Urdu before the first question, mid-question, mid-long-answer, repeated and after the cap (`session-engine.test.js`); text rules, audio identification, its budget and failure modes (`interview-language.test.js`).
8. Questions exhausted → closing turn, `interview_complete`, `repo.complete` called, `enqueue('analyse-interview')`.
9. Resume: `serializeState()` → new session from that state → re-asks the current question.
10. Scoring: the score is written for a base question even after it left the queue (the regression from the legacy code).
11. Never sends `score` or `idealAnswer` to the candidate channel (inspect all `send` payloads).

## 3. Integration tests (manual or scripted)
- `scripts/interview-test-client.js --interview <id>` (dev mode, Phase 5): signs a ticket locally with `INTERVIEW_TICKET_SECRET` for an interview row with status `opened`. Options: `--answers`, `--no-answer-done`, `--disconnect-after <n>`, `--talk-during-processing`, `--speed`, `--quiet`. It exits non-zero if a question arrives while the candidate is still answering.
- `scripts/interview-test-client.js <interviewToken>`: calls `/session`, connects to the WS, sends `ready`, streams the fixture WAVs as PCM frames in real time, responds `ai_done_speaking` after each `ai_speaking`, and prints all messages. Use it for the Phase 5 acceptance and the Phase 9 load test (run 3 in parallel).
- Worker: enqueue each job type against a dev DB and assert the state changes.
- ai-engine: `pytest` hitting each router with fixture media.
- **Job workspace, end to end in the browser (5 Dec 2026, branch `feature/hiring-flow-restructure`):** worker on, Mailgun
  off (emails to `.storage/outbox`). New job from Jobs → opened at 1 Post & publish → posts written for all three
  platforms (nothing posted) → two applications through `/apply/[jobId]` with fixture resumes → the worker screened them
  (fit 5: the fixtures are DevOps resumes, the job React) and its auto-shortlist held both back → shortlisted one by hand
  (header followed by itself) → the worker had prepared 8 questions → invite sent → interview marked finished and
  evaluated in the database (no live interview) → agent started from the header (Assisted): asked to publish the post
  (approved in the Overview: job Published, live on the apply page), then for the final decision (accepted in
  5 Decisions: Final shortlist) → Board, Activity, Stop, redirects of the old addresses, and the Decisions, Interviews
  and Candidates pages. Found and fixed: a step tab saying "No applications yet" while everyone was at later steps; the
  Interviews list not re-reading after an invite; the header calling an agent waiting at a checkpoint "paused" (with
  Resume); "Published" next to "Not published yet" for a job live only on the apply page; the job's title shown twice
  in request cards; apply-form applicants listed as "through LinkedIn" (the column's default); completed agent actions
  worded as requests. The test job, its run, notifications, resumes and outbox email were deleted afterwards.

- **Speed and caching, in the browser (9 Dec 2026, `main`):** `npm run perf:navigation`
  (`tests/hiring/perf/measure-navigation.js`, reads only) signs in and goes Jobs → Candidates → Interviews → Jobs →
  Candidates → Jobs, then times the main APIs 3 times each. Before: revisits showed a spinner and asked again, APIs 1.8 to
  7.7 s. After: revisits 56 to 144 ms with no request, APIs 0.5 to 1.5 s (numbers in 21 §8).
  Interview page on the cache: an unknown interview made one request (no retries on 404) and showed "Couldn't open this
  interview"; a sample interview still opened from the Interviews list. Found and fixed: sample rows on the Interviews list
  built their link from `window` while rendering (hydration warning); sample interviews (list and page) were drawn on the
  server too, with times from the clock and dates in the server's language ("Dec 9, 08:10 AM" against "9 Dec, 08:11":
  "Text content does not match server-rendered HTML"), now drawn in the browser only. Checked with no hydration warning:
  Interviews, a sample interview, Candidates, a candidate, Decisions, a decision, Home, a job's steps. There were no real
  interviews in the development database, so the revisit of a real interview wasn't timed in the browser.

## 4. End-to-end demo script (for evaluation day)
1. Log in as a recruiter → create the job "DevOps Engineer" → generate the post → (skip publishing) → open the Hiring automation card: minFitScore 70, maxShortlist 3, autoInvite on, autoFinalize off.
2. Run `node scripts/seed-hiring-demo.js` (or submit 5 applications through `/apply/[jobId]`).
3. Show screening results: fit scores, matched/missing skills, top 3 shortlisted.
4. Show the generated interview questions; edit one live.
5. Open the invite email (Mailgun sandbox / test inbox) → click **Start my interview** on a second laptop.
6. Take the interview (2–3 questions, `questionCount` 3 for the demo). Meanwhile, the recruiter shows the **Live** tab.
7. After completion: show the analysis progress → Summary tab (final score, recommendation), Q&A with scores, transcript and recording.
8. Decisions queue → accept the suggestion → candidate becomes **Final shortlisted** → mark **Hired**.
9. Optionally show the agent pipeline run with checkpoints.

Have a backup: a pre-recorded completed interview in the seed data in case the network fails.

## 4b. Demo test script
`npm run demo:tests` runs 100 readable test cases in seven stages (offline, real database, live model) and is meant to be run in front of an audience. How its cases are chosen, judged and validated (including `npm run demo:mutations`) is in [22-demo-test-cases.md](22-demo-test-cases.md). It complements `npm run test:hiring`; it does not replace it.

## 5. Quality gates before merging to `main`
- `npm run lint`, `npm run build`, `npm run check:branding`, `npm run test:hiring`, `pytest services/ai-engine/tests` all pass.
- No new hard-coded status strings; no secrets in the diff (`git diff main --stat` + review).
