"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Bot, Check, Loader2, Play, Search, ShieldCheck, Zap } from "lucide-react";
import { CONTROL, CONTROL_OFF, CONTROL_ON } from "@/components/ui/dashboard";

const MODES = [
  { value: "semi_auto", key: "assisted", label: "Semi-auto", hint: "Asks you before anything is sent", icon: ShieldCheck },
  { value: "full_auto", key: "autopilot", label: "Auto", hint: "Sends on its own, within the daily limits", icon: Zap },
];

const FIELD =
  "h-10 w-full rounded-lg border border-base-300 bg-base-100 px-3 text-sm outline-none transition-colors placeholder:text-base-content/40 focus:border-primary/50 disabled:cursor-not-allowed disabled:bg-base-200/60 disabled:text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-200";
const LABEL = "mb-1.5 block text-xs font-semibold text-base-content/60";

// The LinkedIn account to use without asking: your own active one first, then one your team shares
function pickAccount(accounts) {
  const active = accounts.filter((a) => a.isActive);
  const pick = active.find((a) => a.mine) || active[0];
  return pick ? pick.dbId || pick.id : "";
}

/** Start the sales agent on a campaign. With `campaignId` the campaign is fixed (campaign workspace). */
export default function LaunchSalesAgent({ setup, defaults, onStarted, campaignId: fixedCampaignId = null, bare = false, onCancel = null }) {
  const [campaigns, setCampaigns] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [form, setForm] = useState({
    campaignId: fixedCampaignId || "",
    mode: "semi_auto",
    dailyEmailCap: defaults?.dailyEmailCap ?? 20,
    minFitScore: defaults?.minFitScore ?? 50,
    accountId: "",
    searchOn: false,
    search: { platform: "", query: "", location: "", country: "pk", hoursOld: "", limit: 15 },
    repeatSearch: false,
  });
  const [starting, setStarting] = useState(false);
  const [accountsLoaded, setAccountsLoaded] = useState(false);
  const accountTouched = useRef(false); // once you pick one yourself (even "None"), it is not changed for you
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setSearch = (key, value) => setForm((f) => ({ ...f, search: { ...f.search, [key]: value } }));

  useEffect(() => {
    fetch("/api/campaigns").then((r) => r.json()).then((d) => {
      const list = d.campaigns || [];
      setCampaigns(list);
      if (list[0]) setForm((f) => ({ ...f, campaignId: f.campaignId || list[0].id }));
    }).catch(() => {});
    fetch("/api/linkedin/accounts")
      .then((r) => r.json())
      .then((d) => setAccounts(d.accounts || []))
      .catch(() => {})
      .finally(() => setAccountsLoaded(true));
  }, []);

  const campaign = campaigns.find((c) => c.id === form.campaignId);
  const takesLinkedIn = !campaign || !(campaign.sources || []).length || (campaign.sources || []).includes("linkedin");

  // The connected LinkedIn account is filled in for you (a campaign without LinkedIn leads needs none)
  useEffect(() => {
    if (accountTouched.current) return;
    const auto = takesLinkedIn ? pickAccount(accounts) : "";
    setForm((f) => (f.accountId === auto ? f : { ...f, accountId: auto }));
  }, [accounts, takesLinkedIn]);
  const chosenAccount = accounts.find((a) => (a.dbId || a.id) === form.accountId);
  // Job boards the agent can search on its own (no account needed): Indeed and Rozee.pk
  const boards = ["indeed", "rozee"].filter((b) => (campaign?.sources || []).includes(b));
  const board = boards.includes(form.search.platform) ? form.search.platform : boards[0];
  const takesBoard = boards.length > 0;
  const isIndeed = board === "indeed";

  const start = async (e) => {
    e.preventDefault();
    setStarting(true);
    try {
      const config = {
        campaignId: form.campaignId,
        dailyEmailCap: Number(form.dailyEmailCap),
        minFitScore: Number(form.minFitScore),
        ...(form.accountId ? { accountId: form.accountId } : {}),
        ...(form.searchOn && takesBoard
          ? {
              search: {
                ...form.search,
                platform: board,
                limit: Number(form.search.limit) || 15,
                ...(isIndeed && form.search.hoursOld ? { hoursOld: Number(form.search.hoursOld) } : { hoursOld: undefined }),
                ...(isIndeed ? {} : { country: undefined }),
              },
              repeatSearch: form.repeatSearch,
            }
          : {}),
      };
      const res = await fetch("/api/agents/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pipelineType: "sales_operator", mode: form.mode, config }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start the agent");
      toast.success("Sales agent started");
      onStarted?.(data.run);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setStarting(false);
    }
  };

  const research = setup?.research;
  const cancel = onCancel ? (
    <button type="button" className={`${CONTROL} ${CONTROL_OFF}`} onClick={onCancel}>Cancel</button>
  ) : null;

  return (
    <form onSubmit={start} className={bare ? "" : "rounded-2xl border border-base-300 bg-base-100 [[data-theme=reachly-dark]_&]:bg-base-200"}>
      {!bare && (
        <div className="flex items-center gap-2 border-b border-base-300 px-5 py-3">
          <Bot className="h-5 w-5 text-primary" />
          <h2 className="text-sm font-bold tracking-tight">Start the sales agent</h2>
        </div>
      )}

      <div className="space-y-5 p-5">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <label className="block">
            <span className={LABEL}>Campaign</span>
            <select className={FIELD} value={form.campaignId} onChange={(e) => set("campaignId", e.target.value)} required disabled={Boolean(fixedCampaignId)}>
              {campaigns.length === 0 && <option value="">{fixedCampaignId ? "Loading…" : "No campaigns yet"}</option>}
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            {campaigns.length === 0 && !fixedCampaignId && <Link href="/dashboard/sales/campaigns" className="mt-1 inline-block text-xs font-semibold text-primary hover:underline">Create a campaign</Link>}
          </label>
          <label className="block">
            <span className={LABEL}>Emails per day</span>
            <input type="number" min={1} max={200} className={`${FIELD} tabular-nums`} value={form.dailyEmailCap} onChange={(e) => set("dailyEmailCap", e.target.value)} />
          </label>
          <label className="block">
            <span className={LABEL}>Minimum fit (0–100)</span>
            <input type="number" min={0} max={100} className={`${FIELD} tabular-nums`} value={form.minFitScore} onChange={(e) => set("minFitScore", e.target.value)} />
          </label>
        </div>

        <div>
          <span className={LABEL}>Mode</span>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Mode">
            {MODES.map((m) => {
              const on = form.mode === m.value;
              const Icon = m.icon;
              return (
                <button
                  key={m.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => set("mode", m.value)}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${on ? "border-primary bg-primary/[0.05] ring-1 ring-primary/30" : "border-base-300 hover:border-primary/40"}`}
                >
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${on ? "bg-primary text-primary-content" : "bg-base-200 text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-300"}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{m.label}</span>
                    <span className="block text-xs text-base-content/60">{m.hint}</span>
                  </span>
                  <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${on ? "border-primary bg-primary text-primary-content" : "border-base-300"}`} aria-hidden="true">
                    {on && <Check className="h-3 w-3" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <span className={LABEL}>LinkedIn account</span>
            {!accountsLoaded ? (
              <div className={`${FIELD} flex items-center gap-2 text-base-content/50`}><Loader2 className="h-4 w-4 animate-spin" /> Loading accounts…</div>
            ) : (
              <div className="relative">
                {chosenAccount && (
                  <span className="pointer-events-none absolute left-3 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold uppercase text-white" aria-hidden="true">
                    {(chosenAccount.name || chosenAccount.email || "?").charAt(0)}
                  </span>
                )}
                <select
                  className={`${FIELD} ${chosenAccount ? "pl-10" : ""}`}
                  value={form.accountId}
                  onChange={(e) => {
                    accountTouched.current = true;
                    set("accountId", e.target.value);
                  }}
                  aria-label="LinkedIn account"
                >
                  <option value="">None: companies with an email are emailed; the rest wait for LinkedIn</option>
                  {/* Accounts are shared in the team: yours first, then the ones others connected */}
                  {[["Your accounts", accounts.filter((a) => a.mine)], ["Shared by your team", accounts.filter((a) => !a.mine)]].map(([label, list]) => list.length > 0 && (
                    <optgroup key={label} label={label}>
                      {list.map((a) => (
                        <option key={a.dbId || a.id} value={a.dbId || a.id}>
                          {a.name || a.email}{a.isActive ? "" : " (paused)"}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            )}
            {accountsLoaded && takesLinkedIn && (
              <p className="mt-1.5 text-[11px] text-base-content/50">
                {chosenAccount && !accountTouched.current ? "Your connected account, picked for you." : accounts.length === 0 ? (
                  <>No LinkedIn account connected. <Link href="/dashboard/platforms" className="font-semibold text-primary hover:underline">Connect one</Link></>
                ) : null}
              </p>
            )}
          </div>

          <div>
            <span className={LABEL}>Lead search</span>
            <label className={`flex h-10 items-center gap-2.5 rounded-lg border border-base-300 px-3 text-sm ${takesBoard ? "cursor-pointer" : "cursor-not-allowed opacity-55"}`} title={campaign && !takesBoard ? "This campaign doesn't take Indeed or Rozee.pk leads" : undefined}>
              <input type="checkbox" className="checkbox checkbox-primary checkbox-sm" disabled={!takesBoard} checked={form.searchOn && takesBoard} onChange={(e) => set("searchOn", e.target.checked)} />
              <Search className="h-4 w-4 text-base-content/50" /> Find new companies that are hiring first
            </label>
            {campaign && !takesBoard && <p className="mt-1.5 text-[11px] text-base-content/50">Only for Indeed or Rozee.pk campaigns.</p>}
          </div>
        </div>

        {form.searchOn && takesBoard && (
          <div className="space-y-3 rounded-xl border border-base-300 bg-base-200/30 p-4 [[data-theme=reachly-dark]_&]:bg-base-300/10">
            {boards.length > 1 && (
              <div className="inline-flex gap-1 rounded-lg border border-base-300 bg-base-200/60 p-0.5">
                {boards.map((b) => (
                  <button key={b} type="button" onClick={() => setSearch("platform", b)} className={`h-7 rounded-md px-2.5 text-xs font-semibold ${board === b ? "bg-base-100 text-primary shadow-sm" : "text-base-content/60"}`}>
                    {b === "rozee" ? "Rozee.pk" : "Indeed"}
                  </button>
                ))}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input className={FIELD} placeholder="Job title, e.g. React developer" value={form.search.query} onChange={(e) => setSearch("query", e.target.value)} />
              <input className={FIELD} placeholder="City, e.g. Lahore" value={form.search.location} onChange={(e) => setSearch("location", e.target.value)} />
              {isIndeed && (
                <select className={FIELD} value={form.search.hoursOld} onChange={(e) => setSearch("hoursOld", e.target.value)}>
                  <option value="">Posted any time</option>
                  <option value="24">Last 24 hours</option>
                  <option value="72">Last 3 days</option>
                  <option value="168">Last 7 days</option>
                  <option value="720">Last 30 days</option>
                </select>
              )}
              <input type="number" min={1} max={100} className={`${FIELD} tabular-nums`} title="How many job posts" aria-label="How many job posts" value={form.search.limit} onChange={(e) => setSearch("limit", e.target.value)} />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input type="checkbox" className="checkbox checkbox-primary checkbox-xs" checked={form.repeatSearch} onChange={(e) => set("repeatSearch", e.target.checked)} /> Search again every day
            </label>
            {!isIndeed && research?.searchProvider !== "serper" && (
              <p className="text-xs text-warning">Rozee.pk is searched through a search engine. Without SERPER_API_KEY the free fallback stops after a few searches.</p>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-base-300 bg-base-200/30 px-5 py-3 [[data-theme=reachly-dark]_&]:bg-base-300/10">
        {cancel}
        <button type="submit" className={`${CONTROL} ${CONTROL_ON} disabled:opacity-50`} disabled={starting || !form.campaignId}>
          {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Start agent
        </button>
      </div>
    </form>
  );
}
