"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Bot, Loader2, Play, Search } from "lucide-react";

const MODES = [
  { value: "semi_auto", key: "assisted", label: "Semi-auto", hint: "Asks you before anything is sent" },
  { value: "full_auto", key: "autopilot", label: "Auto", hint: "Sends on its own, within the daily limits" },
];

/** Start the sales agent on a campaign. With `campaignId` the campaign is fixed (campaign workspace). */
export default function LaunchSalesAgent({ setup, defaults, onStarted, campaignId: fixedCampaignId = null, bare = false }) {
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
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setSearch = (key, value) => setForm((f) => ({ ...f, search: { ...f.search, [key]: value } }));

  useEffect(() => {
    fetch("/api/campaigns").then((r) => r.json()).then((d) => {
      const list = d.campaigns || [];
      setCampaigns(list);
      if (list[0]) setForm((f) => ({ ...f, campaignId: f.campaignId || list[0].id }));
    }).catch(() => {});
    fetch("/api/linkedin/accounts").then((r) => r.json()).then((d) => setAccounts(d.accounts || [])).catch(() => {});
  }, []);

  const campaign = campaigns.find((c) => c.id === form.campaignId);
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

  return (
    <form onSubmit={start} className={bare ? "space-y-5" : "rounded-xl border border-base-300 bg-base-100 p-5 space-y-5"}>
      {!bare && (
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-primary" />
          <h2 className="font-semibold">Start the sales agent</h2>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <label className="form-control">
          <span className="label-text text-xs mb-1">Campaign</span>
          <select className="select select-bordered select-sm" value={form.campaignId} onChange={(e) => set("campaignId", e.target.value)} required disabled={Boolean(fixedCampaignId)}>
            {campaigns.length === 0 && <option value="">{fixedCampaignId ? "Loading…" : "No campaigns yet"}</option>}
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          {campaigns.length === 0 && !fixedCampaignId && <Link href="/dashboard/sales/campaigns" className="link link-primary text-xs mt-1">Create a campaign</Link>}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="form-control">
            <span className="label-text text-xs mb-1">Emails per day</span>
            <input type="number" min={1} max={200} className="input input-bordered input-sm" value={form.dailyEmailCap} onChange={(e) => set("dailyEmailCap", e.target.value)} />
          </label>
          <label className="form-control">
            <span className="label-text text-xs mb-1">Minimum fit (0-100)</span>
            <input type="number" min={0} max={100} className="input input-bordered input-sm" value={form.minFitScore} onChange={(e) => set("minFitScore", e.target.value)} />
          </label>
        </div>
      </div>

      <div className="space-y-2">
        <span className="label-text text-xs">Mode</span>
        <div className="grid gap-3 sm:grid-cols-2">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => set("mode", m.value)}
              className={`text-left rounded-xl border-2 p-3 transition-all ${form.mode === m.value ? "border-primary bg-primary/5" : "border-base-300 hover:border-primary/40"}`}
            >
              <p className="font-semibold text-sm">{m.label}</p>
              <p className="text-xs text-base-content/60">{m.hint}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-base-300 p-3 space-y-3">
        <label className={`flex items-center gap-2 text-sm ${takesBoard ? "cursor-pointer" : "opacity-50"}`}>
          <input type="checkbox" className="checkbox checkbox-sm" disabled={!takesBoard} checked={form.searchOn && takesBoard} onChange={(e) => set("searchOn", e.target.checked)} />
          <Search className="h-4 w-4" /> Find new companies that are hiring first
          {campaign && !takesBoard && <span className="text-xs">(this campaign doesn&apos;t take Indeed or Rozee.pk leads)</span>}
        </label>
        {form.searchOn && takesBoard && (
          <div className="space-y-3">
            {boards.length > 1 && (
              <div className="join">
                {boards.map((b) => (
                  <button key={b} type="button" onClick={() => setSearch("platform", b)} className={`btn join-item btn-xs ${board === b ? "btn-primary" : "btn-ghost border border-base-300"}`}>
                    {b === "rozee" ? "Rozee.pk" : "Indeed"}
                  </button>
                ))}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <input className="input input-bordered input-sm" placeholder="Job title, e.g. React developer" value={form.search.query} onChange={(e) => setSearch("query", e.target.value)} />
              <input className="input input-bordered input-sm" placeholder="City, e.g. Lahore" value={form.search.location} onChange={(e) => setSearch("location", e.target.value)} />
              {isIndeed && (
                <select className="select select-bordered select-sm" value={form.search.hoursOld} onChange={(e) => setSearch("hoursOld", e.target.value)}>
                  <option value="">Posted any time</option>
                  <option value="24">Last 24 hours</option>
                  <option value="72">Last 3 days</option>
                  <option value="168">Last 7 days</option>
                  <option value="720">Last 30 days</option>
                </select>
              )}
              <input type="number" min={1} max={100} className="input input-bordered input-sm" title="How many job posts" value={form.search.limit} onChange={(e) => setSearch("limit", e.target.value)} />
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input type="checkbox" className="checkbox checkbox-xs" checked={form.repeatSearch} onChange={(e) => set("repeatSearch", e.target.checked)} /> Search again every day
              </label>
            </div>
            {!isIndeed && research?.searchProvider !== "serper" && (
              <p className="text-xs text-warning">Rozee.pk is searched through a search engine. Without SERPER_API_KEY the free fallback stops after a few searches.</p>
            )}
          </div>
        )}
      </div>

      <label className="form-control max-w-md">
        <span className="label-text text-xs mb-1">LinkedIn account (for LinkedIn leads; not tested yet)</span>
        <select className="select select-bordered select-sm" value={form.accountId} onChange={(e) => set("accountId", e.target.value)}>
          <option value="">None: companies with an email are emailed; the rest wait for LinkedIn</option>
          {/* Accounts are shared in the team: yours first, then the ones others connected */}
          {[["Your accounts", accounts.filter((a) => a.mine)], ["Shared by your team", accounts.filter((a) => !a.mine)]].map(([label, list]) => list.length > 0 && (
            <optgroup key={label} label={label}>
              {list.map((a) => (
                <option key={a.dbId || a.id} value={a.dbId || a.id}>{a.name || a.email}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>

      <div className="flex justify-end">
        <button type="submit" className="btn btn-primary btn-sm gap-2" disabled={starting || !form.campaignId}>
          {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Start agent
        </button>
      </div>
    </form>
  );
}
