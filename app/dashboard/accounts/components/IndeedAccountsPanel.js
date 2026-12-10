"use client";

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useDialog } from "@/components/ui/DialogProvider";
import { Bug, ExternalLink, Info, Loader2, Shield, PlugZap, Trash2 } from "lucide-react";
import { useIndeedAccounts } from "../hooks";
import {
  AccountAvatar,
  AccountsEmpty,
  AccountsFrame,
  AccountsLoading,
  ActiveSwitch,
  BTN,
  CONTROL_OFF,
  CONTROL_ON,
  Dialog,
  FIELD,
  ICON_BTN,
  ICON_BTN_DANGER,
  LABEL,
  MUTED_PILL,
  Note,
  PILL,
} from "./AccountsFrame";

function minutesLeft(waitsUntil) {
  return Math.max(1, Math.ceil((new Date(waitsUntil).getTime() - Date.now()) / 60000));
}

const OUTCOME_BADGE = { reached_post_page: "bg-success/10 text-success", error: "bg-error/10 text-error" };

// What a diagnostic saw: the outcome, a screenshot viewer for the pages it visited, and any errors on those pages
function DiagnosisResult({ diagnosis, index, onIndex, onClose }) {
  const shots = diagnosis.steps.filter((step) => step.dataUri);
  const at = Math.min(index, Math.max(0, shots.length - 1));
  const shot = shots[at];

  return (
    <Dialog
      platform="indeed"
      title="Indeed diagnostic"
      onClose={onClose}
      wide
      footer={
        shot ? (
          <>
            <button className={`${BTN} ${CONTROL_OFF} mr-auto`} disabled={at === 0} onClick={() => onIndex(at - 1)}>Prev</button>
            <button className={`${BTN} ${CONTROL_OFF}`} disabled={at >= shots.length - 1} onClick={() => onIndex(at + 1)}>Next</button>
          </>
        ) : null
      }
    >
      <div className="space-y-1">
        <p className="text-sm">
          <span className={`${PILL} mr-2 capitalize ${OUTCOME_BADGE[diagnosis.outcome] || "bg-warning/10 text-warning"}`}>{diagnosis.outcome.replace(/_/g, " ")}</span>
          {diagnosis.message}
        </p>
        <p className="text-xs text-base-content/50">Saved on the server in <code>{diagnosis.location}</code></p>
      </div>

      {shot ? (
        <>
          <div className="space-y-0.5 text-sm">
            <p className="font-semibold capitalize">{shot.name.replace(/-/g, " ")} ({at + 1} / {shots.length})</p>
            <p className="truncate font-mono text-xs text-base-content/60">{shot.url}</p>
            {shot.title && <p className="truncate text-xs text-base-content/60">{shot.title}</p>}
            {shot.summary && <p className="text-xs text-base-content/60">{shot.summary.buttons} buttons, {shot.summary.links} links, {shot.summary.fields} fields on the page</p>}
          </div>
          <div className="flex items-center justify-center overflow-hidden rounded-xl border border-base-300 bg-base-200 [[data-theme=reachly-dark]_&]:bg-base-300/30">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shot.dataUri} alt={shot.name} className="w-full object-contain" />
          </div>
        </>
      ) : (
        <p className="text-sm text-base-content/60">No screenshot was taken.</p>
      )}

      <div className="space-y-1 text-xs">
        <p className="text-sm font-semibold">Steps</p>
        <ol className="space-y-0.5">
          {diagnosis.steps.map((step) => (
            <li key={step.index}>
              {step.index}. <span className="font-medium">{step.name}</span>
              {step.note ? ` · ${step.note}` : ""}
              {step.error ? <span className="text-error"> · {step.error}</span> : null}
            </li>
          ))}
        </ol>
        {(diagnosis.failedRequests.length > 0 || diagnosis.pageErrors.length > 0) && (
          <div className="pt-2">
            <p className="text-sm font-semibold">Errors seen on the page</p>
            <ul className="space-y-0.5 font-mono">
              {diagnosis.failedRequests.slice(0, 8).map((r, i) => <li key={`r${i}`}>{r.status || "failed"} {r.method} {r.url}</li>)}
              {diagnosis.pageErrors.slice(0, 5).map((e, i) => <li key={`e${i}`}>{e}</li>)}
            </ul>
          </div>
        )}
      </div>
    </Dialog>
  );
}

/**
 * Indeed accounts panel. Indeed signs people in with an emailed code, Google or Apple, so there is no password
 * form here: "Connect" opens a real browser window on Indeed (on the machine that runs Raasta-AI), the person
 * signs in there, and only the resulting session is stored.
 */
export default function IndeedAccountsPanel() {
  const { confirm } = useDialog();
  const {
    accounts,
    loading,
    connectAttempt,
    startConnect,
    cancelConnect,
    toggleAccountStatus,
    deleteAccount,
    testAccountSession,
    runDiagnostic,
    debugInfo,
    isStarting,
    isCancelling,
    isTesting,
    isDiagnosing,
  } = useIndeedAccounts();

  const [showModal, setShowModal] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [diagnoseTarget, setDiagnoseTarget] = useState(null); // the account the options dialog is for
  const [showWindow, setShowWindow] = useState(false);
  const [diagnosis, setDiagnosis] = useState(null); // result of the last diagnostic
  const [shotIndex, setShotIndex] = useState(0);

  const waiting = connectAttempt.status === "waiting";

  // Tell the person how the sign-in window ended, once, when it ends
  const previous = useRef(connectAttempt.status);
  useEffect(() => {
    const before = previous.current;
    previous.current = connectAttempt.status;
    if (before !== "waiting" || connectAttempt.status === "waiting") return;
    if (connectAttempt.status === "connected") {
      toast.success("Indeed account connected");
      setShowModal(false);
      setEmail("");
    } else {
      toast.error(connectAttempt.message || "Indeed sign-in did not finish");
    }
  }, [connectAttempt.status, connectAttempt.message]);

  const openWindow = async () => {
    setError("");
    try {
      await startConnect(email);
    } catch (err) {
      setError(err.message || "Could not open the Indeed sign-in window");
    }
  };

  const handleToggle = async (accountId, isActive) => {
    try {
      await toggleAccountStatus(accountId, isActive);
    } catch (err) {
      toast.error(err.message || "Failed to update Indeed account status");
    }
  };

  const handleDelete = async (accountId) => {
    const ok = await confirm({
      title: "Disconnect this Indeed account?",
      message: "The saved session is removed from Raasta-AI. You can connect the account again later.",
      confirmText: "Disconnect",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await deleteAccount(accountId);
      toast.success("Indeed account disconnected");
    } catch (err) {
      toast.error(err.message || "Failed to disconnect Indeed account");
    }
  };

  const handleTest = async (accountId) => {
    try {
      const result = await testAccountSession(accountId);
      if (result.isValid) toast.success("Indeed session is valid");
      else toast.error(result.challenge ? "Indeed is asking for a verification check. Open Indeed yourself to confirm it, then reconnect." : `Session invalid: ${result.reason}`);
    } catch (err) {
      toast.error(err.message || "Failed to test Indeed session");
    }
  };

  const handleDiagnose = async () => {
    const account = diagnoseTarget;
    try {
      const result = await runDiagnostic(account.id, showWindow);
      setDiagnoseTarget(null);
      setDiagnosis(result);
      setShotIndex(0);
    } catch (err) {
      setDiagnoseTarget(null);
      toast.error(err.message || "The diagnostic could not run");
    }
  };

  const closeModal = () => {
    if (!waiting) setShowModal(false);
  };

  const ROW = "grid grid-cols-1 items-center gap-3 px-5 py-3.5 md:grid-cols-[minmax(0,2fr)_8rem_7.5rem] md:gap-6";
  const openAdd = () => setShowModal(true);

  return (
    <div>
      <AccountsFrame
        platform="indeed"
        title="Indeed accounts"
        count={loading ? undefined : accounts.length}
        onAdd={openAdd}
        addLabel="Add Indeed account"
        below={
          <div className="border-t border-base-300">
            <div className="flex flex-wrap items-center gap-2 bg-base-200/30 px-5 py-2.5 [[data-theme=reachly-dark]_&]:bg-base-300/10">
              <h3
                className="text-xs font-bold uppercase tracking-wide text-base-content/55"
                title="Use the bug button on an account to see what the automation sees on Indeed. Posting attempts are recorded the same way when INDEED_DEBUG=true is set. Recordings are saved in debug-indeed/ on the server."
              >
                Debug recordings
              </h3>
              <span className={`${PILL} ${debugInfo.publishDebugging ? "bg-success/10 text-success" : "bg-base-200 text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-300"}`}>
                Publish debugging {debugInfo.publishDebugging ? "on" : "off"}
              </span>
              <code className="ml-auto text-[11px] text-base-content/50">debug-indeed/</code>
            </div>
            {debugInfo.runs.length > 0 ? (
              <ul className="divide-y divide-base-300 border-t border-base-300 text-xs">
                {debugInfo.runs.map((run) => (
                  <li key={run.runId} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5">
                    <span className={MUTED_PILL}>{run.label || "run"}</span>
                    <span className="font-semibold">{run.outcome || "no result"}</span>
                    <span className="text-base-content/50">{run.steps} step{run.steps === 1 ? "" : "s"}</span>
                    <code className="ml-auto truncate text-base-content/50">{run.location}</code>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border-t border-base-300 px-5 py-3 text-xs text-base-content/50">No recordings yet.</p>
            )}
          </div>
        }
      >
        <p className="flex items-start gap-2 border-b border-info/20 bg-info/[0.06] px-5 py-2.5 text-xs text-base-content/75">
          <Info className="mt-px h-3.5 w-3.5 shrink-0 text-info" aria-hidden="true" />
          <span>
            Posting (the <strong>posting engine</strong> or <strong>Copy and open</strong>) and searching Indeed for leads need no account here; a connected account is used by Diagnose.
          </span>
        </p>
        {loading ? (
          <AccountsLoading text="Loading Indeed accounts..." />
        ) : accounts.length === 0 ? (
          <AccountsEmpty title="No Indeed accounts yet" text="Connect an Indeed employer account to post jobs from Raasta-AI." onAdd={openAdd} addLabel="Add Indeed account" />
        ) : (
          <>
            <div className={`${ROW} hidden border-b border-base-300 bg-base-200/30 !py-2.5 text-xs font-bold text-base-content/70 md:grid [[data-theme=reachly-dark]_&]:bg-base-300/10`}>
              <span>Account</span>
              <span>Status</span>
              <span className="text-right">Actions</span>
            </div>
            <ul className="divide-y divide-base-300">
              {accounts.map((account) => (
                <li key={account.id} className={`${ROW} transition-colors hover:bg-base-200/40 [[data-theme=reachly-dark]_&]:hover:bg-base-300/20`}>
                  <div className="flex min-w-0 items-center gap-3">
                    <AccountAvatar id="indeed" text={(account.name || account.email).slice(0, 2).toUpperCase()} />
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 truncate text-sm font-semibold">
                        <span className="truncate">{account.name || account.email}</span>
                        {!account.own && <span className={MUTED_PILL}>Team</span>}
                      </p>
                      <p className="truncate text-xs text-base-content/55">Added {account.addedDate}</p>
                    </div>
                  </div>
                  <ActiveSwitch
                    checked={account.isActive || false}
                    disabled={!account.own}
                    onChange={(e) => handleToggle(account.id, e.target.checked)}
                    label={`Switch ${account.name || account.email} ${account.isActive ? "off" : "on"}`}
                  />
                  <div className="flex justify-end gap-1.5">
                    {account.own && account.isActive && (
                      <button className={ICON_BTN} title="Test session validity" aria-label="Test session" onClick={() => handleTest(account.id)} disabled={isTesting}>
                        {isTesting ? <span className="loading loading-spinner loading-xs" /> : <PlugZap className="h-3.5 w-3.5" />}
                      </button>
                    )}
                    {account.own && (
                      <button className={ICON_BTN} title="Diagnose: see what the automation sees" aria-label="Diagnose" onClick={() => setDiagnoseTarget(account)}>
                        <Bug className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {account.own && (
                      <button className={ICON_BTN_DANGER} title="Disconnect" aria-label="Disconnect" onClick={() => handleDelete(account.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </AccountsFrame>

      {diagnoseTarget && (
        <Dialog
          platform="indeed"
          title="Diagnose Indeed"
          subtitle={diagnoseTarget.name || diagnoseTarget.email}
          onClose={() => setDiagnoseTarget(null)}
          closeDisabled={isDiagnosing}
          footer={
            <>
              {isDiagnosing && <span className="mr-auto text-xs text-base-content/50">This takes up to a minute.</span>}
              <button className={`${BTN} ${CONTROL_OFF}`} onClick={() => setDiagnoseTarget(null)} disabled={isDiagnosing}>Cancel</button>
              <button className={`${BTN} ${CONTROL_ON}`} onClick={handleDiagnose} disabled={isDiagnosing}>
                {isDiagnosing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bug className="h-3.5 w-3.5" />}
                {isDiagnosing ? "Visiting Indeed..." : "Run diagnostic"}
              </button>
            </>
          }
        >
          <p className="text-sm leading-relaxed">
            Opens the employer area as <strong>{diagnoseTarget.name || diagnoseTarget.email}</strong> with the saved session, follows
            &ldquo;Post a job&rdquo; and takes screenshots and notes of the page. It <strong>never fills in or submits</strong> anything.
            It looks like one person opening the dashboard, and it stops at once at a sign-in page or a verification check.
          </p>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-base-300 px-3.5 py-3 text-sm">
            <input type="checkbox" className="checkbox checkbox-primary checkbox-sm mt-0.5" checked={showWindow} onChange={(e) => setShowWindow(e.target.checked)} disabled={isDiagnosing} />
            <span>
              Show the browser window while it runs <span className="text-base-content/50">(opens on the computer that runs Raasta-AI)</span>
            </span>
          </label>
          <p className="text-xs leading-relaxed text-base-content/60">
            If Indeed shows a verification check, a hidden run stops there. With the window shown, the diagnostic waits (up to 3 minutes) for
            <strong> you</strong> to clear the check yourself and then carries on. It never clicks the check for you.
          </p>
        </Dialog>
      )}

      {diagnosis && <DiagnosisResult diagnosis={diagnosis} index={shotIndex} onIndex={setShotIndex} onClose={() => setDiagnosis(null)} />}

      {(showModal || waiting) && (
        <Dialog
          platform="indeed"
          title="Connect Indeed account"
          onClose={closeModal}
          closeDisabled={waiting}
          footer={
            waiting ? (
              <button className={`${BTN} ${CONTROL_OFF} w-full justify-center`} onClick={() => cancelConnect()} disabled={isCancelling}>
                {isCancelling ? <span className="loading loading-spinner loading-xs" /> : "Cancel and close the window"}
              </button>
            ) : (
              <>
                <button className={`${BTN} ${CONTROL_OFF}`} onClick={closeModal} disabled={isStarting}>Cancel</button>
                <button className={`${BTN} ${CONTROL_ON}`} onClick={openWindow} disabled={isStarting || !email.trim()}>
                  {isStarting ? <span className="loading loading-spinner loading-xs" /> : null}
                  Open Indeed sign-in
                </button>
              </>
            )
          }
        >
          {waiting ? (
            <div className="flex items-start gap-3">
              <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-primary" />
              <div className="space-y-1 text-sm">
                <p className="font-semibold">Waiting for you to sign in</p>
                <p className="text-base-content/70">
                  A browser window opened on Indeed. Sign in there with your employer account (email code, Google or Apple).
                  This page continues by itself when you reach the employer dashboard.
                </p>
                <p className="text-xs text-base-content/50">
                  {connectAttempt.email} · waits up to {minutesLeft(connectAttempt.waitsUntil)} more minute{minutesLeft(connectAttempt.waitsUntil) === 1 ? "" : "s"}
                </p>
              </div>
            </div>
          ) : (
            <>
              <div>
                <label className={LABEL} htmlFor="indeed-email">Indeed email</label>
                <input id="indeed-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="The email you sign in to Indeed with" className={FIELD} disabled={isStarting} />
                <p className="mt-1 text-[11px] text-base-content/50">Only used to name the account here. You type your sign-in details into Indeed itself.</p>
              </div>
              <Note icon={Shield}>
                <span className="font-semibold text-success">You sign in yourself.</span> A real browser window opens on Indeed. No password or code passes through Raasta-AI; only the signed-in session is stored.
                The window opens on the computer that runs Raasta-AI.
              </Note>
              <p className="flex items-start gap-1.5 text-xs text-base-content/60">
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Needs an Indeed employer account (employers.indeed.com) with your company set up.
              </p>
              {error && <div role="alert" className="rounded-xl border border-error/30 bg-error/[0.06] px-3.5 py-2.5 text-sm text-error">{error}</div>}
            </>
          )}
        </Dialog>
      )}
    </div>
  );
}
