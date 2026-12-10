# CLAUDE.md — Raasta-AI

This file is read automatically by Claude Code. Keep it short; details live in `docs/ai-hiring/`.

## What this repo is

Raasta-AI is a Final Year Project: a multi-platform AI-powered **Recruitment** and **Client Acquisition** system.

- **Client Acquisition (Sales):** campaigns → leads → LinkedIn post scraping → AI messages → invites.
- **Hiring (Recruiter):** jobs → AI job posts → publish (LinkedIn/Rozee) → public apply form → resume parsing → candidates.

**Current work (branch `feature/ai-hiring-pipeline`):** build the **AI Hiring Pipeline**. It covers AI resume screening, auto-shortlisting, interview invitations, a browser-based **Raasta AI Interviewer**, post-interview analysis and a final shortlist.
Start with `docs/ai-hiring/README.md`.

## Stack

- Next.js 14 App Router, **JavaScript** (some `.ts` in `libs/`), React 18, Tailwind + **DaisyUI**, `lucide-react` icons, TanStack Query, `react-hot-toast`.
- PostgreSQL via **Drizzle ORM** (`libs/db.ts`, `libs/schema.js` + `libs/schema.ts`).
- NextAuth (`libs/next-auth.js`), route protection via `withAuth()` in `libs/auth-middleware.js`.
- Redis via `ioredis` (`libs/redis.js` → `getRedisClient()`, `RedisStreamManager`).
- LLM: Groq through the OpenAI SDK (`baseURL: https://api.groq.com/openai/v1`).
- Email: Mailgun (`libs/mailgun.js` → `sendEmail({to, subject, text, html})`; needs `MAILGUN_API_KEY` and `MAILGUN_DOMAIN`, `npm run mail:check` verifies them).
- Playwright for LinkedIn/Rozee automation.

## Commands

```bash
npm run dev            # Next.js on http://localhost:8085 (compiles each screen on first visit: slow on a laptop)
npm run serve          # the same app as a production build on :8085, much faster to use (docs/ai-hiring/21-performance.md)
npm run build
npm run lint
npm run db:studio      # Drizzle studio
# New in this branch (see docs/ai-hiring/15-env-deployment.md):
npm run engine:dev     # interview engine (WebSocket) on :8090
npm run worker:hiring  # hiring worker. Optional: the web server starts it by itself (HIRING_WORKER_MODE=external to run it yourself)
npm run poster:engine  # posting engine: opens a visible browser window on THIS machine to fill in an Indeed post (optional; the Publish panel can start it)
cd services/ai-engine && uvicorn main:app --port 8000   # Python AI engine
docker compose up      # everything together
npm run check:branding # fails if the legacy source name appears anywhere
npm run mail:check     # which Mailgun settings are present (never the key); add an address to send a test email
npm run demo:tests     # demo test script: stages 1-5 offline in ~5 s; add -- --db (real Postgres, cleans up) or -- --live (real LLM) (docs/ai-hiring/22-demo-test-cases.md)
npm run demo:mutations # breaks the code on purpose in a temp copy and checks the demo cases notice
npm run storage:copy   # copies local storage (.storage) to the S3/R2/B2 bucket in S3_*; run before switching STORAGE_DRIVER=s3
npm run sync:mediapipe # once: puts the camera-tracking runtime and face model under public/mediapipe/ (git-ignored); the web server also does it at startup when the model is on the machine
```

## Conventions (follow existing code)

- API routes: `export const GET = withAuth(async (request, { params, user }) => {...}, { requireUser: true })`. Next 14 `params` is a plain object, so don't `await` it.
- Ownership: admins see everything; others are filtered by `jobs.userId === user.id`. Copy `ownerFilter()` from `app/api/hiring/jobs/[jobId]/route.js`.
- Responses use `NextResponse.json({ success: true, ... })` or `{ error }` with the right status code.
- Groq client: `new OpenAI({ apiKey: process.env.GROQ_API_KEY, baseURL: "https://api.groq.com/openai/v1" })`. For new code, use `libs/ai/llm.js` (created in Phase 0).
- UI: DaisyUI classes (`btn`, `card`, `badge`, `tabs`, `modal`), lucide icons, client components with `"use client"`.
- Code in `libs/interview/`, `libs/hiring/`, `libs/ai/`, `libs/agent/`, `services/` and `workers/` **must use relative imports, not `@/`**, because it also runs outside Next.js under `tsx`.
- Platform automation (LinkedIn, Rozee.pk, Indeed): human-like behaviour and stealth measures are **allowed** (owner decision, 2026-10-07; docs/ai-hiring/19 §5). Prefer, in order: a visible window with a person for every check and decision, then human-like input, then stealth. The owner accepts the account-ban risk. Claims about what a platform does must come from evidence: the owner's live observation beats an inference from screenshots.

## Hard rules

1. **Single product identity.** The interview feature is native to Raasta-AI. Never write the name of the legacy source project in code, comments, docs, commit messages, file names, env vars or UI. The interviewer is "Raasta AI Interviewer". Check: `npm run check:branding` must pass (script: `scripts/check-branding.sh`).
2. **The legacy source lives outside the repo** at `../interview-engine-src/` (read-only reference). Never copy it in wholesale, never add it as a submodule, and never copy its git history, binaries (`*.exe`, `*.h5`, `*.task`), test outputs, uploads or its frontend.
3. **Schema changes go in both `libs/schema.js` and `libs/schema.ts`**, plus a hand-written SQL migration in `drizzle/` (next number `0022`). Do **not** run `drizzle-kit generate`, because the journal is out of sync. See `docs/ai-hiring/05-data-model.md`.
4. **Postgres only.** No MongoDB or Mongoose in new code.
5. **Candidate statuses come from `libs/hiring/statuses.js`.** Never hard-code status strings in routes or UI.
6. **Human in the loop for rejections** unless the job's `hiring_config.autoFinalize` is true.
7. **Never log raw interview tokens, resume text or API keys.**
8. Work **one phase at a time** (`docs/ai-hiring/16-phases-and-prompts.md`). Finish the phase's acceptance checks, update the checklist there, then stop and summarise.
9. Don't touch Sales/Client-Acquisition code unless a phase says so.
10. **No native browser dialogs.** Use `useDialog()` from `components/ui/DialogProvider.js` (`confirm`, `alert`) instead of `window.confirm` / `alert`.

## Where things are

| Area | Path |
|---|---|
| Hiring APIs | `app/api/hiring/**` |
| Public apply form | `app/apply/[jobId]/page.js`, `app/api/hiring/apply/[jobId]/route.js` |
| Recruiter UI (one workspace per job: header funnel, Next line, tabs Overview · 1-5 steps · Board · Activity; agent inside the job; sidebar Jobs / Candidates / Interviews / Decisions) | `app/dashboard/recruiter/jobs/[jobId]/page.js`, `components/hiring/`, `libs/hiring/job-{tabs,summary,activity,workspace}.js` (links via `jobHref()`); old per-job pages, Pipeline and Hiring agent redirect; sidebar `components/layout/Sidebar.js` |
| Sales campaign workspace (one page per campaign: funnel, Next line, tabs Overview · 1-7 steps · Activity; agent inside the campaign; sidebar Campaigns / Inbox / Meetings / Approvals) | `app/dashboard/sales/campaigns/[campaignId]/page.js`, `components/sales/workspace/`, `libs/sales/campaign-{summary,activity,workspace}.js`, links via `campaignHref()` in `libs/sales/stages.js`; old step pages redirect (`StepRedirect.js`) |
| Sales conversations & meetings | Replies read over IMAP (`libs/sales/inbox/`), answered from the knowledge base (`libs/sales/conversation/`: read, decide, compose, reply), follow-ups and meeting booking (`libs/sales/meetings/`: slots, ICS, settings); agent step `libs/sales/agent/conversations.js`; pages `app/dashboard/sales/{conversations,meetings}/` |
| Rozee.pk lead search | `libs/sales/rozee-search.js`: job posts through a web search engine (Serper / DuckDuckGo), because Rozee.pk blocks automated browsers; used by `libs/platforms/rozee.js` `search()` and the sales agent |
| Sales knowledge base (RAG) | `libs/sales/knowledge/` (chunk, local embeddings, pgvector + keyword hybrid search, grounded answers); page `app/dashboard/sales/knowledge/` |
| Sales agent | `libs/sales/agent/` (policy, planner, scoring, tick `advanceSalesRun`, launch). Same supervised engine as the hiring agent (`libs/agent/`), run by the hiring worker |
| Schema / DB | `libs/schema.{js,ts}`, `libs/db.ts`, `drizzle/` |
| New: AI helpers | `libs/ai/` |
| New: hiring logic | `libs/hiring/` |
| New: interview logic | `libs/interview/` |
| New: supervised recruiter agent | `libs/agent/` (policy, runs, actions, worker tick); UI inside each job (`components/hiring/JobAgent.js`, `HiringAgentForm.js`, `AgentRunCard.js`) |
| New: job publishing (LinkedIn, Rozee.pk) | `libs/hiring/platform-content.js`, `libs/hiring/publishing.js`; panel `app/dashboard/recruiter/components/PublishPanel.js` |
| New: Indeed (sign-in window, diagnostics, debug recordings) | `libs/indeed-*.js`, `libs/platforms/indeed.js`, `app/api/indeed/**`, panel `app/dashboard/accounts/components/IndeedAccountsPanel.js`; not posted in the background (docs/ai-hiring/19 §5b): the posting engine (below) or Copy and open |
| New: posting engine (visible window, human-like typing, hands over at every check and decision; Indeed and Rozee.pk; has a practice site per platform, no account needed) | `libs/poster/**`, `services/poster-engine/`, `app/api/hiring/jobs/[jobId]/posting-runs/`, `app/api/hiring/posting-runs/`, panel `app/dashboard/recruiter/components/PostingEngine.js`, table `posting_runs` (docs/ai-hiring/19 §5f) |
| New: assisted posting (browser extension for Indeed and Rozee.pk) | `extensions/raasta-poster/`, `libs/hiring/posting-kit.js`, `libs/poster-bridge.js` (docs/ai-hiring/19 §5d) |
| New: interview engine (WS) | `services/interview-engine/`; conversation hygiene (echo, STT junk, "end the interview", refusals) in `libs/interview/{echo-guard,intent}.js`, `libs/interview/stt/clean.js`; interview length → question plan, follow-up budget, warnings in `libs/interview/time-plan.js`; English-only (Urdu detection) in `libs/interview/language.js` (docs/ai-hiring/09) |
| New: recording join and analysis (ffmpeg in the worker, voice metrics, camera behaviour) | `libs/interview/{analysis,media-tools,voice-metrics,behavior}.js`; needs `ffmpeg` on the worker's PATH (docs/ai-hiring/11) |
| New: Python AI engine | `services/ai-engine/` |
| New: background worker | `workers/hiring-worker.js` |
| New: setup guide (start / stop programs, guidance) | `libs/system/`, `components/system/`, `app/dashboard/recruiter/setup/` |
| New: worker run by the web server | `instrumentation.js`, `instrumentation-node.js`, `libs/system/worker-host.js` |
| New: speed (fast production mode, dev warm-up) | `scripts/serve.js`, `libs/system/dev-warmup.js`, `next.config.js` |
| New: candidate interview room (incl. in-browser camera tracking: `lib/behavior-{tracker,features}.js`) | `app/interview/[token]/` |
| New: recruiter Behaviour tab | `app/dashboard/recruiter/interviews/[interviewId]/components/BehaviorTab.js` |
| Talent Rediscovery (past applicants from the owner's other jobs who fit this job; card in the Screening step) | `libs/hiring/talent-pool.js`, `app/api/hiring/jobs/[jobId]/talent-pool/`, `components/hiring/TalentRediscovery.js` (docs/ai-hiring/24) |
| Public apply guards (per-address limit, `?src=` source, field caps) | `libs/hiring/apply-guard.js` |
| Demo test script (hiring pipeline, 7 stages; expected values are hand-derived, see the doc before changing a case) | `tests/demo/`, `docs/ai-hiring/22-demo-test-cases.md` |
| Design system (brand colours in the DaisyUI themes, logo, one nav config, shared page header, calm alerts/badges) | `tailwind.config.js`, `app/globals.css`, `components/brand/Logo.js`, `components/layout/{nav,Sidebar,TopBar,DashboardShell}.js`, `components/ui/PageHeader.js`; every dashboard page uses `DashboardShell` |
| Landing page | `app/page.js`, `components/{Header,Hero,FAQ,CTA,Footer}.js`, `components/landing/` |
| Feature docs | `docs/ai-hiring/` |
