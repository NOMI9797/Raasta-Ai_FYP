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
- A fast local run is not a deployment, so the script keeps two development conveniences that production switches off: `SERVICE_CONTROL=true` (the Setup guide can start and stop the other programs) and `EMAIL_OUTBOX=local` (with no `MAILGUN_API_KEY`, emails go to `.storage/outbox` instead of failing). Set either yourself to override. A real `MAILGUN_API_KEY` always sends real email.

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
| `EMAIL_OUTBOX` | web, worker | `local` keeps the outbox when there is no Mailgun key, even in production |
| `SERVICE_CONTROL` | web | see 20 |
| `DB_IDLE_TIMEOUT` | web, worker | seconds an unused database connection stays open (default 600; see §8) |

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

## 9. Caching on the sales screens (10 Dec 2026)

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
