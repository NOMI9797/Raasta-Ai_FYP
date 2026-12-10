"use client";

import { useState } from "react";
import { useDialog } from "@/components/ui/DialogProvider";
import Image from "next/image";
import { Eye, EyeOff, Minus, Plus, Settings, Shield, PlugZap, Trash2 } from "lucide-react";
import { useLinkedInAccounts } from "@/app/dashboard/accounts/hooks";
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
} from "@/app/dashboard/accounts/components/AccountsFrame";

export default function LinkedInAccountsPanel() {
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
  } = useLinkedInAccounts();

  const [showModal, setShowModal] = useState(false);
  const [credentials, setCredentials] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [toast, setToast] = useState({ show: false, message: "", type: "success" });
  const [debugScreenshots, setDebugScreenshots] = useState([]);
  const [showDebugModal, setShowDebugModal] = useState(false);
  const [debugIdx, setDebugIdx] = useState(0);

  const [showLimitModal, setShowLimitModal] = useState(false);
  const [accountForLimit, setAccountForLimit] = useState(null);
  const [tempLimit, setTempLimit] = useState(30);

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
      showToast("LinkedIn account connected!", "success");
      if (result?.debugScreenshots?.length) {
        setDebugScreenshots(result.debugScreenshots);
        setDebugIdx(0);
        setShowDebugModal(true);
      }
    } catch (error) {
      let msg = error.message || "Failed to connect LinkedIn account";
      if (error.message?.includes("INVALID_CREDENTIALS")) msg = "Invalid email or password.";
      else if (error.message?.includes("2FA_NOT_SUPPORTED")) msg = "2FA is enabled — disable it and retry.";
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
      showToast(error.message || "Failed to update account status", "error");
    }
  };

  const handleDelete = async (accountId) => {
    const ok = await confirm({
      title: "Disconnect this LinkedIn account?",
      message: "The saved session is removed from Raasta-AI. You can connect the account again later.",
      confirmText: "Disconnect",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await deleteAccount(accountId);
      showToast("Account disconnected", "success");
    } catch (error) {
      showToast(error.message || "Failed to disconnect", "error");
    }
  };

  const handleTest = async (accountId) => {
    try {
      const result = await testAccountSession(accountId);
      if (result.isValid) showToast("Session is valid!", "success");
      else showToast(`Session invalid: ${result.reason}`, "error");
    } catch (error) {
      showToast(error.message || "Failed to test session", "error");
    }
  };

  const openLimitModal = (account) => {
    setAccountForLimit(account);
    setTempLimit(Math.min(account.dailyLimit || 30, 30));
    setShowLimitModal(true);
  };

  const saveLimit = async () => {
    if (!accountForLimit) return;
    try {
      await updateDailyLimit(accountForLimit.id, tempLimit);
      showToast(`Daily limit updated to ${tempLimit}`, "success");
      setShowLimitModal(false);
      setAccountForLimit(null);
    } catch (error) {
      showToast(error.message || "Failed to update daily limit", "error");
    }
  };

  const ROW = "grid grid-cols-1 items-center gap-3 px-5 py-3.5 md:grid-cols-[minmax(0,1.6fr)_8rem_minmax(0,1.2fr)_5rem] md:gap-6";

  return (
    <div>
      <AccountsFrame
        platform="linkedin"
        title="LinkedIn accounts"
        count={loading ? undefined : accounts.length}
        onAdd={() => setShowModal(true)}
        addLabel="Add LinkedIn account"
      >
        {loading ? (
          <AccountsLoading text="Loading LinkedIn accounts…" />
        ) : accounts.length === 0 ? (
          <AccountsEmpty title="No LinkedIn accounts connected yet" onAdd={() => setShowModal(true)} addLabel="Connect first account" />
        ) : (
          <>
            <div className={`${ROW} hidden border-b border-base-300 bg-base-200/30 !py-2.5 text-xs font-bold text-base-content/70 md:grid [[data-theme=reachly-dark]_&]:bg-base-300/10`}>
              <span>Account</span>
              <span>Status</span>
              <span>Invites today</span>
              <span className="text-right">Actions</span>
            </div>
            <ul className="divide-y divide-base-300">
              {accounts.map((account) => (
                <li key={account.id} className={`${ROW} transition-colors hover:bg-base-200/40 [[data-theme=reachly-dark]_&]:hover:bg-base-300/20`}>
                  <div className="flex min-w-0 items-center gap-3">
                    {account.profileImageUrl ? (
                      <Image src={account.profileImageUrl} alt={account.name} width={36} height={36} className="h-9 w-9 shrink-0 rounded-full object-cover" />
                    ) : (
                      <AccountAvatar id="linkedin" text={account.name?.split(" ").map((n) => n[0]).join("") ?? "?"} />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{account.name}</p>
                      <p className="truncate text-xs text-base-content/60">{account.email}</p>
                    </div>
                  </div>
                  <ActiveSwitch checked={account.isActive || false} onChange={(e) => handleToggle(account.id, e.target.checked)} label={`Use ${account.name || account.email}`} />
                  <div className="flex items-center gap-2">
                    <div className="flex-1"><UsageBar used={account.dailyInvitesSent || 0} limit={account.dailyLimit || 30} /></div>
                    <button className={ICON_BTN} onClick={() => openLimitModal(account)} title="Daily limit" aria-label="Configure the daily limit">
                      <Settings className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex justify-end gap-1.5">
                    {account.isActive && (
                      <button className={ICON_BTN} onClick={() => handleTest(account.id)} disabled={isTesting} title="Test session" aria-label="Test session">
                        {isTesting ? <span className="loading loading-spinner loading-xs" /> : <PlugZap className="h-3.5 w-3.5" />}
                      </button>
                    )}
                    <button className={ICON_BTN_DANGER} onClick={() => handleDelete(account.id)} title="Disconnect" aria-label="Disconnect">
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
          platform="linkedin"
          title="Connect LinkedIn account"
          onClose={() => setShowModal(false)}
          closeDisabled={isConnecting}
          footer={
            <>
              <button className={`${BTN} ${CONTROL_OFF}`} onClick={() => setShowModal(false)} disabled={isConnecting}>Cancel</button>
              <button className={`${BTN} ${CONTROL_ON}`} onClick={handleConnect} disabled={isConnecting}>
                {isConnecting ? <span className="loading loading-spinner loading-xs" /> : "Connect"}
              </button>
            </>
          }
        >
          <div>
            <label className={LABEL} htmlFor="li-email">Email</label>
            <input id="li-email" type="email" value={credentials.email} onChange={(e) => setCredentials((p) => ({ ...p, email: e.target.value }))} className={FIELD} disabled={isConnecting} />
          </div>
          <div>
            <label className={LABEL} htmlFor="li-password">Password</label>
            <div className="relative">
              <input id="li-password" type={showPassword ? "text" : "password"} value={credentials.password} onChange={(e) => setCredentials((p) => ({ ...p, password: e.target.value }))} className={`${FIELD} pr-10`} disabled={isConnecting} />
              <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-base-content/50 hover:text-base-content" onClick={() => setShowPassword((s) => !s)} aria-label={showPassword ? "Hide password" : "Show password"}>
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <Note icon={Shield}>We login automatically in a headless browser and only store the session cookies.</Note>
        </Dialog>
      )}

      {showLimitModal && accountForLimit && (
        <Dialog
          title="Daily invite limit"
          subtitle={accountForLimit.email}
          onClose={() => setShowLimitModal(false)}
          footer={
            <>
              <button className={`${BTN} ${CONTROL_OFF}`} onClick={() => setShowLimitModal(false)} disabled={isUpdatingLimit}>Cancel</button>
              <button className={`${BTN} ${CONTROL_ON}`} onClick={saveLimit} disabled={isUpdatingLimit}>
                {isUpdatingLimit ? <span className="loading loading-spinner loading-xs" /> : "Save"}
              </button>
            </>
          }
        >
          <div className="flex items-center gap-3">
            <button className={`${ICON_BTN} h-10 w-10`} onClick={() => setTempLimit((v) => Math.max(1, v - 1))} disabled={isUpdatingLimit} aria-label="One fewer">
              <Minus className="h-4 w-4" />
            </button>
            <input
              type="number"
              min="1"
              max="30"
              value={tempLimit}
              onChange={(e) => setTempLimit(Math.max(1, Math.min(30, parseInt(e.target.value) || 1)))}
              className={`${FIELD} h-12 text-center text-xl font-bold tabular-nums`}
              disabled={isUpdatingLimit}
              aria-label="Invites per day"
            />
            <button className={`${ICON_BTN} h-10 w-10`} onClick={() => setTempLimit((v) => Math.min(30, v + 1))} disabled={isUpdatingLimit} aria-label="One more">
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs text-base-content/60">LinkedIn recommends max 30 invites per day.</p>
        </Dialog>
      )}

      {showDebugModal && debugScreenshots.length > 0 && (
        <ScreenshotViewer title="Debug Screenshots" shots={debugScreenshots} index={debugIdx} setIndex={setDebugIdx} onClose={() => setShowDebugModal(false)} />
      )}

      <PanelToast toast={toast} onClose={() => setToast({ show: false, message: "", type: "success" })} />
    </div>
  );
}
