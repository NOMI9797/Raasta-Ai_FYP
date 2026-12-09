// The recruiter screens' browser cache (components/hiring/hiringQueries.js, docs/ai-hiring/21 §8):
// the keys screens share, and which cached data a change marks as out of date.
import { test } from "node:test";
import assert from "node:assert/strict";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { hiringKeys, keysToRefresh, getJson } from "../../components/hiring/hiringQueries";

function seeded() {
  const qc = new QueryClient();
  const keys = {
    jobs: hiringKeys.jobs,
    summaryA: hiringKeys.jobSummary("job-a"),
    summaryB: hiringKeys.jobSummary("job-b"),
    candidatesAll: hiringKeys.candidates(null),
    candidatesA: hiringKeys.candidates("job-a"),
    interviews: hiringKeys.interviews({ page: 1, jobId: "", status: "" }),
    interview: hiringKeys.interview("iv-1"),
    decisions: hiringKeys.decisions(null),
    actions: hiringKeys.agentActions("job-a"),
    runs: hiringKeys.agentRuns,
  };
  for (const key of Object.values(keys)) qc.setQueryData(key, { ok: true });
  const stale = () =>
    Object.entries(keys)
      .filter(([, key]) => qc.getQueryState(key).isInvalidated)
      .map(([name]) => name)
      .sort();
  const refresh = (what, jobId) => keysToRefresh(what, jobId).forEach((queryKey) => qc.invalidateQueries({ queryKey }));
  return { refresh, stale };
}

test("the candidate list and the candidate page share one cache entry (opening a candidate is instant)", () => {
  assert.deepEqual(hiringKeys.candidates(null), hiringKeys.candidates(undefined));
  assert.deepEqual(hiringKeys.candidates(null), ["hiring", "candidates", "all"]);
  assert.notDeepEqual(hiringKeys.candidates("job-a"), hiringKeys.candidates(null));
});

test("every key starts with 'hiring', so nothing else in the app is touched", () => {
  for (const what of ["jobs", "candidates", "interviews", "decisions", "unknown"]) {
    for (const key of keysToRefresh(what, "job-a")) assert.equal(key[0], "hiring");
  }
});

test("a job change refreshes the job list and only that job's summary", () => {
  const { refresh, stale } = seeded();
  refresh("jobs", "job-a");
  assert.deepEqual(stale(), ["jobs", "summaryA"]);
});

test("a candidate change (status, invite) refreshes lists, counts, funnels, interviews, an open interview and decisions", () => {
  const { refresh, stale } = seeded();
  refresh("candidates", "job-a");
  assert.deepEqual(stale(), ["actions", "candidatesA", "candidatesAll", "decisions", "interview", "interviews", "jobs", "runs", "summaryA", "summaryB"]);
});

test("a decision refreshes decisions, candidates, job counts and an open interview, not the interview list", () => {
  const { refresh, stale } = seeded();
  refresh("decisions");
  assert.ok(!stale().includes("interviews"));
  assert.ok(stale().includes("interview"), "the interview page shows the candidate's status");
  assert.ok(stale().includes("decisions") && stale().includes("candidatesAll") && stale().includes("jobs"));
});

test("an interview change refreshes interviews and candidates, not jobs or decisions", () => {
  const { refresh, stale } = seeded();
  refresh("interviews");
  assert.deepEqual(stale(), ["candidatesA", "candidatesAll", "interview", "interviews"]);
});

test("an unknown change refreshes all recruiter data (safe default)", () => {
  const { refresh, stale } = seeded();
  refresh("something-new");
  assert.equal(stale().length, 10);
});

test("getJson returns the body, and throws with the server's message and status", async () => {
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ success: true, jobs: [1] }), { status: 200 });
    assert.deepEqual(await getJson("/x"), { success: true, jobs: [1] });

    globalThis.fetch = async () => new Response(JSON.stringify({ error: "Job not found" }), { status: 404 });
    await assert.rejects(getJson("/x"), (err) => err.message === "Job not found" && err.status === 404);

    globalThis.fetch = async () => new Response("<html>", { status: 500 });
    await assert.rejects(getJson("/x"), (err) => err.status === 500);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("interview page: a background refresh keeps the recording links it already has (a playing video doesn't restart)", async () => {
  const { keepRecordingLinks } = await import("../../app/dashboard/recruiter/interviews/[interviewId]/links");
  const first = keepRecordingLinks(undefined, { recording: { videoUrl: "v1", audioUrl: "a1" } });
  const next = keepRecordingLinks(first, { recording: { videoUrl: "v2", audioUrl: "a2" } });
  assert.equal(next.recording.videoUrl, "v1");
  assert.equal(next.recording.audioUrl, "a1");

  const old = { recording: { ...first.recording, linksAt: Date.now() - 11 * 60 * 1000 } };
  assert.equal(keepRecordingLinks(old, { recording: { videoUrl: "v3" } }).recording.videoUrl, "v3", "old links are replaced");
  assert.equal(keepRecordingLinks(first, { recording: { deleted: true } }).recording.videoUrl, undefined);
});

test("interview page: cached links over 10 minutes old are hidden while new ones load, never shown expired", async () => {
  const { withoutOldLinks } = await import("../../app/dashboard/recruiter/interviews/[interviewId]/links");
  const old = { recording: { videoUrl: "v1", linksAt: Date.now() - 11 * 60 * 1000 } };
  assert.equal(withoutOldLinks(old, true).recording.videoUrl, null);
  assert.equal(withoutOldLinks(old, true).recording.refreshingLinks, true);
  assert.equal(withoutOldLinks(old, false).recording.videoUrl, "v1", "nothing to wait for: shown as is");
  const recent = { recording: { videoUrl: "v1", linksAt: Date.now() } };
  assert.equal(withoutOldLinks(recent, true), recent);
});

test("interview page: the cache runs keepRecordingLinks on each refresh (structuralSharing)", async () => {
  const { keepRecordingLinks } = await import("../../app/dashboard/recruiter/interviews/[interviewId]/links");
  const qc = new QueryClient();
  let n = 0;
  const observer = new QueryObserver(qc, {
    queryKey: hiringKeys.interview("iv-1"),
    queryFn: async () => ({ recording: { videoUrl: `signed-${++n}` } }),
    structuralSharing: keepRecordingLinks,
  });
  const unsubscribe = observer.subscribe(() => {});
  try {
    await observer.refetch();
    await observer.refetch();
    assert.equal(n >= 2, true);
    assert.equal(qc.getQueryData(hiringKeys.interview("iv-1")).recording.videoUrl, "signed-1");
  } finally {
    unsubscribe();
  }
});
