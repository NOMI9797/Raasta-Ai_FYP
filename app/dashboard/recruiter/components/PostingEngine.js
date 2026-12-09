"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { AlertTriangle, CheckCircle2, Circle, ExternalLink, Hand, Image as ImageIcon, Loader2, Play, Square, Eye } from "lucide-react";
import { useDialog } from "@/components/ui/DialogProvider";
import { useServiceGuard } from "@/components/system/useServiceGuard";
import { CONTROL, CONTROL_OFF, CONTROL_ON } from "@/components/ui/dashboard";

// Calm notes: a soft tinted box, the icon in the tone's colour, the text in the normal colour
const NOTE_BASE = "flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm [&>svg]:mt-0.5 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0";
const NOTE = {
  info: `${NOTE_BASE} border-info/30 bg-info/10 [&>svg]:text-info`,
  warning: `${NOTE_BASE} border-warning/30 bg-warning/10 [&>svg]:text-warning`,
  success: `${NOTE_BASE} border-success/30 bg-success/10 [&>svg]:text-success`,
  neutral: `${NOTE_BASE} border-base-300 bg-base-200/50 [&>svg]:text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-300/20`,
};
const BTN = `${CONTROL} h-8 px-3 disabled:cursor-not-allowed disabled:opacity-50`;
const LINK = "inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline";
const PILL = "inline-flex h-auto items-center gap-1 whitespace-normal rounded-full px-2 py-0.5 text-left text-xs font-medium";

const POLL_MS = 1500;
const runsKey = (jobId, platform) => ["posting-runs", jobId, platform];

async function request(url, options) {
  const res = await fetch(url, { cache: "no-store", ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

const shotUrl = (run, step) => `/api/hiring/posting-runs/${run.id}/shots/${step.shot}`;

function FieldChips({ fields }) {
  const shown = (fields || []).filter((f) => f.state !== "skipped" || f.note);
  if (shown.length === 0) return null;
  return (
    <ul className="mt-1 flex flex-wrap gap-1">
      {shown.map((f) => (
        <li
          key={f.key}
          className={`${PILL} ${
            f.state === "verified"
              ? "bg-success/10 text-success"
              : f.state === "unverified"
                ? "bg-warning/15 text-warning"
                : "bg-base-200 text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300/40"
          }`}
          title={f.note || ""}
        >
          {f.state === "verified" && <CheckCircle2 className="h-3 w-3 shrink-0" />}
          {f.state === "unverified" && <AlertTriangle className="h-3 w-3 shrink-0" />}
          <span>
            {f.label}
            {f.note ? `: ${f.note}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

function StepIcon({ status }) {
  if (status === "done") return <CheckCircle2 className="h-4 w-4 text-success" aria-label="Done" />;
  if (status === "running") return <Loader2 className="h-4 w-4 animate-spin text-primary" aria-label="In progress" />;
  if (status === "needs_you") return <Hand className="h-4 w-4 text-warning" aria-label="Needs you" />;
  if (status === "failed") return <AlertTriangle className="h-4 w-4 text-error" aria-label="Failed" />;
  return <Circle className="h-4 w-4 text-base-content/30" aria-label="Waiting" />;
}

function Timeline({ run }) {
  const steps = run.steps.filter((s) => s.status !== "pending" || run.live);
  if (steps.length === 0) return null;
  return (
    <ol className="space-y-2" aria-label="Steps">
      {steps.map((step) => (
        <li key={step.id} className="flex gap-2">
          <span className="mt-0.5">
            <StepIcon status={step.status} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-sm ${step.status === "pending" ? "text-base-content/60" : "font-medium"}`}>{step.label}</span>
              {step.shot && (
                <a href={shotUrl(run, step)} target="_blank" rel="noopener noreferrer" className={LINK} aria-label={`Screenshot of ${step.label}`}>
                  <ImageIcon className="h-3 w-3" /> Screenshot
                </a>
              )}
            </div>
            <FieldChips fields={step.fields} />
          </div>
        </li>
      ))}
    </ol>
  );
}

function Banner({ run, onStartEngine }) {
  if (run.status === "queued") {
    return (
      <div className={run.waitingForEngine ? NOTE.warning : NOTE.info}>
        <Loader2 className="h-4 w-4 animate-spin" />
        <div className="flex-1">
          <p>{run.waitingForEngine ? "Waiting for the posting engine. It does not seem to be running." : "Waiting for the posting engine to pick this up."}</p>
          {run.waitingForEngine && (
            <button type="button" className={`${BTN} ${CONTROL_OFF} mt-2`} onClick={onStartEngine}>
              Start the posting engine
            </button>
          )}
        </div>
      </div>
    );
  }
  if (run.stale) {
    return (
      <div className={NOTE.warning}>
        <AlertTriangle />
        <p>The posting engine has stopped reporting. If the window is closed, this run ends by itself in a moment.</p>
      </div>
    );
  }
  if (run.status === "needs_you" || run.status === "awaiting_confirm") {
    const confirm = run.status === "awaiting_confirm";
    return (
      <div className={confirm ? NOTE.success : NOTE.warning} role="status">
        <Hand />
        <div>
          <p className="font-semibold">{confirm ? "Your turn: review and press Confirm" : "Needs you in the browser window"}</p>
          <p>{run.gate?.message}</p>
          <p className="text-xs text-base-content/70 mt-1">
            The window is open on the computer that runs Raasta-AI. If you cannot see it, look for it in the taskbar.
          </p>
        </div>
      </div>
    );
  }
  if (run.status === "running") {
    const current = run.steps.find((s) => s.status === "running");
    return (
      <div className={NOTE.info} role="status">
        <Loader2 className="h-4 w-4 animate-spin" />
        <p>{current ? `Filling in: ${current.label}.` : "Opening the window."} Watch it, or leave it be; it stops by itself when it needs you.</p>
      </div>
    );
  }
  return null;
}

function Result({ run, label, currentAccount }) {
  const message = run.outcome?.message;
  // A run that ended because Indeed had paused the account it was signed in to says nothing about another account
  if (run.outcome?.code === "account_paused" && currentAccount && run.accountId !== currentAccount.id) {
    return (
      <div className={NOTE.neutral}>
        <Hand />
        <div>
          <p className="font-semibold">An earlier run stopped on a different account</p>
          <p>
            {label} had paused {run.account ? run.account : "the account that run was using"}. That does not apply to {currentAccount.name}, which has not been
            tried since: Rehearse or Post will open its own window.
          </p>
        </div>
      </div>
    );
  }
  if (run.status === "published" && run.mode === "practice") {
    return (
      <div className={NOTE.success}>
        <CheckCircle2 />
        <div>
          <p className="font-semibold">Practice finished</p>
          {message && <p>{message}</p>}
        </div>
      </div>
    );
  }
  if (run.status === "published") {
    return (
      <div className={NOTE.success}>
        <CheckCircle2 />
        <div>
          <p className="font-semibold">Posted to {label}</p>
          {message && <p>{message}</p>}
          {run.outcome?.postUrl && (
            <a href={run.outcome.postUrl} target="_blank" rel="noopener noreferrer" className={LINK}>
              Open the job <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>
    );
  }
  if (run.status === "rehearsed") {
    return (
      <div className={NOTE.info}>
        <Eye />
        <div>
          <p className="font-semibold">Rehearsal finished</p>
          {message && <p>{message}</p>}
          <p className="text-xs text-base-content/70 mt-1">{label} may keep an unfinished draft of this job in your account. You can delete it there.</p>
        </div>
      </div>
    );
  }
  if (run.status === "failed" || run.status === "cancelled") {
    return (
      <div className={NOTE.warning}>
        <AlertTriangle />
        <div>
          <p className="font-semibold">{run.status === "cancelled" ? "The run was stopped" : "The run did not finish"}</p>
          {message && <p>{message}</p>}
        </div>
      </div>
    );
  }
  return null;
}

/**
 * The posting engine for one platform (Indeed or Rozee.pk): a visible browser window, on the computer that runs Raasta-AI, in which
 * the form is filled in like a person and the recruiter handles every check, sign-in and the final Confirm. This shows the
 * run live: what is being filled in, which fields were read back correctly, and when the window needs the person.
 * `onBeforeStart` saves unsaved edits to the post first; `onFinished(run)` lets the panel refresh when a run ends.
 */
export default function PostingEngine({ job, platform, text, over, onBeforeStart, onFinished }) {
  const queryClient = useQueryClient();
  const { confirm } = useDialog();
  const { ensure } = useServiceGuard();
  const [openings, setOpenings] = useState(1);
  const [starting, setStarting] = useState(null); // "practice" | "rehearsal" | "post"
  const [stopping, setStopping] = useState(false);
  const [details, setDetails] = useState(false);
  const key = runsKey(job.id, platform.id);

  const { data } = useQuery({
    queryKey: key,
    queryFn: () => request(`/api/hiring/jobs/${job.id}/posting-runs?platform=${platform.id}`),
    refetchInterval: (query) => (query.state.data?.runs?.[0]?.live ? POLL_MS : false),
    refetchOnWindowFocus: true,
    retry: false,
  });
  const run = data?.runs?.[0] || null;
  const live = Boolean(run?.live);

  // Tell the panel once when a run that was being watched ends (the job's history may have changed)
  const seen = useRef(null);
  useEffect(() => {
    if (!run) return;
    if (seen.current && seen.current.id === run.id && seen.current.live && !run.live) onFinished?.(run);
    seen.current = { id: run.id, live: run.live };
  }, [run, onFinished]);

  const blocked = !text.trim() ? "Write or generate the post first." : over ? `The post is over the ${platform.maxChars} character limit.` : null;
  // Indeed: the window signs in as the account that is switched on under Platforms, and a switched-off account is never used
  const accountProblem =
    platform.id !== "indeed" || platform.connection?.status === "connected"
      ? null
      : platform.connection?.status === "inactive"
        ? `Your ${platform.label} account is switched off. Switch it on under Platforms: the engine only uses an account that is switched on.`
        : `No ${platform.label} account is connected. Connect one under Platforms and switch it on.`;
  const liveBlocked = blocked || accountProblem;

  const start = async (mode) => {
    if (mode === "post") {
      const ok = await confirm({
        title: `Post to ${platform.label} with the posting engine?`,
        message: `A browser window opens on this computer and the post is typed into ${platform.label}'s form. You handle any check or sign-in and press ${platform.label}'s own Confirm button; nothing is submitted before that. ${platform.label}'s terms restrict automated use of its employer site, so use this on your own account and at your own risk.`,
        confirmText: "Open the window",
        tone: "warning",
      });
      if (!ok) return;
    }
    if (!(await ensure("posting"))) return;
    setStarting(mode);
    try {
      await onBeforeStart?.();
      const body = { platform: platform.id, mode, options: platform.id === "indeed" ? { openings } : {} };
      const result = await request(`/api/hiring/jobs/${job.id}/posting-runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      queryClient.setQueryData(key, (old) => ({ runs: [result.run, ...(old?.runs || [])].slice(0, 5) }));
      toast.success(
        mode === "post"
          ? "The window is opening"
          : mode === "practice"
            ? "Practice started: it uses a practice site, no account"
            : "Rehearsal started: nothing will be posted",
      );
    } catch (error) {
      toast.error(error.message || "Could not start");
    } finally {
      setStarting(null);
    }
  };

  const stop = async () => {
    setStopping(true);
    try {
      const result = await request(`/api/hiring/posting-runs/${run.id}/cancel`, { method: "POST" });
      queryClient.setQueryData(key, (old) => ({ runs: [result.run, ...(old?.runs || []).filter((r) => r.id !== run.id)] }));
    } catch (error) {
      toast.error(error.message || "Could not stop it");
    } finally {
      setStopping(false);
    }
  };

  const startEngine = async () => {
    await ensure("posting");
  };

  return (
    <div
      className="space-y-3 rounded-xl border border-base-300 bg-base-200/40 p-4 [[data-theme=reachly-dark]_&]:bg-base-300/20"
      aria-label={`${platform.label} posting engine`}
    >
      <div>
        <h4 className="flex items-center gap-2 text-sm font-bold tracking-tight">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/[0.08] text-primary">
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          Post with the posting engine
        </h4>
        <p className="mt-1 text-xs text-base-content/70">
          A browser window opens on this computer and the post is typed into {platform.label}&apos;s form like a person would. It stops and waits for you at
          every check, sign-in and decision, and never presses {platform.label}&apos;s final Confirm button: that is yours. <strong>Practice</strong> does all
          of it on a practice site, with no account involved.
        </p>
      </div>

      {platform.id === "indeed" &&
        (accountProblem ? (
          <p className="text-xs text-warning">
            {accountProblem}{" "}
            <Link href="/dashboard/platforms" className="font-semibold text-primary hover:underline">
              Open Platforms
            </Link>
          </p>
        ) : (
          <p className="text-xs text-base-content/70">
            Signs in as <strong>{platform.connection.accountName}</strong>, the account switched on under Platforms. The first time, sign in in the window
            yourself; it is remembered for this account.
          </p>
        ))}

      {run && live && <Banner run={run} onStartEngine={startEngine} />}
      {run && !live && (
        <Result
          run={run}
          label={platform.label}
          currentAccount={
            platform.id === "indeed" && platform.connection?.status === "connected"
              ? { id: platform.connection.accountId, name: platform.connection.accountName }
              : null
          }
        />
      )}

      {!live && (
        <div className="flex flex-wrap items-end gap-2">
          {platform.id === "indeed" && (
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-base-content/70">People to hire</span>
              <input
                type="number"
                min={1}
                max={50}
                className="h-8 w-24 rounded-lg border border-base-300 bg-base-100 px-3 text-sm outline-none transition-colors focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200"
                value={openings}
                onChange={(e) => setOpenings(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                aria-label="People to hire"
              />
            </label>
          )}
          <button
            type="button"
            className={`${BTN} ${CONTROL_OFF}`}
            onClick={() => start("practice")}
            disabled={Boolean(starting) || Boolean(blocked)}
            title={blocked || "Runs the whole thing on a practice site that stands in for the platform: no account, no network, nothing recorded"}
          >
            {starting === "practice" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Practice (no account)
          </button>
          <button
            type="button"
            className={`${BTN} ${CONTROL_OFF}`}
            onClick={() => start("rehearsal")}
            disabled={Boolean(starting) || Boolean(liveBlocked)}
            title={
              liveBlocked ||
              `Fills in every step and checks it, then stops before ${platform.id === "rozee" ? "Publish Job" : "the final Confirm"}. Nothing is posted.`
            }
          >
            {starting === "rehearsal" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />} Rehearse (posts nothing)
          </button>
          <button
            type="button"
            className={`${BTN} ${CONTROL_ON}`}
            onClick={() => start("post")}
            disabled={Boolean(starting) || Boolean(liveBlocked)}
            title={liveBlocked || `Opens the window; you press ${platform.label}'s ${platform.id === "rozee" ? "Publish Job" : "Confirm"} yourself`}
          >
            {starting === "post" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Post with the engine
          </button>
        </div>
      )}
      {!live && blocked && <p className="text-xs text-base-content/70">{blocked}</p>}

      {live && (
        <button type="button" className={`${BTN} ${CONTROL_OFF}`} onClick={stop} disabled={stopping || run.cancelRequested}>
          {stopping ? <Loader2 className="h-4 w-4 animate-spin" /> : <Square className="h-4 w-4" />} {run.cancelRequested ? "Stopping..." : "Stop"}
        </button>
      )}

      {run && (live || details) && <Timeline run={run} />}
      {run && !live && run.steps.length > 0 && (
        <button type="button" className={LINK} onClick={() => setDetails((v) => !v)}>
          {details ? "Hide the steps" : "Show what it did"}
        </button>
      )}
    </div>
  );
}
