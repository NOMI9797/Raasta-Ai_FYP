# 21. Speed: why `npm run dev` is slow and how to run fast

## 1. What was slow

Measured on a dual-core laptop with an empty database (so the data was never the problem):

| What | `npm run dev` | Cause |
|---|---|---|
| First visit to the sign-in page | 10 to 20 s | Next compiles each screen the first time it is opened |
| First visit to the sign-in API (`/api/auth/*`) | 13 to 15 s | same |
| First visit to each other screen or API | 0.5 to 3 s each | same |
| Sum of those first visits for the main hiring screens | 40 to 50 s | same |
| Page weight | 12 MB of JavaScript | development bundles are not minified |
| Same screens after the first visit | 0.05 to 0.15 s | the server itself is fast |

So sign in, then Home, then every new screen paid a compile. Returning to a screen after a minute could pay it again, because `next dev` drops screens it has not seen for 60 seconds.

## 2. Run fast: `npm run serve`

```bash
npm run serve                 # build if the code changed, then run on http://localhost:8085
npm run serve -- --rebuild    # build again even if nothing changed
npm run serve -- --no-build   # start the last build as it is
```

It runs the same app as a **production build**. Nothing compiles while you click, and a screen ships about 120 to 150 KB of JavaScript instead of 12 MB. Same measurement: the sum of first visits drops from about 51 s to 2.5 s. Signing in and seeing Home with its numbers takes about 1.2 s, moving between screens 0.15 to 0.3 s, and the server uses about 110 MB instead of 1 to 1.5 GB.

- The first run builds (2 to 3 minutes). Later runs start in about a second **until you change code**: it compares the newest source file with the last build and builds again only when needed. `app/`, `components/`, `libs/`, the config files and `.env*` count.
- The build goes to `.next-prod`, so it never touches a running `npm run dev`. Both want port 8085, so stop one before starting the other.
- Use `npm run dev` while you are editing code (changes show at once), and `npm run serve` for using, demoing and testing the product.
- The hiring worker is still started by the web server, in both modes (see 20).
- A fast local run is not a deployment, so the script keeps a development convenience that production switches off: `SERVICE_CONTROL=true` (the Setup guide can start and stop the other programs). Set it yourself to override. (It used to set `EMAIL_OUTBOX=local` too; since 9 Dec 2026 an email that can't be sent is always saved under `outbox/`, see 08.)

## 3. What makes `npm run dev` itself faster

| Change | Effect |
|---|---|
| **Warm-up** (`libs/system/dev-warmup.js`, started from `instrumentation-node.js`) | Right after the server starts, it opens the sign-in screens, Home and the hiring screens one at a time in the background (about a minute), so they are compiled before you get there. The requests carry no session, so pages redirect and APIs answer 401, which is enough for Next to compile them. After it, the same first visits sum to under 4 s instead of 51 s. `DEV_WARMUP=false` turns it off. |
| `serverComponentsExternalPackages` in `next.config.js` | Large server-side packages (drizzle-orm, postgres, ioredis, openai, stripe and others) load from `node_modules` instead of being bundled on every compile. About 20% less compile time, and it also applies to the production build. |
| `onDemandEntries` in `next.config.js` | Compiled screens stay for 30 minutes (and up to 30 of them) instead of being dropped after a minute. |
| React Query devtools are opt-in | A 1.2 MB panel was loaded on every screen. Set `QUERY_DEVTOOLS=true` in `.env.local` to bring it back. |
| Database indexes (migration `0013`, see 05) | Jobs, candidates, agent runs and steps are read by job, status and owner, and had no index for it. Nothing measurable with a handful of rows; it keeps the pipeline fast once there are thousands of candidates. |

Tried and dropped: `next dev --turbo` (Turbopack). The first sign-in compile was no faster, other first visits were only modestly faster, and every later request was slower, for an experimental mode.

## 4. Things outside the code that matter on Windows

- **Antivirus scanning.** Windows Security scans every file Next reads and writes (`node_modules`, `.next`). Adding the project folder as an exclusion (Windows Security, Virus and threat protection, Manage settings, Exclusions) is the single biggest change for `npm run dev`. It needs administrator rights, so it is not done by the app.
- **Memory.** `npm run dev` grows to 1 to 1.5 GB over a session. On an 8 GB machine with a browser, an editor and other tools open, free memory runs low and Windows starts paging. Close what you do not need, or use `npm run serve`, which needs far less.
- **One browser tab.** Each tab polls (notifications every 30 s, program status every 20 s) and every poll is a request.

## 5. Environment

| Variable | Used by | Meaning |
|---|---|---|
| `DEV_WARMUP` | `npm run dev` | `false` turns the warm-up off |
| `QUERY_DEVTOOLS` | `npm run dev` | `true` shows the React Query panel |
| `NEXT_DIST_DIR` | build and start | build folder (default `.next`; `npm run serve` uses `.next-prod`) |
| `SERVICE_CONTROL` | web | see 20 |
| `DB_IDLE_TIMEOUT` | web, worker | seconds an unused database connection stays open (default 600; see §8) |
| `EMOTION_MAX_AUDIO_SEC` | ai-engine | seconds of answer audio the tone-of-voice model hears per interview (default 60; `0` = all of it; see §9) |
| `EMOTION_WINDOW_SEC` | ai-engine | length of each window it hears (default 4) |
| `EMOTION_QUANTIZE` | ai-engine | `false` keeps the model in float32 (default: int8, about 1.4x faster) |
| `RECORDING_RETENTION_DAYS` | worker, web | days an interview recording is kept after the interview ended (default 90; `0` = forever; see §10) |
| `PRELOAD_MODELS` | ai-engine | models loaded in the background at start-up (default `emotion`; empty = load on first use) |

## 6. Checked

On the dev server and on `npm run serve` with a throw-away user (removed afterwards): first-visit timings of 17 screens and APIs before and after each change; the warm-up opened 21 of 21 screens and left no errors in the log; sign in through the real form and Home with its numbers in 1.2 s; sidebar navigation 0.15 to 0.3 s. The production server started the hiring worker by itself when no other worker was running, left an already running one alone, and its worker ended within a second when the server was killed. The migration was applied to the development database.

## 7. Tests

`tests/hiring/serve.test.js` (when it builds, options, which files count), `tests/hiring/dev-warmup.test.js` (order, port, failures skipped, off in production), and a new case in `tests/hiring/emails.test.js` (`EMAIL_OUTBOX`).

## 8. Caching and data loading (9 Dec 2026)

### What was measured first

| | Before |
|---|---|
| One query on an open connection to the cloud database | about 0.12 s |
| New connection and its first query | about 2.3 s |
| `/api/hiring/jobs` | 2.4 to 7.7 s |
| `/api/hiring/candidates` | 1.8 to 3.7 s |
| `/api/dashboard/overview` | 6.8 s |
| Coming back to a screen already seen | spinner, all its data asked for again |

The database closed a connection after 20 s without use, so most clicks paid a new 2.3 s connection. Every API request also
looked the user up again (one more round trip), the job list ran its two follow-up queries one after the other, and the
recruiter screens fetched with `useEffect` and kept nothing.

### What changed

- **Connections stay open** (`libs/db.ts`): `idle_timeout` 600 s (`DB_IDLE_TIMEOUT`), `max_lifetime` 30 min, and
  `warmDatabase()` opens 3 connections when the server starts (`instrumentation-node.js`).
- **Signed-in user kept 30 s** (`libs/auth-middleware.js`), keyed by the email of the verified session, so a row is only
  ever returned to its own user. Routes that change a user (admin users, modes, profile, password) call
  `forgetCachedUsers()`.
- **Job list queries in parallel** (`app/api/hiring/jobs/route.js`): counts and publishing together.
- **Browser cache for the recruiter screens** (`components/hiring/hiringQueries.js`, TanStack Query already in the app):
  Jobs, the job workspace (summary, step lists, Board, interviews, decisions), Candidates and a candidate's page,
  Interviews, an interview's page, Decisions and a decision's page.
  - An interview's page (`hiringKeys.interview(id)`) keeps its signed recording links (they last 15 minutes) across
    background refreshes, so a video being watched doesn't restart (`keepRecordingLinks`, the cache's `structuralSharing`);
    links over 10 minutes old are hidden ("Getting a fresh link") while new ones load, so an expired link is never shown
    (`withoutOldLinks`, both in `app/dashboard/recruiter/interviews/[interviewId]/links.js`). It polls only while the
    interview is live or its analysis is running. A candidate change or a decision also refreshes an open interview.
  - Shared keys `hiringKeys.*`: the candidate list and a candidate's page read the same entry, so opening a candidate is instant;
    two parts of a screen asking for the same data make one request.
  - Fresh for 30 s (`HIRING_STALE_MS`); after that a screen shows what it has and refreshes in the background, with no spinner.
    The Interviews list keeps the previous page on screen while the next loads (`keepPreviousData`).
  - Polling uses `refetchInterval` only while something is in progress (resumes being read, interviews live, the agent working).
  - After a change, `useHiringRefresh()(what, jobId)` marks only the data it affects as out of date (`keysToRefresh`):
    a candidate's move refreshes lists, counts, funnels, interviews and decisions; a job change the job list and that job.
  - The cache is in the tab's memory only. Signing out reloads the page; `ClearCacheOnAccountChange`
    (`components/QueryProvider.js`) also empties it if another account signs in without a reload.
- Not cached on the server: the data is per user and changes with every action, and a 0.1 s query does not justify the
  risk of showing stale or another user's data. No new dependencies.

### After (`npm run dev`, same machine and database)

| | After |
|---|---|
| `/api/hiring/jobs` | 1.2 s |
| `/api/hiring/candidates` | 1.2 s |
| `/api/hiring/interviews` | 1.4 s |
| `/api/dashboard/overview` | 1.4 s |
| `/api/system/status` | 0.5 s |
| Jobs → Candidates → Interviews → Jobs → Candidates → Jobs, revisits | 56 to 144 ms, no request, no spinner |

What is left is the round trip to the cloud database (about 0.12 s per query, ten or so per screen); a database in the same
region as the server, or fewer queries per route, is the next step.

`npm run perf:navigation` repeats the measurement (needs `RAASTA_EMAIL` and `RAASTA_PASSWORD`; reads only).
Tests: `tests/hiring/client-cache.test.js`.

## 9. Interview processing after the call (9 Dec 2026)

**How the media travels.** The candidate's browser sends two things while the interview runs:

1. Live microphone audio for the conversation: the mic is downsampled in the browser to 16 kHz, 16-bit mono PCM and sent as 40 ms frames over the WebSocket to the interview engine (port 8090), which transcribes it and answers with the interviewer's voice. This path is not recorded by the server and is not part of the processing below.
2. The recording, over HTTPS: two `MediaRecorder`s (audio only, Opus WebM; and camera + mic, VP8/Opus WebM, 640×360) cut a part every 10 s, and the in-browser camera tracker sends a batch of numbers (head pose, gaze, expressions; never images) every 15 s. Each part is a `POST /api/interview/[token]/upload` into storage under `recordings/{id}/{audio|video|behavior}/{n}`. The last part of each kind is marked final, which queues `assemble-recording` for that kind.

**After the call**, the worker joins the parts with ffmpeg (`-c copy`, no re-encoding), then `analyse-interview` decodes the audio for pace and fluency (Node), summarises the camera track for eye contact and expressions (Node), asks the AI engine for tone of voice, and `finalize-candidate` writes the scores and the summary.

**What was slow, measured** on a 6-minute synthetic interview (12 answers, 300 s of answer audio) on the 4-thread laptop:

| Step | Before | After |
|---|---|---|
| join audio / video parts | 0.3 s / 1.0 s | same |
| decode audio + voice metrics | 1.2 s | same |
| tone of voice (AI engine) | 179 s; the first call after a restart failed after 300 s | 16–19 s |
| start of the analysis | up to 30 s after the recording was joined, and only after the video was joined too | as soon as the audio is joined |

**Changes**

- Tone of voice: the model is ~0.4 s of CPU per second of audio, so it no longer hears every second. Each answer is cut into 4 s windows and, past `EMOTION_MAX_AUDIO_SEC` (60 s) in total, an evenly spread sample of them is used: every answer at least one window, longer answers more. Answers are still weighted by their full length (`services/ai-engine/core/emotion.py`).
- The model's weights are int8 (`EMOTION_QUANTIZE`), and it is loaded in the background when the AI engine starts (`PRELOAD_MODELS`), so the first interview after a restart doesn't pay ~16 s of loading (or a 1.2 GB first download).
- **Fixed:** the classifier layers of the default emotion checkpoint (`classifier.dense`, `classifier.out_proj`) were not loaded, because the code used a model class with a different head. Its predictions were random. `core/models.py` now loads it with a matching mean-pool head; checkpoints saved as `Wav2Vec2ForSequenceClassification` still load as before.
- **Fixed:** Node's `fetch` gives up when a response hasn't started within 5 minutes, whatever the timeout says, so a long analysis always failed. The analysis client now uses a plain HTTP request that only its own timeout ends (`longFetch` in `libs/interview/analysis-client.js`).
- The analysis starts when the audio is joined: `assemble-recording` queues it straight away, and it doesn't wait for the video when it doesn't read it (a camera track exists and facial expressions are off). The 30 s checks remain as the fallback.
- Tone of voice is requested first and runs in the AI engine while the voice metrics run in the worker.
- The browser uploads behaviour and audio parts before waiting video parts, and the video is recorded at 500 kbit/s instead of 1 Mbit/s (640×360 looks the same), so a slow connection delays only the video.

**Result:** from the last audio part arriving to the analysis being stored is about 20 s for a 6-minute interview (most of it tone of voice), then the final score and summary.

Tests: `tests/hiring/analysis-pipeline.test.js` (early start, tone of voice first), `tests/hiring/interview-room.test.js` (upload order), `services/ai-engine/tests/test_emotion.py` (windows, sampling budget).

## 10. Recording storage (9 Dec 2026)

**Where.** Every file goes through `libs/hiring/storage.js`: `STORAGE_DRIVER=local` writes to `STORAGE_LOCAL_DIR` on the server's disk (development, or one server), `s3` to a private bucket on AWS S3, Cloudflare R2 or MinIO (production). The web server, the worker and the AI engine must all use the same one. Recruiters play recordings through signed links that expire; the bucket stays private. The database holds only the keys, scores, transcripts and analysis. With a shared database (Neon) and `local` storage, files made on one machine are missing on the others, so a team should share one bucket.

```
recordings/{interviewId}/audio.webm, video.webm     joined recording (playback and analysis)
recordings/{interviewId}/behavior/{n}.json          camera numbers (no images), read by the analysis
recordings/{interviewId}/{audio,video}/{n}.webm     10 s parts from the browser, only until they are joined
resumes/{jobId}/{uuid}.pdf
```

**Size.** At 500 kbit/s video a 20-minute interview is roughly 90–100 MB (video ~80 MB, the audio-only copy 5–20 MB depending on the browser, camera numbers ~1 MB).

**Parts are deleted once joined.** They used to stay, so every interview was stored twice. The `assemble-recording` job (queued by the final part) now deletes the parts it joined after the joined file is saved (`assembleRecording(..., { cleanUp: true })`). A failed join keeps them, so Re-analyse can try again; the analysis's own join never deletes. A part that arrives after the join (a final part sent again because its reply was lost) has no WebM header: it is deleted and the joined file kept. Measured on the 6-minute recording of §9: 99 MB stored before, 50 MB after.

**Old recordings are deleted automatically.** Every worker sweep (15 min) deletes up to 25 recordings of interviews that ended more than `RECORDING_RETENTION_DAYS` ago (default 90; `0` keeps them forever), exactly like a recruiter's "Delete recording": all files under `recordings/{id}/` go, the status becomes `deleted`, and the scores, transcript and analysis stay. Interviews still in progress or being analysed are skipped, and one whose files couldn't all be deleted is tried again at the next sweep (`libs/hiring/recording-retention.js`). The Recording tab says when each recording will be deleted. Mention the period in the privacy notice candidates see.

**Not covered yet:** deleting a job or candidate doesn't delete their resume or recordings from storage. Turn on bucket versioning (or backups) so a deletion by mistake can be undone for a few days.

Tests: `tests/hiring/recording-retention.test.js`, and the clean-up cases in `tests/hiring/analysis-pipeline.test.js`.

## 11. Caching on the sales screens (10 Dec 2026)

The sales screens fetched with `useEffect` and kept nothing, as the recruiter screens did before §8: every visit showed a
spinner and asked again. They now use the same browser cache (TanStack Query, no new dependencies); the server-side
changes of §8 (connections kept open, the signed-in user kept 30 s) already applied to the sales APIs.

- **One place** (`components/sales/salesQueries.js`): `salesKeys.*`, fresh for 30 s (`SALES_STALE_MS`; 5 minutes for which
  search engine or research provider is set up), and `useSalesData(key, url)`, used like `useState`:
  `[data, setData, reload, query]`. `setData` changes the cached copy, so an approved item, a written message or a
  researched company is still right when you come back.
- **Cached screens**: Campaigns (each campaign's numbers), a campaign's workspace (summary, Find, Research, Messages,
  Outreach, Conversations, Meetings, Results, Activity), Inbox and an open conversation, Meetings, Approvals (and the agents
  working), Knowledge base. Find, Research and LinkedIn outreach share one entry for a campaign's leads
  (`salesKeys.campaignLeads`), so the three steps make one request. The Inbox's campaign filter uses the Campaigns page's
  cached list. Polling stays where it was (Inbox 20 s, an open conversation 15 s, a campaign 10 s while its agent works and
  30 s otherwise, the agents working 15 s) as the query's `refetchInterval`.
- **After a change**: the sales screens save in many places, so instead of a refresh call at each,
  `MarkSalesStale` (mounted once in `components/QueryProvider.js`) notices any successful POST, PUT, PATCH or DELETE to
  `/api/sales`, `/api/campaigns`, `/api/agents`, `/api/leads` or `/api/linkedin` and marks the sales cache, the campaign
  list and the sales analytics out of date **without reloading anything**. The screen on display refreshes itself as
  before (its own reload, or the campaign page's `refreshKey`, read through `useReloadOn`); another screen opened later
  shows its cached data at once and asks again in the background. A refresh never resets a message being edited: a draft
  is only reset when its message actually changed (the cache keeps unchanged objects as they were).
- Not cached: the meeting settings form and the agent launch form (edited copies, opened rarely).
- The cache is emptied on sign-out and when another account signs in (§8).

### After (`npm run dev`, same machine and database, Nomi's account)

| | First visit | Revisit |
|---|---|---|
| Campaigns | 2.3 s | 125 ms, no request |
| Inbox | 1.5 s | 66 ms, no request |
| Meetings | 2.4 s | 63 ms, no request |
| Approvals | 1.3 s | 50 ms, no request |
| Knowledge base | 1.2 s | 60 ms, no request |
| A campaign's 9 tabs, second time round | 0.3 to 5.8 s the first time | no request (only the summary's own 30 s refresh) |

Before, every one of these visits made its requests again and showed a spinner for the whole API time (1 to 2.4 s each).
`npm run perf:navigation:sales` repeats the measurement (needs `RAASTA_EMAIL` and `RAASTA_PASSWORD`; reads only).
Tests: `tests/sales/client-cache.test.js` (`npm run test:sales:cache`).

## 12. Sales agent checks in the background worker (10 Dec 2026)

The worker looked stuck: each sales agent check ("tick") took 16-26 s, even when nothing had changed,
and new leads waited up to 15 minutes. Measured with `tests/sales/perf/agent-tick-queries.js`:

- The database is in the cloud: every round trip waits about 0.23-0.47 s, and a new connection about 2 s
  (TLS, the database's start-up, its type list).
- A check made 38-58 queries **one after another**: the campaign, sender and settings one by one; the
  whole state (leads, messages, actions, leads contacted elsewhere, today's allowance) read three
  times, each read itself three or four waits; the seven step rows rewritten one by one every time.
- The connections closed after 10 idle minutes, so the worker's 15-minute check opened new ones.
- Adding leads didn't wake the agent; it saw them at the next sweep.

Changes (`libs/sales/agent/sales-agent.js`, `libs/agent/triggers.js`, `libs/db.ts`):

| Change | Effect |
|---|---|
| Independent reads together (`Promise.all`): campaign + sender + settings; the state in one wait; today's allowance | 4 waits → 1 per state read |
| The state is read again only after a phase that had work (`hasPrepareWork`, `plan.sends`) | a quiet check reads it once, not three times |
| Steps written only when their status or output changed, and together | 7 waits → 0 on a quiet check |
| Pending-approvals and conversation counts together; the two run saves together (they match different statuses) | 4 waits → 2 |
| `DB_IDLE_TIMEOUT` default 600 → 1200 s | the 15-minute check reuses its connections |
| `requestAgentTickForCampaign()` when leads are added (`/api/campaigns/[id]/leads`, `/api/leads/scrape/import`) | the agent starts on new leads at once |

Result: a quiet check **16 s → 5 s (38 → 18 queries)**; a check that researches, scores and writes about
25 % faster. The rest is per lead (each lead's update and its action record), and the LinkedIn browser
work itself (reading profiles, sending invites, the acceptance check: 30-90 s each), which is LinkedIn's
pace, not the database's. Moving the database to a region near the server would cut every wait further.

