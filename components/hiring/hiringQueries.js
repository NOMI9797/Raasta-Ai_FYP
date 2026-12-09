"use client";

// One place for the recruiter screens' server data, kept in the app's TanStack Query cache
// (components/QueryProvider.js). A screen you've seen shows its data at once when you come back and
// refreshes it quietly; two screens that need the same data share one request. After a change,
// `useHiringRefresh()` marks only the affected data as out of date (docs/ai-hiring/21 §8).
//
// The cache lives in the browser tab, in memory, and is emptied when the user signs out or reloads,
// so one account's data is never shown to another.

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";

export const hiringKeys = {
  all: ["hiring"],
  jobs: ["hiring", "jobs"],
  jobSummary: (jobId) => ["hiring", "job", jobId, "summary"],
  candidatesAll: ["hiring", "candidates"],
  candidates: (jobId) => ["hiring", "candidates", jobId || "all"],
  interviewsAll: ["hiring", "interviews"],
  interviews: (params) => ["hiring", "interviews", params],
  interview: (id) => ["hiring", "interview", id],
  decisionsAll: ["hiring", "decisions"],
  decisions: (jobId) => ["hiring", "decisions", jobId || "all"],
  agentActions: (jobId) => ["hiring", "decisions", "agent-actions", jobId || "all"],
  agentRuns: ["hiring", "decisions", "agent-runs"],
};

// How long data counts as fresh: a screen opened again within this time shows the cache and asks
// nothing; after it, it shows the cache and refreshes in the background.
export const HIRING_STALE_MS = 30 * 1000;

/** GET a JSON API; throws with the server's error message (and status) when it fails. */
export async function getJson(url) {
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/** The cached data a change makes out of date: refresh("candidates", jobId) after a candidate changed. */
export function keysToRefresh(what, jobId = null) {
  return (
    {
      jobs: [hiringKeys.jobs, ...(jobId ? [hiringKeys.jobSummary(jobId)] : [])],
      // A candidate's move changes the lists, the job's counts and funnel, and what waits for a decision
      candidates: [hiringKeys.candidatesAll, hiringKeys.jobs, hiringKeys.decisionsAll, hiringKeys.interviewsAll, ["hiring", "job"], ["hiring", "interview"]],
      interviews: [hiringKeys.interviewsAll, hiringKeys.candidatesAll, ["hiring", "interview"]],
      decisions: [hiringKeys.decisionsAll, hiringKeys.candidatesAll, hiringKeys.jobs, ["hiring", "job"], ["hiring", "interview"]],
    }[what] || [hiringKeys.all]
  );
}

/**
 * Marks recruiter data as out of date after a change, so every screen that shows it refreshes.
 * refresh("candidates", jobId) after a candidate changed; refresh("jobs") after a job changed;
 * refresh("decisions") after a decision. Screens on display refresh at once, others when opened.
 */
export function useHiringRefresh() {
  const queryClient = useQueryClient();
  return useCallback(
    (what, jobId = null) => {
      // Resolves when the screens on display have their new data
      return Promise.all(keysToRefresh(what, jobId).map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    [queryClient],
  );
}
