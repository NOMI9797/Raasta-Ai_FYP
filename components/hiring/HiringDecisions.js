"use client";

// What the hiring agent asks you to approve, and evaluated candidates waiting for a final decision:
// for every job (Decisions page) or one job (its workspace: Overview and the Decisions step).

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  Loader2,
  RefreshCw,
  ShieldAlert,
  Bot,
  Megaphone,
  UserCheck,
  Send,
  Award,
  CheckCircle2,
  ExternalLink,
  Inbox,
  ChevronRight,
  StickyNote,
} from "lucide-react";
import { CONTROL, CONTROL_OFF, CONTROL_ON, IconChip, MetricTile, SELECT } from "@/components/ui/dashboard";
import { CANDIDATE_STATUS, STATUS_META } from "@/libs/hiring/statuses";
import { NEEDS_REVIEW } from "@/libs/hiring/final-evaluator"; // only imports statuses.js, so safe in the browser
import { JOBS_PATH, jobHref } from "@/libs/hiring/job-tabs";
import { HIRING_STALE_MS, getJson, hiringKeys, useHiringRefresh } from "./hiringQueries";

const POLL_MS = 15000;

// Agent action types (libs/agent/policy.js AGENT_ACTION) shown in the inbox
export const ACTION = {
  PUBLISH_POST: "publish_post",
  SHORTLIST: "shortlist",
  HOLD_BACK: "hold_back",
  SEND_INVITES: "send_invites",
  FINAL_DECISION: "final_decision",
};
export const ACTION_LABEL = {
  [ACTION.PUBLISH_POST]: "Publish job post",
  [ACTION.SHORTLIST]: "Shortlist",
  [ACTION.HOLD_BACK]: "Don't shortlist",
  [ACTION.SEND_INVITES]: "Interview invite",
  [ACTION.FINAL_DECISION]: "Final decision",
};
// A request or decision card: white, hairline border, no hover lift (it holds buttons and a text field)
const CARD = "space-y-3 rounded-2xl border bg-base-100 p-4 md:px-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200";
const PILL = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap";
const SMALL_BTN = "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold transition-colors disabled:opacity-50";
const BTN = {
  primary: `${SMALL_BTN} border-primary bg-primary text-primary-content hover:bg-primary/90`,
  outline: `${SMALL_BTN} border-base-300 bg-base-100 text-base-content/80 hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200`,
  ghost: `${SMALL_BTN} border-transparent text-base-content/70 hover:bg-base-200 hover:text-base-content`,
};

// Who the card is about: an initial tile, the name and one line under it
function CardHead({ title, line, children }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex min-w-0 items-center gap-3">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-sm font-bold uppercase text-primary"
          aria-hidden="true"
        >
          {(title || "?").trim().charAt(0)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-bold tracking-tight text-base-content">{title}</p>
          {line && <p className="truncate text-xs text-base-content/70">{line}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}

const SECTIONS = [
  { key: "posts", title: "Job posts to publish", tab: "Job posts", icon: Megaphone, actions: [ACTION.PUBLISH_POST] },
  { key: "shortlist", title: "Shortlist", icon: UserCheck, actions: [ACTION.SHORTLIST, ACTION.HOLD_BACK], bulk: true },
  { key: "invites", title: "Interview invites", tab: "Invites", icon: Send, actions: [ACTION.SEND_INVITES], bulk: true },
  { key: "finals", title: "Final decisions", icon: Award, actions: [ACTION.FINAL_DECISION] },
];

export function Chips({ items, tone }) {
  if (!items?.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((s) => (
        <span key={s} className={`${PILL} ${tone}`}>
          {s}
        </span>
      ))}
    </div>
  );
}

export function Bullets({ title, items }) {
  if (!items?.length) return null;
  return (
    <div>
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-base-content/60">{title}</p>
      <ul className="list-disc list-inside text-sm text-base-content/80 space-y-0.5">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  );
}

// Evidence comes before the score, so the score doesn't anchor the decision
export function Evidence({ item }) {
  const ev = item.evidence || {};
  if (item.action === ACTION.PUBLISH_POST) {
    return (
      <div className="space-y-2">
        <p className="max-h-56 overflow-auto whitespace-pre-wrap rounded-xl border border-base-300 bg-base-200/50 p-3 text-sm [[data-theme=reachly-dark]_&]:bg-base-300/30">
          {ev.post || "No post text"}
        </p>
        {ev.applyUrl && (
          <p className="text-xs text-base-content/60">
            Apply link: <span className="font-mono">{ev.applyUrl}</span>
          </p>
        )}
      </div>
    );
  }
  if (item.action === ACTION.FINAL_DECISION) {
    return (
      <div className="space-y-2">
        {ev.summary && <p className="text-sm text-base-content/80 leading-relaxed">{ev.summary}</p>}
        <div className="grid sm:grid-cols-2 gap-3">
          <Bullets title="Strengths" items={ev.strengths} />
          <Bullets title="Risks" items={ev.risks} />
        </div>
        <p className="text-xs text-base-content/60">
          {ev.answered != null && ev.totalQuestions ? `Answered ${ev.answered} of ${ev.totalQuestions} questions · ` : ""}
          Final score <span className="font-semibold">{ev.finalScore ?? "n/a"}</span> (threshold {ev.threshold})
          {ev.breakdown &&
            ` · resume ${ev.breakdown.resume ?? "–"} · interview ${ev.breakdown.interview ?? "–"} · communication ${ev.breakdown.communication ?? "–"}`}
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-base-content/60">Matched skills</p>
          <Chips items={ev.matched} tone="bg-success/10 text-success" />
          {!ev.matched?.length && <span className="text-xs text-base-content/40">None</span>}
        </div>
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-base-content/60">Missing skills</p>
          <Chips items={ev.missing} tone="bg-error/10 text-error" />
          {!ev.missing?.length && <span className="text-xs text-base-content/40">None</span>}
        </div>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <Bullets title="Strengths" items={ev.strengths} />
        <Bullets title="Concerns" items={ev.concerns} />
      </div>
      {ev.rationale && <p className="text-sm text-base-content/70">{ev.rationale}</p>}
      {ev.fitScore != null && (
        <p className="text-xs text-base-content/60">
          Fit score <span className="font-semibold">{ev.fitScore}</span> (threshold {ev.minFitScore}
          {ev.maxShortlist ? `, up to ${ev.maxShortlist} shortlisted` : ""})
        </p>
      )}
    </div>
  );
}

// The buttons each request offers. `choice` overrides the agent's proposal.
export function choicesFor(item) {
  switch (item.action) {
    case ACTION.PUBLISH_POST:
      return [
        { label: "Approve & publish", decision: "approve", primary: true },
        { label: "Don't publish", decision: "reject" },
      ];
    case ACTION.SHORTLIST:
      return [
        { label: "Shortlist", decision: "approve", primary: true },
        { label: "Don't shortlist", decision: "approve", choice: CANDIDATE_STATUS.NOT_SHORTLISTED },
        { label: "Dismiss", decision: "reject", ghost: true },
      ];
    case ACTION.HOLD_BACK:
      return [
        { label: "Confirm: don't shortlist", decision: "approve", primary: true },
        { label: "Shortlist instead", decision: "approve", choice: CANDIDATE_STATUS.SHORTLISTED },
        { label: "Dismiss", decision: "reject", ghost: true },
      ];
    case ACTION.SEND_INVITES:
      return [
        { label: "Send invite", decision: "approve", primary: true },
        { label: "Not now", decision: "reject", ghost: true },
      ];
    case ACTION.FINAL_DECISION: {
      const suggestion = item.payload?.suggestion;
      const list = [];
      if (suggestion && suggestion !== NEEDS_REVIEW) {
        list.push({ label: `Accept: ${STATUS_META[suggestion]?.label || suggestion}`, decision: "approve", primary: true });
      }
      // The other choices, without repeating the one the Accept button already gives
      const choices = [
        { label: STATUS_META[CANDIDATE_STATUS.FINAL_SHORTLISTED].label, decision: "approve", choice: CANDIDATE_STATUS.FINAL_SHORTLISTED },
        { label: "Not selected", decision: "approve", choice: CANDIDATE_STATUS.FINAL_REJECTED },
      ];
      list.push(...choices.filter((c) => !list.length || c.choice !== suggestion));
      return list;
    }
    default:
      return [];
  }
}

// The key facts in one line: score against the bar, the suggestion, and any reason it needs a person
function KeyFacts({ score, threshold, scoreLabel, suggestion, warnings = [] }) {
  const has = score != null || suggestion || warnings.length;
  if (!has) return null;
  const passes = score != null && threshold != null ? score >= threshold : null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
      {score != null && (
        <span className="text-base-content/70">
          {scoreLabel}{" "}
          <span className={`font-bold tabular-nums ${passes == null ? "text-base-content" : passes ? "text-success" : "text-error"}`}>{score}</span>
          {threshold != null && <span className="tabular-nums text-base-content/60"> / {threshold}</span>}
        </span>
      )}
      {suggestion && (
        <span className="text-base-content/70">
          Suggested <span className="font-semibold text-base-content">{suggestion}</span>
        </span>
      )}
      {warnings.map((w) => (
        <span key={w} className={`${PILL} bg-warning/15 text-warning`}>
          <ShieldAlert size={12} aria-hidden="true" />
          {w}
        </span>
      ))}
    </div>
  );
}

// The footer: the decision buttons, then Details (the decision's own page) / Add note / Open the job on the right
function CardFooter({ children, href, noteOpen, onNote, jobLink }) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-base-300 pt-3">
      {children}
      <span className="flex-1" />
      <Link
        href={href}
        className={BTN.ghost}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey) return;
          e.preventDefault();
          router.push(withBack(href));
        }}
      >
        Details
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Link>
      {onNote && (
        <button type="button" className={BTN.ghost} aria-expanded={noteOpen} onClick={onNote}>
          <StickyNote className="h-4 w-4" aria-hidden="true" /> {noteOpen ? "Hide note" : "Add note"}
        </button>
      )}
      {jobLink}
    </div>
  );
}

// A decision's own page; "back" returns to the list it was opened from
// (added when clicked, so the server and the browser render the same link)
export function decisionHref(id, kind) {
  return `/dashboard/recruiter/decisions/${id}?${new URLSearchParams({ kind })}`;
}
const withBack = (href) => `${href}&${new URLSearchParams({ back: `${window.location.pathname}${window.location.search}` })}`;

// A click on the card itself (not on a button, link or field) opens the decision's page
function useOpenOnClick(href) {
  const router = useRouter();
  return (e) => {
    if (e.target.closest("button, a, input, select, textarea")) return;
    router.push(withBack(href));
  };
}

export const suggestionLabel = (s) => (!s ? null : s === NEEDS_REVIEW ? "needs your review" : STATUS_META[s]?.label || s);

function RequestCard({ item, labels, busy, onDecide, showJob = true, sample = false }) {
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const href = decisionHref(item.id, "action");
  const openOnClick = useOpenOnClick(href);
  const escalations = item.escalations || [];
  const subject = item.candidateName || item.jobTitle || "Job";
  // The job's name only where it adds something: not when it is the subject, nor inside the job
  const line = [showJob && item.candidateName ? item.jobTitle : null, item.candidateEmail].filter(Boolean).join(" · ");
  const ev = item.evidence || {};
  const final = item.action === ACTION.FINAL_DECISION;
  const facts = final
    ? { score: ev.finalScore, threshold: ev.threshold, scoreLabel: "Final score", suggestion: suggestionLabel(item.payload?.suggestion) }
    : item.action === ACTION.PUBLISH_POST
      ? {}
      : { score: ev.fitScore, threshold: ev.minFitScore, scoreLabel: "Fit score" };
  return (
    <div
      className={`${CARD} cursor-pointer transition-colors hover:border-primary/40 ${escalations.length ? "border-warning/50" : "border-base-300"}`}
      onClick={openOnClick}
    >
      <CardHead title={subject} line={line}>
        <span className={`${PILL} bg-primary/10 text-primary`}>{ACTION_LABEL[item.action] || item.action}</span>
        <span className="text-xs text-base-content/60">{new Date(item.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</span>
      </CardHead>

      <KeyFacts {...facts} warnings={escalations.map((e) => labels[e] || e)} />
      {item.summary && <p className="line-clamp-2 text-sm text-base-content/70">{item.summary}</p>}

      <CardFooter
        href={href}
        noteOpen={noteOpen || Boolean(note)}
        onNote={() => setNoteOpen((v) => !v)}
        jobLink={
          item.jobId &&
          showJob && (
            <Link
              href={jobHref(item.jobId)}
              className={`${BTN.ghost} px-2`}
              title="Open the job"
              aria-label={`Open the job ${item.jobTitle || ""}`.trim()}
              onClick={(e) => {
                if (!sample) return;
                e.preventDefault();
                toast("Sample request: real requests open their job here");
              }}
            >
              <ExternalLink size={15} />
            </Link>
          )
        }
      >
        {choicesFor(item).map((c) => (
          <button
            key={c.label}
            className={c.primary ? BTN.primary : c.ghost ? BTN.ghost : BTN.outline}
            disabled={busy}
            onClick={() => onDecide(item, { decision: c.decision, choice: c.choice, note })}
          >
            {c.label}
          </button>
        ))}
      </CardFooter>
      {(noteOpen || note) && (
        <input
          id={`note-${item.id}`}
          aria-label="Note for the record"
          className="h-9 w-full rounded-lg border border-base-300 bg-base-100 px-3 text-sm outline-none transition-colors placeholder:text-base-content/50 focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200"
          placeholder="Note for the record (optional): saved with your decision"
          value={note}
          maxLength={500}
          autoFocus={!note}
          onChange={(e) => setNote(e.target.value)}
        />
      )}
    </div>
  );
}

// Final decisions for jobs no agent manages (the Phase 7 queue)
function DecisionCard({ row, busy, onDecide }) {
  const href = decisionHref(row.id, "final");
  const openOnClick = useOpenOnClick(href);
  const fa = row.finalAnalysis || {};
  const suggestion = fa.suggestedDecision;
  return (
    <div className={`${CARD} cursor-pointer border-base-300 transition-colors hover:border-primary/40`} onClick={openOnClick}>
      <CardHead title={row.name} line={[row.jobTitle, row.email].filter(Boolean).join(" · ")}>
        <span className={`${PILL} bg-primary/10 text-primary`}>Final decision</span>
      </CardHead>
      <KeyFacts score={row.finalScore} scoreLabel="Final score" suggestion={suggestionLabel(suggestion) || "–"} />
      {fa.summary && <p className="line-clamp-2 text-sm text-base-content/70">{fa.summary}</p>}

      <CardFooter href={href}>
        {suggestion && suggestion !== NEEDS_REVIEW && (
          <button className={BTN.primary} disabled={busy} onClick={() => onDecide(row, suggestion)}>
            Accept: {STATUS_META[suggestion]?.label}
          </button>
        )}
        {/* The other choices, without repeating the one the Accept button already gives */}
        {suggestion !== CANDIDATE_STATUS.FINAL_SHORTLISTED && (
          <button className={BTN.outline} disabled={busy} onClick={() => onDecide(row, CANDIDATE_STATUS.FINAL_SHORTLISTED)}>
            {STATUS_META[CANDIDATE_STATUS.FINAL_SHORTLISTED].label}
          </button>
        )}
        {suggestion !== CANDIDATE_STATUS.FINAL_REJECTED && (
          <button className={BTN.outline} disabled={busy} onClick={() => onDecide(row, CANDIDATE_STATUS.FINAL_REJECTED)}>
            Not selected
          </button>
        )}
      </CardFooter>
    </div>
  );
}

/**
 * @param jobId         one job only (its workspace); every job when null
 * @param refreshKey    re-read when it changes
 * @param onCountChange told how many items wait for the person, whenever that number changes
 * @param showSummary   number tiles above the queue (the Decisions page)
 * @param sample        made-up { actions, decisions, labels } shown instead of the server's; deciding one only
 *                      removes it from the screen, and Refresh brings them all back
 */
export default function HiringDecisions({ jobId: fixedJobId = null, refreshKey = 0, onCountChange, showSummary = false, sample = null }) {
  // The agent's requests, the final-decision queue and the running agents, in the shared cache: the queue
  // shows at once when you come back and keeps refreshing (faster while an agent is starting or working)
  const queryClient = useQueryClient();
  const refresh = useHiringRefresh();
  const only = fixedJobId ? `?jobId=${fixedJobId}` : "";
  const live = ["queued", "running", "waiting", "paused_at_checkpoint", "paused"];
  const runsQuery = useQuery({
    queryKey: hiringKeys.agentRuns,
    queryFn: () => getJson("/api/agents/runs?pipeline=recruiter").catch(() => ({ runs: [] })),
    enabled: !sample,
    staleTime: HIRING_STALE_MS,
  });
  const activeRuns = sample ? [] : (runsQuery.data?.runs || []).filter((r) => live.includes(r.status) && (!fixedJobId || r.jobId === fixedJobId));
  // Look again quickly while an agent is starting or working, so a request shows up as soon as it exists
  const busyAgent = activeRuns.some((r) => r.status === "queued" || r.status === "running");
  const every = busyAgent ? 4000 : POLL_MS;
  const actionsQuery = useQuery({
    queryKey: hiringKeys.agentActions(fixedJobId),
    queryFn: () => getJson(`/api/agents/actions${only}`),
    enabled: !sample,
    staleTime: HIRING_STALE_MS,
    refetchInterval: every,
  });
  const decisionsQuery = useQuery({
    queryKey: hiringKeys.decisions(fixedJobId),
    queryFn: () => getJson(`/api/hiring/decisions${only}`),
    enabled: !sample,
    staleTime: HIRING_STALE_MS,
    refetchInterval: every,
  });
  useEffect(() => {
    if (runsQuery.isSuccess) runsQuery.refetch();
  }, [actionsQuery.dataUpdatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadError = actionsQuery.error || decisionsQuery.error;
  useEffect(() => {
    if (loadError) toast.error(loadError.message);
  }, [loadError]);

  // Sample requests change on this screen only; Refresh brings them back
  const [sampleState, setSampleState] = useState(sample ? { actions: sample.actions, decisions: sample.decisions } : null);
  const loading = !sample && (actionsQuery.isPending || decisionsQuery.isPending);
  const actions = useMemo(() => (sample ? sampleState?.actions || [] : actionsQuery.data?.actions || []), [sample, sampleState, actionsQuery.data]);
  const decisions = useMemo(
    () => (sample ? sampleState?.decisions || [] : decisionsQuery.data?.decisions || []),
    [sample, sampleState, decisionsQuery.data],
  );
  const labels = sample ? sample.labels || {} : actionsQuery.data?.escalationLabels || {};
  // Candidates whose request was approved but not carried out yet: never offered twice
  const inProgress = useMemo(() => new Set(sample ? [] : actionsQuery.data?.inProgressCandidateIds || []), [sample, actionsQuery.data]);
  const setActions = (update) =>
    sample
      ? setSampleState((st) => ({ ...st, actions: update(st.actions) }))
      : queryClient.setQueryData(hiringKeys.agentActions(fixedJobId), (d) => (d ? { ...d, actions: update(d.actions || []) } : d));
  const setDecisions = (update) =>
    sample
      ? setSampleState((st) => ({ ...st, decisions: update(st.decisions) }))
      : queryClient.setQueryData(hiringKeys.decisions(fixedJobId), (d) => (d ? { ...d, decisions: update(d.decisions || []) } : d));
  const markInProgress = (candidateId) =>
    queryClient.setQueryData(hiringKeys.agentActions(fixedJobId), (d) =>
      d ? { ...d, inProgressCandidateIds: [...(d.inProgressCandidateIds || []), candidateId] } : d,
    );
  const load = () => {
    if (sample) return setSampleState({ actions: sample.actions, decisions: sample.decisions });
    actionsQuery.refetch();
    decisionsQuery.refetch();
    runsQuery.refetch();
  };
  // The workspace bumps refreshKey when the agent has moved things on
  const firstKey = useRef(refreshKey);
  useEffect(() => {
    if (refreshKey !== firstKey.current) load();
  }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [jobFilter, setJobFilter] = useState(fixedJobId || "all");
  const [tab, setTab] = useState(null); // the open tab of requests
  const [busyIds, setBusyIds] = useState(new Set());

  const setBusy = (ids, on) =>
    setBusyIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });

  const decideAction = async (item, { decision, choice, note }) => {
    if (sample) {
      setActions((prev) => prev.filter((a) => a.id !== item.id));
      toast.success(decision === "approve" ? "Approved (sample data)" : "Dismissed (sample data)");
      return;
    }
    setBusy([item.id], true);
    try {
      const res = await fetch(`/api/agents/actions/${item.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, choice, note: note || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save your decision");
      setActions((prev) => prev.filter((a) => a.id !== item.id));
      if (decision === "approve" && item.candidateId) markInProgress(item.candidateId);
      refresh("decisions");
      toast.success(decision === "approve" ? "Approved. The agent will carry it out in a moment." : "Dismissed");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy([item.id], false);
    }
  };

  const bulkApprove = async (items) => {
    if (sample) {
      const ids = new Set(items.map((i) => i.id));
      setActions((prev) => prev.filter((a) => !ids.has(a.id)));
      toast.success(`Approved ${items.length} (sample data)`);
      return;
    }
    const ids = items.map((i) => i.id);
    setBusy(ids, true);
    try {
      const res = await fetch("/api/agents/actions/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, decision: "approve" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bulk approval failed");
      toast.success(`Approved ${data.decided}${data.skipped ? `, ${data.skipped} left for you to review` : ""}`);
      refresh("decisions");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(ids, false);
    }
  };

  const decideLegacy = async (row, decision) => {
    if (sample) {
      setDecisions((prev) => prev.filter((d) => d.id !== row.id));
      toast.success(`Moved to ${STATUS_META[decision]?.label || decision} (sample data)`);
      return;
    }
    setBusy([row.id], true);
    try {
      const res = await fetch(`/api/hiring/candidates/${row.id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save the decision");
      setDecisions((prev) => prev.filter((d) => d.id !== row.id));
      refresh("decisions");
      toast.success(`Moved to ${STATUS_META[decision]?.label || decision}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy([row.id], false);
    }
  };

  const jobs = useMemo(() => {
    const map = new Map();
    actions.forEach((a) => a.jobId && map.set(a.jobId, a.jobTitle));
    decisions.forEach((d) => map.set(d.jobId, d.jobTitle));
    return [...map.entries()].map(([id, title]) => ({ id, title }));
  }, [actions, decisions]);

  const visible = actions.filter((a) => jobFilter === "all" || a.jobId === jobFilter);
  const attention = visible.filter((a) => (a.escalations || []).length > 0);
  const routine = visible.filter((a) => !(a.escalations || []).length);
  // Candidates the agent is already asking about are not shown twice
  const agentCandidates = new Set([...actions.map((a) => a.candidateId).filter(Boolean), ...inProgress]);
  const legacy = decisions.filter((d) => !agentCandidates.has(d.id) && (jobFilter === "all" || d.jobId === jobFilter));
  const total = visible.length + legacy.length;

  // Tell the page (only on a real change) so its counts follow what you decide here
  useEffect(() => {
    if (!loading) onCountChange?.(total);
  }, [loading, total, onCountChange]);

  // Tabs: "Needs your attention" first, then each kind of routine request; empty kinds get no tab
  const tabs = [
    {
      key: "attention",
      title: "Needs your attention",
      tab: "Needs attention",
      short: "Attention", // on smaller laptop screens
      icon: ShieldAlert,
      warn: true,
      items: attention,
      extra: [],
    },
    ...SECTIONS.map((section) => ({
      ...section,
      items: routine.filter((a) => section.actions.includes(a.action)),
      extra: section.key === "finals" ? legacy : [],
    })),
  ].filter((t) => t.items.length + t.extra.length > 0);
  // The chosen tab, or the first one with something in it (also when the chosen one has just been emptied)
  const currentTab = tabs.find((t) => t.key === tab) || tabs[0];

  const inSection = (key) => routine.filter((a) => SECTIONS.find((x) => x.key === key).actions.includes(a.action)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {!fixedJobId && (
          <select id="decisions-job-filter" className={SELECT} value={jobFilter} onChange={(e) => setJobFilter(e.target.value)} aria-label="Filter by job">
            <option value="all">All jobs</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </select>
        )}
        {sample && <span className="badge badge-sm border-warning/30 bg-warning/10 font-semibold text-warning">Sample data</span>}
        <span className="flex-1" />
        <button className={`${CONTROL} ${CONTROL_OFF}`} onClick={() => load()}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh
        </button>
      </div>

      {showSummary && (
        <section aria-label="Decision numbers" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          <MetricTile icon={Inbox} label="Waiting" value={total} loading={loading} />
          <MetricTile icon={ShieldAlert} label="Needs attention" value={attention.length} loading={loading} />
          <MetricTile icon={UserCheck} label="Shortlist" value={inSection("shortlist")} loading={loading} />
          <MetricTile icon={Send} label="Invites" value={inSection("invites")} loading={loading} />
          <MetricTile icon={Award} label="Final decisions" value={inSection("finals") + legacy.length} loading={loading} />
        </section>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin text-primary" size={24} />
        </div>
      ) : total === 0 ? (
        <div
          className={`flex flex-col items-center text-center ${
            // Inside a job the queue already sits in a panel: no second card around the message
            fixedJobId ? "px-4 py-8" : "rounded-2xl border border-base-300 bg-base-100 px-6 py-14 [[data-theme=reachly-dark]_&]:bg-base-200"
          }`}
        >
          <IconChip icon={CheckCircle2} size="lg" />
          <p className="mt-4 text-lg font-bold tracking-tight">Nothing waiting for you</p>
          {activeRuns.length > 0 ? (
            <div className="mx-auto mt-3 w-full max-w-xl space-y-2 text-left">
              <p className="text-center text-sm text-base-content/70">
                Your hiring {activeRuns.length === 1 ? "agent is" : "agents are"} on it. It asks here when it needs you.
              </p>
              {activeRuns.map((run) => (
                <Link
                  key={run.id}
                  href={jobHref(run.jobId)}
                  className="block rounded-xl border border-base-300 bg-base-100 px-4 py-3 transition-colors hover:border-primary/40 [[data-theme=reachly-dark]_&]:bg-base-200"
                >
                  <p className="text-sm font-semibold">
                    {run.activity?.jobTitle ? `${run.activity.jobTitle}: ` : ""}
                    {run.activity?.headline || run.status}
                  </p>
                  {run.activity?.detail && <p className="mt-0.5 text-xs text-base-content/70">{run.activity.detail}</p>}
                </Link>
              ))}
            </div>
          ) : (
            <p className="mx-auto mt-1 max-w-md text-sm text-base-content/70">
              When your hiring agent needs an approval, or a candidate finishes their interview, it will show up here.{" "}
              {fixedJobId ? (
                "Start the agent from this job's header."
              ) : (
                <Link href={JOBS_PATH} className="font-semibold text-primary hover:underline">
                  Start an agent from a job
                </Link>
              )}
            </p>
          )}
        </div>
      ) : (
        <>
          {/* One tab per kind of request; only the kinds that have something waiting */}
          <div
            role="tablist"
            aria-label="Kinds of request"
            // Phones: tabs wrap. From md up: one row, the tabs sharing the width equally
            className="flex flex-wrap gap-2 md:grid md:[grid-template-columns:repeat(var(--tab-count),minmax(0,1fr))]"
            style={{ "--tab-count": tabs.length }}
          >
            {tabs.map((t) => {
              const on = t.key === currentTab?.key;
              const Icon = t.icon;
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={on}
                  onClick={() => setTab(t.key)}
                  className={`${CONTROL} min-w-0 flex-1 basis-[10rem] justify-center gap-1.5 whitespace-nowrap px-2.5 md:basis-auto md:text-[13px] xl:text-sm ${
                    on ? CONTROL_ON : CONTROL_OFF
                  }`}
                  title={t.title}
                >
                  <Icon className="h-4 w-4 shrink-0 md:hidden xl:block" aria-hidden="true" />
                  <span className={`truncate ${t.short ? "md:hidden xl:inline" : ""}`}>{t.tab || t.title}</span>
                  {t.short && <span className="hidden truncate md:inline xl:hidden">{t.short}</span>}
                  <span
                    className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-xs tabular-nums ${
                      on
                        ? "bg-white/20"
                        : t.warn
                          ? "bg-warning/15 text-warning"
                          : "bg-base-200 text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300/40"
                    }`}
                  >
                    {t.items.length + t.extra.length}
                  </span>
                </button>
              );
            })}
          </div>

          {currentTab && (
            <section role="tabpanel" aria-label={currentTab.title} className="space-y-3">
              {currentTab.bulk && currentTab.items.length > 1 && (
                <div className="flex justify-end">
                  <button
                    className={`${CONTROL} ${CONTROL_OFF}`}
                    disabled={currentTab.items.some((i) => busyIds.has(i.id))}
                    onClick={() => bulkApprove(currentTab.items)}
                  >
                    <Bot className="h-4 w-4" aria-hidden="true" /> Approve all {currentTab.items.length} as proposed
                  </button>
                </div>
              )}
              {currentTab.items.map((item) => (
                <RequestCard
                  key={item.id}
                  item={item}
                  labels={labels}
                  busy={busyIds.has(item.id)}
                  onDecide={decideAction}
                  showJob={!fixedJobId}
                  sample={Boolean(sample)}
                />
              ))}
              {currentTab.extra.map((row) => (
                <DecisionCard key={row.id} row={row} busy={busyIds.has(row.id)} onDecide={decideLegacy} />
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}
