"use client";

// Talent Rediscovery (libs/hiring/talent-pool.js): past applicants from the recruiter's other jobs whose resume
// proves this job's required skills. One click adds them here; the normal AI screening takes it from there.
// Shown at the top of the job's Screening step only when there is someone worth a look.

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Loader2, Sparkles, UserPlus, Check, X } from "lucide-react";
import toast from "react-hot-toast";
import { HIRING_STALE_MS, getJson, useHiringRefresh } from "./hiringQueries";

const CARD =
  "overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/[0.06] via-base-100 to-base-100 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:from-primary/10 [[data-theme=reachly-dark]_&]:via-base-200 [[data-theme=reachly-dark]_&]:to-base-200";
const PILL = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold";
const TONES = {
  success: "bg-success/15 text-success",
  info: "bg-info/15 text-info",
  neutral: "bg-base-200 text-base-content/70",
};

export const talentPoolKey = (jobId) => ["hiring", "job", jobId, "talent-pool"];

function MatchMeter({ percent }) {
  const color = percent >= 85 ? "text-success" : percent >= 65 ? "text-primary" : "text-warning";
  return (
    <div className={`radial-progress shrink-0 text-xs font-bold ${color}`} style={{ "--value": percent, "--size": "2.75rem", "--thickness": "4px" }} role="progressbar" aria-valuenow={percent} aria-label={`${percent}% of the required skills`}>
      {percent}%
    </div>
  );
}

function MatchRow({ match, selected, onToggle, onAdd, adding }) {
  return (
    <li className="flex flex-col gap-3 border-t border-base-300/70 px-4 py-3 sm:flex-row sm:items-center">
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
        <input type="checkbox" className="checkbox checkbox-primary checkbox-sm mt-3" checked={selected} onChange={onToggle} disabled={adding} />
        <MatchMeter percent={match.matchPercent} />
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{match.name}</span>
            <span className={`${PILL} ${TONES[match.highlight?.tone] || TONES.neutral}`}>{match.highlight?.text}</span>
          </div>
          <p className="text-xs text-base-content/60">
            Applied for <span className="font-medium text-base-content/80">{match.fromJob}</span> · last status {match.lastStatus}
            {match.yearsExperience != null && ` · ${match.yearsExperience} yrs experience`}
          </p>
          <div className="flex flex-wrap gap-1">
            {match.matched.map((skill) => (
              <span key={skill} className={`${PILL} bg-success/10 text-success`}><Check className="h-3 w-3" />{skill}</span>
            ))}
            {match.missing.map((skill) => (
              <span key={skill} className={`${PILL} bg-base-200 text-base-content/50`}><X className="h-3 w-3" />{skill}</span>
            ))}
          </div>
        </div>
      </label>
      <button type="button" className="btn btn-sm btn-outline btn-primary shrink-0" onClick={onAdd} disabled={adding}>
        <UserPlus className="h-4 w-4" /> Add to this job
      </button>
    </li>
  );
}

export default function TalentRediscovery({ jobId, sample = false }) {
  const refresh = useHiringRefresh();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [adding, setAdding] = useState(false);

  const { data, refetch } = useQuery({
    queryKey: talentPoolKey(jobId),
    queryFn: () => getJson(`/api/hiring/jobs/${jobId}/talent-pool`),
    staleTime: HIRING_STALE_MS,
    enabled: Boolean(jobId) && !sample,
  });

  const matches = data?.matches || [];
  // Nothing worth a look (or sample data on screen): stay out of the way
  if (sample || !matches.length) return null;

  const toggle = (id) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  async function add(ids) {
    setAdding(true);
    try {
      const res = await fetch(`/api/hiring/jobs/${jobId}/talent-pool`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateIds: ids }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not add them");
      const n = body.added?.length || 0;
      if (n) toast.success(`${n === 1 ? body.added[0].name : `${n} people`} added to this job. The AI screening has started.`);
      else toast(`Nobody new to add: ${body.skipped?.[0]?.reason || "already in this job"}.`);
      setSelected(new Set());
      await Promise.all([refresh("candidates", jobId), refetch()]);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setAdding(false);
    }
  }

  const best = matches[0];
  return (
    <section className={CARD} aria-label="Talent Rediscovery">
      <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary"><Sparkles className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">
            Talent Rediscovery: {matches.length} past applicant{matches.length === 1 ? "" : "s"} fit this job
          </span>
          <span className="block truncate text-xs text-base-content/60">
            From your other jobs, matched on this job&apos;s required skills. Best: {best.name}, {best.matchPercent}% of the skills.
          </span>
        </span>
        {open ? <ChevronUp className="h-5 w-5 text-base-content/50" /> : <ChevronDown className="h-5 w-5 text-base-content/50" />}
      </button>

      {open && (
        <div>
          <ul>
            {matches.map((match) => (
              <MatchRow
                key={match.candidateId}
                match={match}
                selected={selected.has(match.candidateId)}
                onToggle={() => toggle(match.candidateId)}
                onAdd={() => add([match.candidateId])}
                adding={adding}
              />
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-base-300/70 bg-base-200/40 px-4 py-3">
            <p className="text-xs text-base-content/60">
              Added people go through this job&apos;s screening and shortlist like any applicant; their old job is unchanged.
            </p>
            <button type="button" className="btn btn-sm btn-primary" disabled={adding || !selected.size} onClick={() => add([...selected])}>
              {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              Add selected{selected.size ? ` (${selected.size})` : ""}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
