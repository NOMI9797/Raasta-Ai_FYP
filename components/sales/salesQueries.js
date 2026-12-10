"use client";

// One place for the sales screens' server data, kept in the app's TanStack Query cache
// (components/QueryProvider.js), the same way as the recruiter screens (components/hiring/hiringQueries.js).
// A screen you've seen shows its data at once when you come back and refreshes it quietly; screens that
// need the same data (a campaign's leads on Find, Research and Outreach) share one request
// (docs/ai-hiring/21 §11).
//
// After a change saved to a sales API, `MarkSalesStale` (mounted in QueryProvider) marks every cached
// sales screen as out of date without reloading it, so the next screen you open asks again; the screen
// on display refreshes itself as it always has (its own reload after the change, or the campaign page's
// `refreshKey`).
//
// The cache lives in the browser tab, in memory, and is emptied when the user signs out or another
// account signs in, so one account's data is never shown to another.

import { useCallback, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getJson } from "../hiring/hiringQueries";
import { campaignKeys, statsKeys } from "../../app/dashboard/campaigns/hooks/queryKeys";

export { getJson };

export const salesKeys = {
  all: ["sales"],
  campaignsOverview: ["sales", "campaigns-overview"],
  campaignSummary: (campaignId) => ["sales", "campaign", campaignId, "summary"],
  // The raw /api/campaigns/:id/leads answer; each step filters it by platform
  campaignLeads: (campaignId) => ["sales", "campaign", campaignId, "leads"],
  messages: (campaignId, platform) => ["sales", "campaign", campaignId, "messages", platform],
  outreach: (campaignId, platform) => ["sales", "campaign", campaignId, "outreach", platform],
  results: (campaignId) => ["sales", "campaign", campaignId, "results"],
  activity: (url, limit) => ["sales", "activity", url, limit],
  conversations: (campaignId) => ["sales", "conversations", campaignId || "all"],
  conversation: (leadId) => ["sales", "conversation", leadId],
  meetings: (campaignId) => ["sales", "meetings", campaignId || "all"],
  meetingSettings: ["sales", "meeting-settings"],
  approvals: (campaignId) => ["sales", "approvals", campaignId || "all"],
  agentRuns: ["sales", "agent-runs"],
  knowledge: ["sales", "knowledge"],
  researchStatus: ["sales", "research-status"],
  searchStatus: ["sales", "search-status"],
  guidance: ["sales", "guidance"],
};

// Fresh for 30 s, as on the recruiter screens: opened again within that time a screen shows the cache
// and asks nothing; after it, it shows the cache and refreshes in the background.
export const SALES_STALE_MS = 30 * 1000;
// Settings that rarely change (which search engine or research provider is set up)
export const SALES_SETUP_STALE_MS = 5 * 60 * 1000;

/**
 * A cached GET for a sales screen, used like useState: [data, setData, reload, query].
 * `data` is null until the first answer; `setData(next | prev => next)` changes the cached copy
 * (so an approved item stays gone when you come back); `reload()` asks the server again and resolves
 * with the new data (it throws when the request fails, like the screens' old load functions).
 */
export function useSalesData(queryKey, url, { enabled = true, staleTime = SALES_STALE_MS, select, refetchInterval, fetcher } = {}) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey,
    queryFn: fetcher || (() => getJson(url)),
    enabled: enabled && Boolean(url || fetcher),
    staleTime,
    refetchInterval,
    select,
  });
  const keyRef = useRef(queryKey);
  keyRef.current = queryKey;
  const setData = useCallback(
    (next) => queryClient.setQueryData(keyRef.current, (prev) => (typeof next === "function" ? next(prev) : next)),
    [queryClient],
  );
  const { refetch } = query;
  const reload = useCallback(async () => {
    const result = await refetch({ throwOnError: true });
    return result.data;
  }, [refetch]);
  return [query.data ?? null, setData, reload, query];
}

/** Asks again whenever `refreshKey` changes (the campaign page bumps it after a change), not on the first render. */
export function useReloadOn(refreshKey, reload) {
  // Compared with the last value (not "skip the first run"), so React running effects twice in
  // development doesn't count as a change
  const last = useRef(refreshKey);
  useEffect(() => {
    if (Object.is(last.current, refreshKey)) return;
    last.current = refreshKey;
    reload().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);
}

// Saves to these APIs can change what the sales screens show
const SALES_APIS = ["/api/sales/", "/api/campaigns", "/api/agents/", "/api/leads/", "/api/linkedin/"];
const CHANGES = ["POST", "PUT", "PATCH", "DELETE"];

/** Whether a finished request changed sales data (a successful save to a sales API). */
export function isSalesChange(method, path, ok) {
  return Boolean(ok) && CHANGES.includes(String(method || "GET").toUpperCase()) && SALES_APIS.some((p) => String(path || "").startsWith(p));
}

/** Every cached query of the sales screens: its own keys, plus the campaign list and sales analytics. */
export const SALES_CACHE_ROOTS = [salesKeys.all, campaignKeys.all, statsKeys.all];

/**
 * Mounted once in QueryProvider: after any successful save to a sales API, marks the sales cache out
 * of date (no request is made now), so a screen opened later shows its cached data and refreshes it.
 */
export function MarkSalesStale() {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const original = window.fetch;
    const watched = async (input, init) => {
      const res = await original(input, init);
      try {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url || "";
        const method = init?.method || (typeof input === "object" && input?.method) || "GET";
        const path = new URL(url, window.location.origin).pathname;
        if (isSalesChange(method, path, res.ok)) {
          SALES_CACHE_ROOTS.forEach((queryKey) => queryClient.invalidateQueries({ queryKey, refetchType: "none" }));
        }
      } catch {
        // never let the watcher break a request
      }
      return res;
    };
    window.fetch = watched;
    return () => {
      if (window.fetch === watched) window.fetch = original;
    };
  }, [queryClient]);
  return null;
}
