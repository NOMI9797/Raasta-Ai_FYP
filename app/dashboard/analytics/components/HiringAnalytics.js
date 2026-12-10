"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Briefcase, Users, Gauge, Star, Mic, Trophy, AlertCircle, Filter, CalendarDays, Layers, Globe, ListChecks } from "lucide-react";
import { jobHref } from "@/libs/hiring/job-tabs";
import { CONTROL, CONTROL_ON, IconChip, MetricTile, TABLE_HEAD_ROW, TABLE_PANEL, TABLE_ROW } from "@/components/ui/dashboard";
import { sourceLabel } from "@/components/hiring/sourceLabel";
import { BarRow, Panel, shortDay } from "./parts";


export function useHiringAnalytics() {
  return useQuery({
    queryKey: ["hiring-analytics"],
    queryFn: async () => {
      const res = await fetch("/api/hiring/analytics");
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to load hiring analytics");
      return data.analytics;
    },
    staleTime: 60 * 1000,
  });
}

function Skeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="skeleton h-[7.5rem] rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="skeleton h-72 rounded-2xl" />
        <div className="skeleton h-72 rounded-2xl" />
      </div>
    </div>
  );
}

/** Applications per day: thin bars on a baseline, the day and count shown on hover (or focus). */
function Timeline({ timeline }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...timeline.map((d) => d.applications));
  const total = timeline.reduce((n, d) => n + d.applications, 0);
  const shown = hover != null ? timeline[hover] : null;
  const ticks = [max, Math.round(max / 2), 0].filter((v, i, a) => a.indexOf(v) === i);

  return (
    <div>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <p className="text-2xl font-semibold tabular-nums text-base-content/85">
          {shown ? shown.applications : total}
          <span className="ml-2 text-xs font-medium text-base-content/55">
            {shown ? `application${shown.applications === 1 ? "" : "s"} on ${shortDay(shown.date)}` : "in the last 14 days"}
          </span>
        </p>
      </div>
      <div className="flex gap-3">
        <div className="flex h-48 flex-col justify-between py-px text-right text-[10px] tabular-nums text-base-content/45" aria-hidden="true">
          {ticks.map((t) => <span key={t}>{t}</span>)}
        </div>
        <div className="relative h-48 flex-1">
          {/* Recessive grid: top, middle, baseline */}
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden="true">
            <div className="border-t border-dashed border-base-300/80" />
            <div className="border-t border-dashed border-base-300/80" />
            <div className="border-t border-base-300" />
          </div>
          <div className="relative flex h-full items-end gap-1.5" role="img" aria-label="Applications per day for the last 14 days" onMouseLeave={() => setHover(null)}>
            {timeline.map((d, i) => (
              <button
                key={d.date}
                type="button"
                className="flex h-full flex-1 items-end focus:outline-none"
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${shortDay(d.date)}: ${d.applications} application${d.applications === 1 ? "" : "s"}`}
                title={`${d.date}: ${d.applications} application${d.applications === 1 ? "" : "s"}`}
              >
                <span
                  className={`block w-full rounded-t-[4px] transition-colors ${d.applications ? (hover === i ? "bg-primary" : "bg-primary/75") : "bg-base-300"}`}
                  style={{ height: d.applications ? `${Math.max(4, (d.applications / max) * 100)}%` : "2px" }}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2 flex justify-between pl-6 text-[11px] text-base-content/50">
        <span>{shortDay(timeline[0]?.date)}</span>
        <span>{shortDay(timeline.at(-1)?.date)}</span>
      </div>
    </div>
  );
}

export default function HiringAnalytics() {
  const { data, isLoading, error } = useHiringAnalytics();

  if (isLoading) return <Skeleton />;
  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-error/30 bg-error/[0.06] px-5 py-3 text-sm text-error" role="alert">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{error.message}</span>
      </div>
    );
  }

  const { totals, stages, sources, timeline, byJob } = data;

  if (totals.jobs === 0) {
    return (
      <div className={`flex flex-col items-center px-6 py-14 text-center ${TABLE_PANEL}`}>
        <IconChip icon={Briefcase} size="lg" />
        <p className="mt-4 text-lg font-bold tracking-tight">No hiring data yet</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-base-content/70">Create a job and share its apply link to start collecting applicants.</p>
        <Link href="/dashboard/recruiter/jobs" className={`${CONTROL} ${CONTROL_ON} mt-6`}>
          Go to Jobs
        </Link>
      </div>
    );
  }

  const funnel = [
    { label: "Applied", value: totals.applied },
    { label: "Screened", value: totals.screened },
    { label: "Shortlisted", value: totals.shortlisted },
    { label: "Interviewed", value: totals.interviewed },
    { label: "Final shortlist", value: totals.final },
    { label: "Hired", value: totals.hired },
  ];
  const funnelMax = Math.max(1, totals.applied);
  const sourceTotal = Math.max(1, sources.reduce((n, s) => n + s.count, 0));
  const stageMax = Math.max(1, ...stages.map((s) => s.count));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <MetricTile icon={Briefcase} label="Jobs" value={totals.jobs} sub={`${totals.publishedJobs} published`} />
        <MetricTile icon={Users} label="Applicants" value={totals.applied} sub="across all jobs" />
        <MetricTile icon={Gauge} label="Avg. fit score" value={totals.avgFitScore ?? "—"} sub={`${totals.screened} screened`} />
        <MetricTile icon={Star} label="Shortlist rate" value={`${totals.shortlistRate}%`} sub="of screened candidates" />
        <MetricTile icon={Trophy} label="Hired" value={totals.hired} sub={`${totals.hireRate}% of applicants`} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Hiring funnel" icon={Filter}>
          <ul className="space-y-4">
            {funnel.map((step, i) => {
              const prev = i > 0 ? funnel[i - 1].value : null;
              const conversion = prev ? Math.round((step.value / prev) * 100) : null;
              return (
                <BarRow
                  key={step.label}
                  label={step.label}
                  value={step.value}
                  extra={conversion != null ? `${conversion}% of previous` : null}
                  share={(step.value / funnelMax) * 100}
                  tone={step.label === "Hired" ? "success" : "primary"}
                />
              );
            })}
          </ul>
        </Panel>

        <Panel title="Applications, last 14 days" icon={CalendarDays}>
          <Timeline timeline={timeline} />
        </Panel>

        <Panel title="Candidates by stage" icon={Layers}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {stages.map((s) => (
              <div key={s.stage} className="rounded-xl border border-base-300 px-4 py-3">
                <p className="text-xs font-medium text-base-content/60">{s.label}</p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-base-content/85">{s.count}</p>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-base-200 [[data-theme=reachly-dark]_&]:bg-base-300/60">
                  <div className="h-full rounded-full bg-primary/70" style={{ width: `${(s.count / stageMax) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Where applicants come from" icon={Globe}>
          {sources.length === 0 ? (
            <p className="py-6 text-center text-sm text-base-content/60">No applicants yet.</p>
          ) : (
            <ul className="space-y-4">
              {sources.map((s) => (
                <BarRow
                  key={s.source}
                  label={s.source === "direct" ? "Apply form" : sourceLabel(s.source)}
                  value={s.count}
                  extra={`${Math.round((s.count / sourceTotal) * 100)}%`}
                  share={(s.count / sourceTotal) * 100}
                />
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="By job" icon={ListChecks} bodyClassName="">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr className={TABLE_HEAD_ROW}>
                <th className="pl-5">Job</th>
                <th className="text-right">Applied</th>
                <th className="text-right">Shortlisted</th>
                <th className="text-right">Interviewed</th>
                <th className="text-right">Hired</th>
                <th className="pr-5 text-right">Avg. fit</th>
              </tr>
            </thead>
            <tbody className="text-sm tabular-nums">
              {byJob.map((j) => (
                <tr key={j.jobId} className={TABLE_ROW}>
                  <td className="pl-5">
                    <Link href={jobHref(j.jobId)} className="font-semibold text-base-content hover:text-primary">
                      {j.title}
                    </Link>
                    <span className="ml-2 rounded-full bg-base-200 px-2 py-0.5 text-[11px] font-semibold capitalize text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300">{j.status}</span>
                  </td>
                  <td className="text-right">{j.applied}</td>
                  <td className="text-right">{j.shortlisted}</td>
                  <td className="text-right">
                    <span className="inline-flex items-center gap-1">
                      <Mic className="h-3 w-3 text-base-content/40" aria-hidden="true" />
                      {j.interviewed}
                    </span>
                  </td>
                  <td className="text-right">{j.hired}</td>
                  <td className="pr-5 text-right font-semibold">{j.avgFitScore ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
