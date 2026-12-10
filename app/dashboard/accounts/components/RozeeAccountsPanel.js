"use client";

import { useState } from "react";
import { useDialog } from "@/components/ui/DialogProvider";
import { Eye, EyeOff, Settings, Shield, PlugZap, Trash2 } from "lucide-react";
import { useRozeeAccounts } from "../hooks";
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
  Note,
  PanelToast,
  ScreenshotViewer,
  UsageBar,
} from "./AccountsFrame";

/**
 * Rozee.pk accounts panel — mirrors the LinkedIn accounts UI but talks to
 * the /api/rozee/* tree via useRozeeAccounts.
 */
export default function RozeeAccountsPanel() {
  const { confirm } = useDialog();
  const {
    accounts,
    loading,
    connectAccount,
    toggleAccountStatus,
    deleteAccount,
    testAccountSession,
    updateDailyLimit,
    isConnecting,
    isTesting,
    isUpdatingLimit,
  } = useRozeeAccounts();

  const [showModal, setShowModal] = useState(false);
  const [credentials, setCredentials] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [toast, setToast] = useState({ show: false, message: "", type: "success" });
  const [debugScreenshots, setDebugScreenshots] = useState([]);
  const [showDebugModal, setShowDebugModal] = useState(false);
  const [debugIdx, setDebugIdx] = useState(0);

  const [showLimitModal, setShowLimitModal] = useState(false);
  const [accountForLimit, setAccountForLimit] = useState(null);
  const [tempLimit, setTempLimit] = useState(20);

  const showToast = (message, type = "success", duration = 4000) => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast({ show: false, message: "", type: "success" }), duration);
  };

  const handleConnect = async () => {
    if (isConnecting) return;
    if (!credentials.email || !credentials.password) {
      showToast("Please enter both email and password", "error");
      return;
    }
    try {
      const result = await connectAccount(credentials.email, credentials.password);
      setShowModal(false);
      setCredentials({ email: "", password: "" });
      showToast("Rozee account connected successfully!", "success");
      if (result.debugScreenshots?.length) {
        setDebugScreenshots(result.debugScreenshots);
        setDebugIdx(0);
        setShowDebugModal(true);
      }
    } catch (error) {
      let msg = error.message || "Failed to connect Rozee account";
      if (error.errorCode === "INVALID_CREDENTIALS") msg = "Invalid email or password.";
      else if (error.errorCode === "2FA_NOT_SUPPORTED") msg = "OTP/2FA verification is not supported on this account.";
      showToast(msg, "error");
      if (error.debugScreenshots?.length) {
        setDebugScreenshots(error.debugScreenshots);
        setDebugIdx(0);
        setShowDebugModal(true);
      }
    }
  };

  const handleToggle = async (accountId, isActive) => {
    try {
      await toggleAccountStatus(accountId, isActive);
    } catch (error) {
      showToast(error.message || "Failed to update Rozee account status", "error");
    }
  };

  const handleDelete = async (accountId) => {
    const ok = await confirm({
      title: "Disconnect this Rozee account?",
      message: "The saved session is removed from Raasta-AI. You can connect the account again later.",
      confirmText: "Disconnect",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await deleteAccount(accountId);
      showToast("Rozee account disconnected", "success");
    } catch (error) {
      showToast(error.message || "Failed to delete Rozee account", "error");
    }
  };

  const handleTest = async (accountId) => {
    try {
      const result = await testAccountSession(accountId);
      if (result.isValid) showToast("Rozee session is valid!", "success");
      else showToast(`Session invalid: ${result.reason}`, "error");
    } catch (error) {
      showToast(error.message || "Failed to test Rozee session", "error");
    }
  };

  const openLimitModal = (account) => {
    setAccountForLimit(account);
    setTempLimit(Math.min(account.dailyLimit || 20, 30));
    setShowLimitModal(true);
  };

  const saveLimit = async () => {
    if (!accountForLimit) return;
    try {
      await updateDailyLimit(accountForLimit.dbId || accountForLimit.id, tempLimit);
      showToast(`Daily apply limit updated to ${tempLimit}`, "success");
      setShowLimitModal(false);
      setAccountForLimit(null);
    } catch (error) {
      showToast(error.message || "Failed to update daily limit", "error");
    }
  };

  const ROW = "grid grid-cols-1 items-center gap-3 px-5 py-3.5 md:grid-cols-[minmax(0,1.5fr)_8rem_minmax(0,1.4fr)_5rem] md:gap-6";

  return (
    <div>
      <AccountsFrame
        platform="rozee"
        title="Rozee.pk accounts"
        count={loading ? undefined : accounts.length}
        onAdd={() => setShowModal(true)}
        addLabel="Add Rozee account"
      >
        {loading ? (
          <AccountsLoading text="Loading Rozee accounts..." />
        ) : accounts.length === 0 ? (
          <AccountsEmpty title="No Rozee accounts yet" text="Connect a Rozee.pk account to enable scraping & messaging." onAdd={() => setShowModal(true)} addLabel="Add Rozee account" />
        ) : (
          <>
            <div className={`${ROW} hidden border-b border-base-300 bg-base-200/30 !py-2.5 text-xs font-bold text-base-content/70 md:grid [[data-theme=reachly-dark]_&]:bg-base-300/10`}>
              <span>Account</span>
              <span>Status</span>
              <span>Today</span>
              <span className="text-right">Actions</span>
            </div>
            <ul className="divide-y divide-base-300">
              {accounts.map((account) => (
                <li key={account.id} className={`${ROW} transition-colors hover:bg-base-200/40 [[data-theme=reachly-dark]_&]:hover:bg-base-300/20`}>
                  <div className="flex min-w-0 items-center gap-3">
                    <AccountAvatar id="rozee" text={(account.name || account.email).split(" ").map((n) => n[0]).slice(0, 2).join("")} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{account.name || account.email}</p>
                      <p className="truncate text-xs text-base-content/55">Added {account.addedDate}</p>
                    </div>
                  </div>
                  <ActiveSwitch checked={account.isActive || false} onChange={(e) => handleToggle(account.id, e.target.checked)} label={`Use ${account.name || account.email}`} />
                  <div className="flex items-center gap-2">
                    <div className="flex-1 space-y-1.5">
                      <UsageBar label="Applies" used={account.dailyInvitesSent} limit={account.dailyLimit} />
                      <UsageBar label="Messages" used={account.dailyMessagesSent} limit={account.dailyMessageLimit} />
                    </div>
                    <button className={ICON_BTN} onClick={() => openLimitModal(account)} title="Daily limits" aria-label="Configure the daily limits">
                      <Settings className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex justify-end gap-1.5">
                    {account.isActive && (
                      <button className={ICON_BTN} title="Test session validity" aria-label="Test session" onClick={() => handleTest(account.id)} disabled={isTesting}>
                        {isTesting ? <span className="loading loading-spinner loading-xs" /> : <PlugZap className="h-3.5 w-3.5" />}
                      </button>
                    )}
                    <button className={ICON_BTN_DANGER} title="Disconnect" aria-label="Disconnect" onClick={() => handleDelete(account.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </AccountsFrame>

      {showModal && (
        <Dialog
          platform="rozee"
          title="Connect Rozee account"
          onClose={() => setShowModal(false)}
          closeDisabled={isConnecting}
          footer={
            <>
              <button className={`${BTN} ${CONTROL_OFF}`} onClick={() => setShowModal(false)} disabled={isConnecting}>Cancel</button>
              <button className={`${BTN} ${CONTROL_ON}`} onClick={handleConnect} disabled={isConnecting}>
                {isConnecting ? <><span className="loading loading-spinner loading-xs" /> Connecting...</> : "Connect Rozee"}
              </button>
            </>
          }
        >
          <div>
            <label className={LABEL} htmlFor="rozee-email">Rozee Email</label>
            <input id="rozee-email" type="email" value={credentials.email} onChange={(e) => setCredentials((p) => ({ ...p, email: e.target.value }))} placeholder="Enter your Rozee.pk email" className={FIELD} disabled={isConnecting} />
          </div>
          <div>
            <label className={LABEL} htmlFor="rozee-password">Rozee Password</label>
            <div className="relative">
              <input id="rozee-password" type={showPassword ? "text" : "password"} value={credentials.password} onChange={(e) => setCredentials((p) => ({ ...p, password: e.target.value }))} placeholder="Enter your Rozee.pk password" className={`${FIELD} pr-10`} disabled={isConnecting} />
              <button type="button" onClick={() => setShowPassword((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-base-content/50 hover:text-base-content" aria-label={showPassword ? "Hide password" : "Show password"}>
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <Note icon={Shield}>
            <span className="font-semibold text-success">Secure Browser Login.</span> Credentials are used only for the initial Playwright login; only cookies + storage are persisted for session reuse.
          </Note>
        </Dialog>
      )}

      {showLimitModal && accountForLimit && (
        <Dialog
          title="Daily Apply Limit"
          subtitle={accountForLimit.email}
          onClose={() => setShowLimitModal(false)}
          closeDisabled={isUpdatingLimit}
          footer={
            <>
              <button className={`${BTN} ${CONTROL_OFF}`} onClick={() => setShowLimitModal(false)} disabled={isUpdatingLimit}>Cancel</button>
              <button className={`${BTN} ${CONTROL_ON}`} onClick={saveLimit} disabled={isUpdatingLimit}>{isUpdatingLimit ? "Saving..." : "Save"}</button>
            </>
          }
        >
          <input
            type="number"
            min="1"
            max="30"
            value={tempLimit}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10);
              if (!isNaN(v)) setTempLimit(Math.max(1, Math.min(30, v)));
            }}
            className={`${FIELD} h-12 text-center text-2xl font-bold tabular-nums`}
            disabled={isUpdatingLimit}
            aria-label="Applies per day"
          />
        </Dialog>
      )}

      {showDebugModal && debugScreenshots.length > 0 && (
        <ScreenshotViewer
          title="Rozee Debug Screenshots"
          shots={debugScreenshots}
          index={debugIdx}
          setIndex={setDebugIdx}
          onClose={() => setShowDebugModal(false)}
          showUrl
          fallback={(shot) => `No screenshot available — ${shot?.error}`}
        />
      )}

      <PanelToast toast={toast} onClose={() => setToast({ show: false, message: "", type: "success" })} />
    </div>
  );
}
