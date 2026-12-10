// The sales screens' browser cache (components/sales/salesQueries.js, docs/ai-hiring/21 §11):
// the keys screens share, which saves mark the cache out of date, and that marking reloads nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { SALES_CACHE_ROOTS, isSalesChange, salesKeys } from "../../components/sales/salesQueries";
import { campaignKeys, statsKeys } from "../../app/dashboard/campaigns/hooks/queryKeys";
import { hiringKeys } from "../../components/hiring/hiringQueries";

function seeded() {
  const qc = new QueryClient();
  const keys = {
    summary: salesKeys.campaignSummary("c-1"),
    leads: salesKeys.campaignLeads("c-1"),
    messages: salesKeys.messages("c-1", "rozee"),
    inbox: salesKeys.conversations(null),
    meetings: salesKeys.meetings(null),
    approvals: salesKeys.approvals(null),
    knowledge: salesKeys.knowledge,
    campaignList: campaignKeys.lists(),
    analytics: statsKeys.global(),
    hiringJobs: hiringKeys.jobs,
    hiringCandidates: hiringKeys.candidates(null),
  };
  for (const key of Object.values(keys)) qc.setQueryData(key, { ok: true });
  const stale = () =>
    Object.entries(keys)
      .filter(([, key]) => qc.getQueryState(key).isInvalidated)
      .map(([name]) => name)
      .sort();
  // What MarkSalesStale does after a save to a sales API
  const markStale = () => SALES_CACHE_ROOTS.forEach((queryKey) => qc.invalidateQueries({ queryKey, refetchType: "none" }));
  return { qc, keys, stale, markStale };
}

test("Find, Research and Outreach share one cache entry for a campaign's leads (one request for the three steps)", () => {
  assert.deepEqual(salesKeys.campaignLeads("c-1"), ["sales", "campaign", "c-1", "leads"]);
  assert.notDeepEqual(salesKeys.campaignLeads("c-1"), salesKeys.campaignLeads("c-2"));
});

test("the Inbox, Meetings and Approvals pages and a campaign's own tab are separate entries", () => {
  assert.deepEqual(salesKeys.conversations(null), salesKeys.conversations(undefined));
  assert.deepEqual(salesKeys.conversations(""), ["sales", "conversations", "all"]);
  assert.notDeepEqual(salesKeys.conversations("c-1"), salesKeys.conversations(null));
  assert.notDeepEqual(salesKeys.meetings("c-1"), salesKeys.meetings(null));
  assert.notDeepEqual(salesKeys.approvals("c-1"), salesKeys.approvals(null));
});

test("messages and outreach are cached per platform", () => {
  assert.notDeepEqual(salesKeys.messages("c-1", "rozee"), salesKeys.messages("c-1", "indeed"));
  assert.notDeepEqual(salesKeys.outreach("c-1", "rozee"), salesKeys.outreach("c-1", "indeed"));
});

test("every sales key starts with 'sales'", () => {
  for (const value of Object.values(salesKeys)) {
    const key = typeof value === "function" ? value("x", "y") : value;
    assert.equal(key[0], "sales");
  }
});

test("a save to a sales API counts as a change; reads, failures and other APIs do not", () => {
  assert.equal(isSalesChange("POST", "/api/sales/outreach/send", true), true);
  assert.equal(isSalesChange("patch", "/api/sales/meetings/m-1", true), true);
  assert.equal(isSalesChange("DELETE", "/api/campaigns/c-1", true), true);
  assert.equal(isSalesChange("POST", "/api/agents/actions/a-1", true), true);
  assert.equal(isSalesChange("POST", "/api/leads/scrape/import", true), true);
  assert.equal(isSalesChange("GET", "/api/sales/meetings", true), false);
  assert.equal(isSalesChange(undefined, "/api/sales/meetings", true), false);
  assert.equal(isSalesChange("POST", "/api/sales/meetings", false), false);
  assert.equal(isSalesChange("POST", "/api/hiring/candidates", true), false);
  assert.equal(isSalesChange("POST", "/api/auth/signin", true), false);
});

test("after a sales save every sales screen, the campaign list and sales analytics are out of date; hiring is untouched", () => {
  const { stale, markStale } = seeded();
  markStale();
  assert.deepEqual(stale(), ["analytics", "approvals", "campaignList", "inbox", "knowledge", "leads", "meetings", "messages", "summary"]);
});

test("marking out of date reloads nothing, not even a screen on display (it refreshes itself as before)", async () => {
  const { qc, keys, markStale } = seeded();
  let calls = 0;
  const observer = new QueryObserver(qc, {
    queryKey: keys.meetings,
    queryFn: async () => {
      calls += 1;
      return { ok: true };
    },
    staleTime: 30_000,
  });
  const stop = observer.subscribe(() => {});
  await new Promise((r) => setTimeout(r, 20));
  const before = calls;
  markStale();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(calls, before);
  assert.equal(qc.getQueryState(keys.meetings).isInvalidated, true);
  stop();
});

test("a screen opened after a save asks again but shows its cached data meanwhile", async () => {
  const { qc, keys, markStale } = seeded();
  markStale();
  let calls = 0;
  const observer = new QueryObserver(qc, {
    queryKey: keys.knowledge,
    queryFn: async () => {
      calls += 1;
      return { ok: "new" };
    },
    staleTime: 30_000,
  });
  assert.deepEqual(observer.getOptimisticResult(observer.options).data, { ok: true });
  const stop = observer.subscribe(() => {});
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(calls, 1);
  assert.deepEqual(qc.getQueryData(keys.knowledge), { ok: "new" });
  stop();
});

test("a screen opened again within 30 s asks nothing", async () => {
  const qc = new QueryClient();
  let calls = 0;
  const options = {
    queryKey: salesKeys.meetings(null),
    queryFn: async () => {
      calls += 1;
      return { meetings: [] };
    },
    staleTime: 30_000,
  };
  const first = new QueryObserver(qc, options);
  const stopFirst = first.subscribe(() => {});
  await new Promise((r) => setTimeout(r, 20));
  stopFirst();
  const again = new QueryObserver(qc, options);
  const stopAgain = again.subscribe(() => {});
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(calls, 1);
  stopAgain();
});
