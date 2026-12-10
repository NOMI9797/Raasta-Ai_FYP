"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Bot,
  Briefcase,
  CheckCircle2,
  Hand,
  MessageSquare,
  Mic,
  Plug,
  RefreshCw,
  Rocket,
  Send,
  Settings,
  Target,
  UserCheck,
  Users,
  Zap,
} from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import { CONTROL, CONTROL_OFF, CONTROL_ON, IconChip, MetricTile, SURFACE } from "@/components/ui/dashboard";
import { markNotificationsRead, metaFor, notificationKeys, timeAgo, useNotificationFeed, useNow } from "@/components/layout/notification-utils";
import { JOBS_PATH, jobHref } from "@/libs/hiring/job-tabs";

const OVERVIEW_KEY = ["dashboard-overview"];

async function fetchOverview() {
  const res = await fetch("/api/dashboard/overview", { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Couldn't load your overview");
  return data;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
const formatDate = (value) =>
  new Date(value).toLocaleDateString([], {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const JOB_BADGE = {
  published: "badge-success",
  draft: "badge-ghost",
  closed: "badge-neutral",
};
const CAMPAIGN_BADGE = {
  active: "badge-success",
  draft: "badge-ghost",
  completed: "badge-info",
};

export default function HomePage() {
  const { data: session, status: sessionStatus } = useSession();
  const [chosenTab, setChosenTab] = useState(null);

  const modes = Array.isArray(session?.user?.modes) ? session.user.modes : [];
  const isAdmin = session?.user?.role === "admin";
  const sessionRecruiter = isAdmin || modes.includes("recruiter");
  const sessionSales = isAdmin || modes.includes("sales");

  const overview = useQuery({
    queryKey: OVERVIEW_KEY,
    queryFn: fetchOverview,
    enabled: sessionStatus === "authenticated",
    refetchInterval: 60 * 1000,
    refetchOnWindowFocus: true,
    staleTime: 15 * 1000,
  });
  const { recruiter, sales } = overview.data || {};
  const loading = sessionStatus === "loading" || overview.isLoading;

  const showHiring = sessionRecruiter && (loading || recruiter);
  const showSales = sessionSales && (loading || sales);

  // While loading show skeletons; afterwards only the workspaces the server says this user has, one tab each
  const tabs = [showHiring && { key: "hiring", label: "Hiring", icon: Briefcase }, showSales && { key: "sales", label: "Sales", icon: Target }].filter(Boolean);
  const activeTab = tabs.some((t) => t.key === chosenTab) ? chosenTab : tabs[0]?.key;

  return (
    <DashboardShell title="Home" activeSection="home">
      <div className="min-h-full w-full space-y-6 p-4 md:p-6">
        {overview.isError && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl border border-error/25 bg-error/5 px-5 py-3">
            <AlertTriangle className="hidden h-4 w-4 shrink-0 text-error sm:block" aria-hidden="true" />
            <p className="min-w-0 flex-1 basis-64 text-sm text-base-content/80">
              <span className="font-semibold text-base-content">{overview.error.message}.</span> The numbers below may be missing.
            </p>
            <button className="btn btn-sm gap-1 border-base-300 bg-base-100" onClick={() => overview.refetch()} disabled={overview.isFetching}>
              <RefreshCw className={`h-4 w-4 ${overview.isFetching ? "animate-spin" : ""}`} aria-hidden="true" /> Retry
            </button>
          </div>
        )}

        {!loading && (
          <GetStartedCard
            showRecruiter={sessionRecruiter && recruiter && recruiter.jobs.total === 0}
            showSales={sessionSales && sales && sales.campaigns.total === 0}
          />
        )}

        {/* One tab per workspace, full width, so both columns below start on the same line */}
        {/* One tab per workspace on the left; the two main actions on the right */}
        {tabs.length > 0 && (
          <WorkspaceTabs
            tabs={tabs}
            active={activeTab}
            onChange={setChosenTab}
            actions={
              <>
                {sessionSales && (
                  <Link href="/dashboard/sales/campaigns" className={`${CONTROL} ${CONTROL_OFF}`}>
                    <Target className="h-4 w-4" aria-hidden="true" /> Campaigns
                  </Link>
                )}
                {sessionRecruiter && (
                  <Link href="/dashboard/recruiter/jobs" className={`${CONTROL} ${CONTROL_OFF}`}>
                    <Briefcase className="h-4 w-4" aria-hidden="true" /> Jobs
                  </Link>
                )}
              </>
            }
          />
        )}

        {/* The workspace on the left; what needs you on the right (below on smaller screens) */}
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="min-w-0 space-y-4">
            {activeTab === "hiring" && (
              <div role="tabpanel" id="home-panel-hiring" aria-labelledby="home-tab-hiring" className="space-y-4">
                <HiringSection data={recruiter} loading={loading} />
              </div>
            )}
            {activeTab === "sales" && (
              <div role="tabpanel" id="home-panel-sales" aria-labelledby="home-tab-sales" className="space-y-4">
                <SalesSection data={sales} loading={loading} />
              </div>
            )}
          </div>
          <aside className="min-w-0 space-y-4 xl:sticky xl:top-6" aria-label="What needs you">
            {showHiring && <AttentionCard data={recruiter} loading={loading} />}
            <ActivityCard />
            <ShortcutsCard showRecruiter={sessionRecruiter} showSales={sessionSales} />
          </aside>
        </div>
      </div>
    </DashboardShell>
  );
}

/* ---------- shared pieces ---------- */

// Colours for the attention counts only (an expired invite should read differently from a new application).
// Full class names so Tailwind keeps them.
const TONES = {
  primary: "bg-primary/10 text-primary",
  secondary: "bg-secondary/10 text-secondary",
  accent: "bg-accent/10 text-accent",
  success: "bg-success/10 text-success",
  info: "bg-info/10 text-info",
  warning: "bg-warning/10 text-warning",
  error: "bg-error/10 text-error",
};

function WorkspaceTabs({ tabs, active, onChange, actions }) {
  const onKeyDown = (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const index = tabs.findIndex((t) => t.key === active);
    const next = tabs[(index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    onChange(next.key);
    document.getElementById(`home-tab-${next.key}`)?.focus();
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div role="tablist" aria-label="Workspace" className="flex gap-2" onKeyDown={onKeyDown}>
        {tabs.map(({ key, label, icon: Icon }) => {
          const selected = key === active;
          return (
            <button
              key={key}
              id={`home-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`home-panel-${key}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(key)}
              className={`${CONTROL} ${selected ? CONTROL_ON : CONTROL_OFF}`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" /> {label}
            </button>
          );
        })}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

// Every card on Home: an icon chip and a bold title in the header, then the content.
// `flush` lets lists and tables run edge to edge.
function Panel({ title, icon, action, children, flush = false, center = false, as: Tag = "section", className = "", ...rest }) {
  return (
    <Tag className={`flex flex-col overflow-hidden ${SURFACE} ${className}`} {...rest}>
      <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon && <IconChip icon={icon} size="sm" />}
          <h2 className="truncate text-base font-bold tracking-tight">{title}</h2>
        </div>
        {action}
      </div>
      <div className={`flex-1 ${flush ? "border-t border-base-300" : "px-5 pb-5 pt-1"} ${center ? "flex flex-col justify-center" : ""}`}>{children}</div>
    </Tag>
  );
}

function PanelLink({ href, children }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-sm font-semibold text-primary transition-colors hover:bg-primary/5"
    >
      {children} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  );
}

function EmptyState({ icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center px-5 py-8 text-center">
      {icon && <IconChip icon={icon} size="lg" />}
      {title && <p className="mt-3 text-sm font-semibold">{title}</p>}
      {text && <p className="mx-auto mt-1 max-w-md text-sm text-base-content/70">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function Skeletons({ count, height = "h-10" }) {
  return (
    <div className="space-y-2 px-5 py-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`skeleton w-full ${height}`} />
      ))}
    </div>
  );
}

function MetricGrid({ label, children }) {
  return (
    <section aria-label={label} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {children}
    </section>
  );
}

/* ---------- first visit ---------- */

// Shown until the first job or campaign exists: the whole flow in three steps, each with one clear action.
function GetStartedCard({ showRecruiter, showSales }) {
  if (!showRecruiter && !showSales) return null;
  const flows = [
    showRecruiter && {
      key: "hiring",
      icon: Briefcase,
      title: "Hire with AI",
      steps: [
        ["Create a job", "Describe the role; Raasta writes the post."],
        ["Publish and collect applications", "Share the apply link or post on LinkedIn, Rozee.pk and Indeed."],
        ["Let AI screen and interview", "Resumes are scored, the best are invited to the Raasta AI Interviewer."],
      ],
      cta: {
        href: "/dashboard/recruiter/jobs",
        label: "Create your first job",
      },
    },
    showSales && {
      key: "sales",
      icon: Target,
      title: "Find clients with AI",
      steps: [
        ["Create a campaign", "Who you want to reach and on which platforms."],
        ["Find and research leads", "People on LinkedIn or companies hiring on job boards."],
        ["Send AI-written outreach", "Review the messages, then invite and follow up."],
      ],
      cta: {
        href: "/dashboard/sales/campaigns",
        label: "Create your first campaign",
      },
    },
  ].filter(Boolean);

  return (
    <Panel title="Get started" icon={Rocket}>
      <p className="text-sm text-base-content/65">Three steps to your first results. You can do each by hand or let the agent run them.</p>
      <div className={`mt-4 grid gap-4 ${flows.length > 1 ? "md:grid-cols-2" : ""}`}>
        {flows.map(({ key, icon, title, steps, cta }) => (
          <div key={key} className="rounded-xl border border-base-200 p-4">
            <div className="flex items-center gap-2.5">
              <IconChip icon={icon} />
              <p className="text-sm font-bold">{title}</p>
            </div>
            <ol className="mt-4 space-y-3">
              {steps.map(([head, hint], i) => (
                <li key={head} className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-sm font-medium">{head}</p>
                    <p className="text-xs text-base-content/70">{hint}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link href={cta.href} className="btn btn-primary btn-sm mt-4 gap-1">
              {cta.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ))}
      </div>
    </Panel>
  );
}

/* ---------- charts (plain HTML and CSS, no chart library) ---------- */

// Categorical colours for status splits, checked for colour-blind separation in both themes:
// brand indigo, then the reference orange and aqua; each steps for the dark surface.
const SERIES = {
  indigo: "bg-[#4338CA] [[data-theme=reachly-dark]_&]:bg-[#6366F1]",
  orange: "bg-[#f47230] [[data-theme=reachly-dark]_&]:bg-[#e76624]",
  aqua: "bg-[#00b894] [[data-theme=reachly-dark]_&]:bg-[#00a888]",
};

const compact = (n) =>
  new Intl.NumberFormat(undefined, {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n || 0);

// The same colours as strokes, for the SVG donut (it draws with currentColor).
const SERIES_STROKE = {
  indigo: "text-[#4338CA] [[data-theme=reachly-dark]_&]:text-[#6366F1]",
  orange: "text-[#f47230] [[data-theme=reachly-dark]_&]:text-[#e76624]",
  aqua: "text-[#00b894] [[data-theme=reachly-dark]_&]:text-[#00a888]",
};

// Stages that narrow, as a funnel: each stage is a centred bar sized against the first stage,
// drawn over a faint tapered outline so the funnel shape reads even before there is data.
const FUNNEL_SHAPE = [100, 82, 64, 46];
function FunnelChart({ stages, emptyText }) {
  const top = stages[0]?.value || 0;
  return (
    <div>
      <ol className="space-y-2">
        {stages.map(({ label, value }, i) => {
          const shape = FUNNEL_SHAPE[i] ?? 40;
          const width = top ? Math.max((value / top) * shape, value > 0 ? 3 : 0) : 0;
          const share = percent(value, top);
          return (
            <li key={label} className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_4.5rem] items-center gap-4 text-sm">
              <span className="truncate font-medium">{label}</span>
              <div
                className="relative flex h-9 items-center justify-center"
                title={`${label}: ${value}${top ? ` (${share}% of ${stages[0].label.toLowerCase()})` : ""}`}
              >
                <div
                  className="absolute inset-y-0 left-1/2 -translate-x-1/2 rounded-md bg-base-200 [[data-theme=reachly-dark]_&]:bg-base-300/60"
                  style={{ width: `${shape}%` }}
                  aria-hidden="true"
                />
                <div className="relative h-full rounded-md bg-primary transition-[width] duration-500" style={{ width: `${width}%` }} aria-hidden="true" />
              </div>
              <span className="text-right tabular-nums">
                <span className="font-semibold">{compact(value)}</span>
                {i > 0 && top > 0 && <span className="ml-1.5 text-xs text-base-content/70">{share}%</span>}
              </span>
            </li>
          );
        })}
      </ol>
      {!top && emptyText && <p className="mt-4 text-sm text-base-content/70">{emptyText}</p>}
    </div>
  );
}

// A whole split into a few parts: a donut with the total in the middle and a legend naming every part.
function DonutChart({ parts, totalLabel, emptyText }) {
  const total = parts.reduce((sum, p) => sum + (p.value || 0), 0);
  const R = 52;
  const C = 2 * Math.PI * R;
  const shown = parts.filter((p) => p.value > 0);
  const gap = shown.length > 1 ? 2 : 0; // a hairline of surface between segments
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
      <div className="relative h-36 w-36 shrink-0">
        <svg
          viewBox="0 0 128 128"
          className="h-full w-full -rotate-90"
          role="img"
          aria-label={`${parts.map((p) => `${p.label} ${p.value}`).join(", ")} (${total} in total)`}
        >
          <circle
            cx="64"
            cy="64"
            r={R}
            fill="none"
            stroke="currentColor"
            strokeWidth="14"
            className="text-base-200 [[data-theme=reachly-dark]_&]:text-base-300"
          />
          {shown.map((p) => {
            const length = (p.value / total) * C;
            const segment = (
              <circle
                key={p.label}
                cx="64"
                cy="64"
                r={R}
                fill="none"
                stroke="currentColor"
                strokeWidth="14"
                strokeDasharray={`${Math.max(length - gap, 0.5)} ${C}`}
                strokeDashoffset={-offset}
                className={`${SERIES_STROKE[p.series]} transition-opacity hover:opacity-80`}
              >
                <title>{`${p.label}: ${p.value} (${percent(p.value, total)}%)`}</title>
              </circle>
            );
            offset += length;
            return segment;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold leading-none tabular-nums">{compact(total)}</span>
          <span className="mt-1 text-xs text-base-content/70">{total === 0 && emptyText ? emptyText : totalLabel}</span>
        </div>
      </div>
      <ul className="min-w-[10rem] max-w-xs flex-1 space-y-2.5">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2.5 text-sm">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${SERIES[p.series]}`} aria-hidden="true" />
            <span className="flex-1 font-medium">{p.label}</span>
            <span className="font-semibold tabular-nums">{p.value}</span>
            <span className="w-10 text-right text-xs tabular-nums text-base-content/70">{total ? `${percent(p.value, total)}%` : "–"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Several counts side by side: one column per stage on a shared baseline, faint guide lines behind,
// the figure above each column and its name (a link) below.
function ColumnChart({ bars, emptyText }) {
  const max = Math.max(0, ...bars.map((b) => b.value || 0));
  const columns = { gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` };
  return (
    <div>
      <div className="relative">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 top-7 flex flex-col justify-between" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="border-t border-dashed border-base-300" />
          ))}
        </div>
        <ul className="relative grid h-48 gap-3 border-b border-base-300 sm:gap-5" style={columns}>
          {bars.map(({ label, value }) => {
            const height = max ? Math.max((value / max) * 100, value > 0 ? 3 : 0) : 0;
            return (
              <li key={label} className="relative h-full" title={`${label}: ${value}`}>
                <div className="absolute inset-x-0 bottom-0 top-7 flex justify-center">
                  <div className="relative w-full max-w-[56px] self-end" style={{ height: `${height}%` }}>
                    <span className="absolute inset-x-0 -top-6 text-center text-sm font-semibold tabular-nums">{compact(value)}</span>
                    <div className="h-full w-full rounded-t-[4px] bg-primary transition-[height] duration-500 hover:bg-primary/85" />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <ul className="mt-2.5 grid gap-3 sm:gap-5" style={columns}>
        {bars.map(({ label, href }) => (
          <li key={label} className="text-center text-xs font-medium leading-snug sm:text-sm">
            {href ? (
              <Link href={href} className="hover:text-primary">
                {label}
              </Link>
            ) : (
              label
            )}
          </li>
        ))}
      </ul>
      {!max && emptyText && <p className="mt-4 text-sm text-base-content/70">{emptyText}</p>}
    </div>
  );
}

// A single ratio as a half-circle gauge with the figure in the middle.
function Gauge({ value, caption }) {
  const clamped = Math.min(Math.max(value || 0, 0), 100);
  const arc = "M10 60 A50 50 0 0 1 110 60";
  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[220px]">
        <svg viewBox="0 0 120 68" className="w-full" role="img" aria-label={`${clamped}%`}>
          <path d={arc} fill="none" stroke="currentColor" strokeWidth="12" strokeLinecap="round" pathLength="100" className="text-primary/15" />
          {clamped > 0 && (
            <path
              d={arc}
              fill="none"
              stroke="currentColor"
              strokeWidth="12"
              strokeLinecap="round"
              pathLength="100"
              strokeDasharray={`${clamped} 100`}
              className="text-primary"
            />
          )}
        </svg>
        <p className="absolute inset-x-0 bottom-0 text-center text-[34px] font-bold leading-none tracking-tight tabular-nums">
          {clamped}
          <span className="ml-0.5 text-xl font-semibold text-base-content/70">%</span>
        </p>
      </div>
      {caption && <p className="mt-3 text-center text-xs text-base-content/70">{caption}</p>}
    </div>
  );
}

function ChartSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-4 w-full" />
      ))}
    </div>
  );
}

/* ---------- hiring ---------- */

// TEMPORARY: sample figures to preview the Hiring funnel and Candidate pipeline charts with data.
// Set SAMPLE_HIRING_CHARTS to false (or delete this block) to show the real numbers again.
const SAMPLE_HIRING_CHARTS = false;
const SAMPLE_FUNNEL = { applied: 120, shortlisted: 48, interviewed: 22, final: 9 };
const SAMPLE_PIPELINE = { unscreened: 34, waitingForShortlist: 18, interviewing: 12, awaitingDecision: 7, hired: 5, expiredInvites: 3 };

function SampleBadge() {
  return <span className="badge badge-sm border-warning/30 bg-warning/10 font-semibold text-warning">Sample data</span>;
}

function HiringSection({ data, loading }) {
  const people = data?.candidates;
  const funnel = people?.funnel;
  const chartFunnel = SAMPLE_HIRING_CHARTS ? SAMPLE_FUNNEL : funnel;
  const chartPeople = SAMPLE_HIRING_CHARTS ? SAMPLE_PIPELINE : people;
  return (
    <>
      <MetricGrid label="Hiring numbers">
        <MetricTile label="Open jobs" icon={Briefcase} value={data?.jobs.open ?? 0} href="/dashboard/recruiter/jobs" loading={loading} />
        <MetricTile label="Candidates" icon={Users} value={people?.total ?? 0} href="/dashboard/recruiter/candidates" loading={loading} />
        <MetricTile label="In interview" icon={Mic} value={people?.interviewing ?? 0} href="/dashboard/recruiter/interviews" loading={loading} />
        <MetricTile label="Finalists" icon={UserCheck} value={funnel?.final ?? 0} href="/dashboard/recruiter/decisions" loading={loading} />
      </MetricGrid>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Panel
          title="Hiring funnel"
          icon={BarChart3}
          className="lg:col-span-3"
          action={
            <span className="flex items-center gap-2">
              {SAMPLE_HIRING_CHARTS && <SampleBadge />}
              <PanelLink href="/dashboard/analytics">Analytics</PanelLink>
            </span>
          }
        >
          {loading ? (
            <ChartSkeleton />
          ) : (
            <>
              <FunnelChart
                emptyText="No applications yet."
                stages={[
                  { label: "Applied", value: chartFunnel?.applied || 0 },
                  { label: "Shortlisted", value: chartFunnel?.shortlisted || 0 },
                  { label: "Interviewed", value: chartFunnel?.interviewed || 0 },
                  { label: "Final or hired", value: chartFunnel?.final || 0 },
                ]}
              />
            </>
          )}
        </Panel>

        <Panel title="Jobs by status" icon={Briefcase} center className="lg:col-span-2" action={<PanelLink href="/dashboard/recruiter/jobs">Jobs</PanelLink>}>
          {loading ? (
            <ChartSkeleton rows={3} />
          ) : (
            <DonutChart
              totalLabel="jobs"
              emptyText="No jobs yet"
              parts={[
                {
                  label: "Open",
                  value: data?.jobs.open || 0,
                  series: "indigo",
                },
                {
                  label: "Draft",
                  value: data?.jobs.draft || 0,
                  series: "orange",
                },
                {
                  label: "Closed",
                  value: data?.jobs.closed || 0,
                  series: "aqua",
                },
              ]}
            />
          )}
        </Panel>
      </div>

      <Panel
        title="Candidate pipeline"
        icon={Users}
        action={
          <span className="flex items-center gap-2">
            {SAMPLE_HIRING_CHARTS && <SampleBadge />}
            <PanelLink href="/dashboard/recruiter/candidates">Candidates</PanelLink>
          </span>
        }
      >
        {loading ? (
          <ChartSkeleton rows={3} />
        ) : (
          <>
            <ColumnChart
              emptyText="No candidates yet."
              bars={[
                {
                  label: "To screen",
                  value: chartPeople?.unscreened || 0,
                  href: "/dashboard/recruiter/candidates",
                },
                {
                  label: "To shortlist",
                  value: chartPeople?.waitingForShortlist || 0,
                  href: "/dashboard/recruiter/candidates",
                },
                {
                  label: "Interviewing",
                  value: chartPeople?.interviewing || 0,
                  href: "/dashboard/recruiter/interviews",
                },
                {
                  label: "Awaiting decision",
                  value: chartPeople?.awaitingDecision || 0,
                  href: "/dashboard/recruiter/decisions",
                },
                {
                  label: "Hired",
                  value: chartPeople?.hired || 0,
                  href: "/dashboard/recruiter/decisions",
                },
                {
                  label: "Expired invites",
                  value: chartPeople?.expiredInvites || 0,
                  href: "/dashboard/recruiter/interviews",
                },
              ]}
            />
          </>
        )}
      </Panel>

      <RecentJobsCard jobs={data?.recentJobs} loading={loading} />
    </>
  );
}

function AttentionCard({ data, loading }) {
  const people = data?.candidates;
  const items = data
    ? [
        {
          n: data.pendingApprovals,
          text: (n) => `${n === 1 ? "agent request" : "agent requests"} to approve`,
          href: "/dashboard/recruiter/decisions",
        },
        {
          n: people.awaitingDecision,
          text: (n) => `${n === 1 ? "interview" : "interviews"} waiting for your decision`,
          href: "/dashboard/recruiter/decisions",
          tone: "accent",
        },
        {
          n: people.waitingForShortlist,
          text: (n) => `${n === 1 ? "screened candidate" : "screened candidates"} to shortlist`,
          href: "/dashboard/recruiter/candidates",
        },
        {
          n: people.expiredInvites,
          text: (n) => `${n === 1 ? "interview invite" : "interview invites"} expired`,
          href: "/dashboard/recruiter/interviews",
          tone: "error",
        },
        {
          n: people.unscreened,
          text: (n) => `${n === 1 ? "new application" : "new applications"} waiting to be screened`,
          href: "/dashboard/recruiter/candidates",
        },
      ].filter((item) => item.n > 0)
    : [];

  return (
    <Panel title="Needs your attention" icon={AlertTriangle} flush>
      {loading ? (
        <Skeletons count={2} />
      ) : items.length === 0 ? (
        <div className="flex items-center gap-3 px-5 py-4">
          <IconChip icon={CheckCircle2} />
          <p className="text-sm font-semibold">You&apos;re all caught up</p>
        </div>
      ) : (
        <ul className="divide-y divide-base-300">
          {items.map(({ n, text, href, tone }) => (
            <li key={text(n)}>
              <Link
                href={href}
                className="group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-base-200/70 [[data-theme=reachly-dark]_&]:hover:bg-base-300/40"
              >
                <span className={`flex h-7 min-w-[2.25rem] items-center justify-center rounded-lg px-2 text-sm font-bold tabular-nums ${TONES[tone]}`}>
                  {n}
                </span>
                <span className="flex-1 text-sm font-medium">{text(n)}</span>
                <ArrowRight className="h-4 w-4 text-base-content/30 transition-colors group-hover:text-primary" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// A number in a table: faded when zero, so the real numbers stand out.
function Count({ value }) {
  return <span className={value ? "font-semibold text-base-content" : "text-base-content/35"}>{value}</span>;
}

function RecentJobsCard({ jobs, loading }) {
  const mostApplied = Math.max(0, ...(jobs || []).map((j) => j.applied || 0));
  return (
    <Panel title="Recent jobs" icon={Briefcase} flush action={<PanelLink href="/dashboard/recruiter/jobs">All jobs</PanelLink>}>
      {loading ? (
        <Skeletons count={3} />
      ) : !jobs?.length ? (
        <EmptyState
          icon={Briefcase}
          title="No jobs yet"
          text="Create a job and let the AI write the post, screen the applicants and interview them."
          action={
            <Link href="/dashboard/recruiter/jobs" className="btn btn-primary btn-sm">
              Create your first job
            </Link>
          }
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr className="border-base-300 bg-base-200/60 [[data-theme=reachly-dark]_&]:bg-base-300/30 text-sm font-bold text-base-content">
                <th className="pl-5">Job</th>
                <th className="text-right">Applied</th>
                <th className="hidden text-right sm:table-cell">Shortlisted</th>
                <th className="hidden text-right sm:table-cell">Interviewed</th>
                <th className="hidden pr-5 text-right md:table-cell">Created</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {jobs.map((job) => (
                <tr key={job.id} className="border-base-300 transition-colors hover:bg-base-200/60 [[data-theme=reachly-dark]_&]:bg-base-300/30">
                  <td className="py-3 pl-5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-xs font-bold uppercase text-primary"
                        aria-hidden="true"
                      >
                        {job.title?.trim()?.[0] || "?"}
                      </span>
                      <Link href={jobHref(job.id)} className="truncate font-semibold hover:text-primary">
                        {job.title}
                      </Link>
                      <span className={`badge badge-sm shrink-0 ${JOB_BADGE[job.status] || "badge-ghost"}`}>{job.status}</span>
                    </div>
                  </td>
                  <td className="text-right tabular-nums">
                    <span className="inline-flex items-center justify-end gap-2.5">
                      <span
                        className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-base-200 [[data-theme=reachly-dark]_&]:bg-base-300 sm:block"
                        title={`${job.applied} applied`}
                        role="presentation"
                      >
                        <span
                          className="block h-full rounded-full bg-primary"
                          style={{
                            width: `${mostApplied ? (job.applied / mostApplied) * 100 : 0}%`,
                          }}
                        />
                      </span>
                      <Count value={job.applied} />
                    </span>
                  </td>
                  <td className="hidden text-right tabular-nums sm:table-cell">
                    <Count value={job.shortlisted} />
                  </td>
                  <td className="hidden text-right tabular-nums sm:table-cell">
                    <Count value={job.interviewed} />
                  </td>
                  <td className="hidden whitespace-nowrap pr-5 text-right text-base-content/70 md:table-cell">{formatDate(job.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/* ---------- sales ---------- */

function SalesSection({ data, loading }) {
  return (
    <>
      <MetricGrid label="Sales numbers">
        <MetricTile label="Campaigns" icon={Target} value={data?.campaigns.total ?? 0} href="/dashboard/sales/campaigns" loading={loading} />
        <MetricTile label="Leads" icon={Users} value={data?.leads ?? 0} href="/dashboard/sales/campaigns" loading={loading} />
        <MetricTile label="Invites sent" icon={Send} value={data?.invitesSent ?? 0} href="/dashboard/sales/campaigns" loading={loading} />
        <MetricTile label="Messages" icon={MessageSquare} value={data?.messagesSent ?? 0} href="/dashboard/sales/campaigns" loading={loading} />
      </MetricGrid>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Outreach" icon={Send} className="lg:col-span-2" action={<PanelLink href="/dashboard/analytics">Analytics</PanelLink>}>
          {loading ? (
            <ChartSkeleton />
          ) : (
            <>
              <FunnelChart
                emptyText="No leads yet."
                stages={[
                  { label: "Leads", value: data?.leads || 0 },
                  { label: "Messages sent", value: data?.messagesSent || 0 },
                  { label: "Invites sent", value: data?.invitesSent || 0 },
                  { label: "Accepted", value: data?.accepted || 0 },
                ]}
              />
            </>
          )}
        </Panel>

        <Panel title="Acceptance rate" icon={UserCheck} center>
          {loading ? (
            <ChartSkeleton rows={2} />
          ) : (
            <Gauge
              value={data?.invitesSent ? data.acceptanceRate : 0}
              caption={data?.invitesSent ? `${data.accepted || 0} of ${plural(data.invitesSent, "invite", "invites")} accepted` : "No invites sent yet"}
            />
          )}
        </Panel>
      </div>

      <Panel title="Campaigns by status" icon={Target}>
        {loading ? (
          <ChartSkeleton rows={3} />
        ) : (
          <DonutChart
            totalLabel="campaigns"
            emptyText="No campaigns yet"
            parts={[
              {
                label: "Active",
                value: data?.campaigns.active || 0,
                series: "indigo",
              },
              {
                label: "Draft",
                value: data?.campaigns.draft || 0,
                series: "orange",
              },
              {
                label: "Completed",
                value: data?.campaigns.completed || 0,
                series: "aqua",
              },
            ]}
          />
        )}
      </Panel>

      <Panel title="Recent campaigns" icon={Target} flush action={<PanelLink href="/dashboard/sales/campaigns">All campaigns</PanelLink>}>
        {loading ? (
          <Skeletons count={2} height="h-12" />
        ) : !data?.recentCampaigns.length ? (
          <EmptyState
            icon={Target}
            title="No campaigns yet"
            text="Start a campaign, add leads and let the AI write the first messages."
            action={
              <Link href="/dashboard/sales/campaigns" className="btn btn-primary btn-sm">
                Create your first campaign
              </Link>
            }
          />
        ) : (
          <ul className="divide-y divide-base-300">
            {data.recentCampaigns.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/dashboard/sales/campaigns/${c.id}`}
                  className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-5 py-3 transition-colors hover:bg-base-200/60 [[data-theme=reachly-dark]_&]:bg-base-300/30 sm:grid-cols-[auto_minmax(0,1fr)_200px_72px] sm:gap-x-4"
                >
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/[0.08] text-xs font-bold uppercase text-primary"
                    aria-hidden="true"
                  >
                    {c.name?.trim()?.[0] || "?"}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold group-hover:text-primary">{c.name}</span>
                    <span className="block text-xs text-base-content/70">
                      {plural(c.leads, "lead", "leads")} · created {formatDate(c.createdAt)}
                    </span>
                  </span>
                  <span className="order-last col-span-3 flex items-center gap-2 sm:order-none sm:col-span-1">
                    {c.leads > 0 && (
                      <>
                        <span
                          className="h-2 flex-1 overflow-hidden rounded-full bg-base-200 [[data-theme=reachly-dark]_&]:bg-base-300"
                          title={`${c.processed} of ${c.leads} processed`}
                          role="presentation"
                        >
                          <span
                            className="block h-full rounded-full bg-primary"
                            style={{
                              width: `${percent(c.processed, c.leads)}%`,
                            }}
                          />
                        </span>
                        <span className="whitespace-nowrap text-xs font-semibold tabular-nums">
                          {c.processed}/{c.leads}
                        </span>
                      </>
                    )}
                  </span>
                  <span className={`badge badge-sm justify-self-end ${CAMPAIGN_BADGE[c.status] || "badge-ghost"}`}>{c.status}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

/* ---------- activity and shortcuts ---------- */

function ActivityCard() {
  const queryClient = useQueryClient();
  const now = useNow();
  const feed = useNotificationFeed();
  const markRead = useMutation({
    mutationFn: markNotificationsRead,
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
  const items = (feed.data?.notifications || []).slice(0, 6);
  const unread = feed.data?.unread || 0;

  return (
    <Panel
      title="Recent activity"
      icon={Bell}
      flush
      action={<PanelLink href="/dashboard/settings#notifications">{unread > 0 ? `${unread} unread` : "All"}</PanelLink>}
    >
      {feed.isLoading ? (
        <Skeletons count={3} />
      ) : feed.isError ? (
        <p className="m-4 rounded-xl bg-error/5 px-4 py-3 text-sm text-error">Couldn&apos;t load your activity.</p>
      ) : items.length === 0 ? (
        <div className="flex items-center gap-3 px-5 py-4">
          <IconChip icon={Bell} />
          <p className="text-sm font-semibold">No activity yet.</p>
        </div>
      ) : (
        <ul className="divide-y divide-base-300">
          {items.map((item) => {
            const { icon: Icon, tone } = metaFor(item.type);
            return (
              <li key={item.id}>
                <Link
                  href={item.link || "/dashboard/settings#notifications"}
                  onClick={() => !item.readAt && markRead.mutate([item.id])}
                  className="flex gap-3 px-5 py-3 transition-colors hover:bg-base-200/70 [[data-theme=reachly-dark]_&]:hover:bg-base-300/40"
                >
                  <span className={`h-fit rounded-lg p-1.5 ${tone}`}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className={`text-sm leading-snug ${item.readAt ? "" : "font-semibold"}`}>{item.title}</span>
                      <span className="mt-0.5 whitespace-nowrap text-xs text-base-content/70">{timeAgo(item.createdAt, now)}</span>
                    </span>
                    {item.body && <span className="mt-0.5 block line-clamp-1 text-xs text-base-content/70">{item.body}</span>}
                  </span>
                  {!item.readAt && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function ShortcutsCard({ showRecruiter, showSales }) {
  const links = [
    showRecruiter && { href: JOBS_PATH, label: "Hiring jobs", icon: Bot },
    showSales && {
      href: "/dashboard/sales/approvals",
      label: "Sales approvals",
      icon: Hand,
    },
    { href: "/dashboard/platforms", label: "Connected accounts", icon: Plug },
    { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
    { href: "/dashboard/settings", label: "Settings", icon: Settings },
  ].filter(Boolean);

  return (
    <Panel title="Shortcuts" icon={Zap} flush as="nav" aria-label="Shortcuts">
      <ul className="divide-y divide-base-300">
        {links.map(({ href, label, icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="group flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-base-200/70 [[data-theme=reachly-dark]_&]:hover:bg-base-300/40"
            >
              <IconChip icon={icon} size="sm" />
              <span className="min-w-0 flex-1 text-sm font-semibold group-hover:text-primary">{label}</span>
              <ArrowRight className="h-4 w-4 shrink-0 text-base-content/30 transition-colors group-hover:text-primary" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
