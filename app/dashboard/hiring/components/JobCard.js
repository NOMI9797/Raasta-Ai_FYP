"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Briefcase, Check, CheckCircle2, Link2, MapPin, MoreHorizontal, Send, Trash2, Video } from "lucide-react";
import { jobHref } from "@/libs/hiring/job-tabs";
import { SURFACE } from "@/components/ui/dashboard";

const STATUS = {
  draft: { label: "Draft", badge: "bg-base-200 text-base-content/70", dot: "bg-base-content/40" },
  published: { label: "Published", badge: "bg-success/10 text-success", dot: "bg-success" },
  closed: { label: "Closed", badge: "bg-base-200 text-base-content/70", dot: "bg-base-content/40" },
};

const PLATFORMS = [
  ["linkedin", "LinkedIn"],
  ["rozee", "Rozee.pk"],
  ["indeed", "Indeed"],
];

const words = (v) => String(v || "").replace(/_/g, " ");

// One job in the list, in the same card style as a campaign: status, title, where, the funnel, where it is posted.
// Clicking the card opens the job's workspace; the menu holds the less common actions.
export default function JobCard({ job, onDelete, onPublish }) {
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);

  const status = STATUS[job.status] || STATUS.draft;
  const skills = [...new Set([...(job.requiredSkills || []), ...(job.techStack || [])])];
  const shownSkills = skills.slice(0, 4);
  const counts = job.counts || { applied: 0, shortlisted: 0, interviewed: 0, final: 0 };
  const postedOn = PLATFORMS.filter(([key]) => job.published?.[key]);

  const copyApplyLink = () => {
    navigator.clipboard.writeText(`${window.location.origin}/apply/${job.id}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const open = () => router.push(jobHref(job.id));

  const created = job.createdAt ? new Date(job.createdAt).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }) : null;
  const stages = [
    ["Applied", counts.applied],
    ["Shortlisted", counts.shortlisted],
    ["Interviewed", counts.interviewed],
    ["Final", counts.final],
  ];

  return (
    <article className={`group flex cursor-pointer flex-col ${SURFACE}`} onClick={open}>
      <div className="flex flex-1 flex-col p-4">
        {/* Who: an initial tile, the title and where; status and the menu on the right */}
        <header className="flex items-start gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-sm font-bold uppercase text-primary"
            aria-hidden="true"
          >
            {(job.title || "?").trim().charAt(0)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="min-w-0 truncate text-[15px] font-bold leading-snug tracking-tight">
                <Link href={jobHref(job.id)} onClick={(e) => e.stopPropagation()} className="transition-colors group-hover:text-primary">
                  {job.title}
                </Link>
              </h3>
              <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-[11px] font-semibold ${status.badge}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} aria-hidden="true" /> {status.label}
              </span>
            </div>
            <p className="mt-0.5 flex min-w-0 items-center gap-x-2.5 text-xs text-base-content/70">
              {job.location && (
                <span className="inline-flex min-w-0 items-center gap-1">
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {job.location}
                    {job.locationType && <span className="capitalize"> · {words(job.locationType)}</span>}
                  </span>
                </span>
              )}
              {job.experienceRange && (
                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
                  <Briefcase className="h-3 w-3" aria-hidden="true" /> {job.experienceRange}
                </span>
              )}
            </p>
          </div>
          <div className="relative -mr-1.5 -mt-0.5" onClick={(e) => e.stopPropagation()}>
            <button
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-base-content/60 transition-colors hover:bg-base-200 hover:text-base-content"
              aria-label={`Options for ${job.title}`}
              aria-haspopup="menu"
              aria-expanded={menu}
              onClick={() => setMenu((v) => !v)}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {menu && (
              <>
                <button className="fixed inset-0 z-10 cursor-default" aria-label="Close menu" onClick={() => setMenu(false)} />
                <ul
                  role="menu"
                  className="absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-xl border border-base-300 bg-base-100 py-1 text-sm shadow-lg [[data-theme=reachly-dark]_&]:bg-base-200"
                >
                  <li>
                    <button
                      role="menuitem"
                      className="flex w-full items-center gap-2 px-3 py-2 hover:bg-base-200"
                      onClick={() => {
                        setMenu(false);
                        onPublish(job);
                      }}
                    >
                      <Send className="h-3.5 w-3.5" /> Publish
                    </button>
                  </li>
                  <li>
                    <button
                      role="menuitem"
                      className="flex w-full items-center gap-2 px-3 py-2 hover:bg-base-200"
                      onClick={() => {
                        copyApplyLink();
                        setMenu(false);
                      }}
                    >
                      <Link2 className="h-3.5 w-3.5" /> Copy apply link
                    </button>
                  </li>
                  <li>
                    <Link role="menuitem" className="flex items-center gap-2 px-3 py-2 hover:bg-base-200" href={jobHref(job.id, "interviews")}>
                      <Video className="h-3.5 w-3.5" /> Interviews
                    </Link>
                  </li>
                  <li className="my-1 border-t border-base-300" />
                  <li>
                    <button
                      role="menuitem"
                      className="flex w-full items-center gap-2 px-3 py-2 text-error hover:bg-error/10"
                      onClick={() => {
                        setMenu(false);
                        onDelete(job.id);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </li>
                </ul>
              </>
            )}
          </div>
        </header>

        {shownSkills.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1">
            {shownSkills.map((s) => (
              <span
                key={s}
                className="rounded px-1.5 py-px text-[11px] font-medium text-base-content/80 bg-base-200 [[data-theme=reachly-dark]_&]:bg-base-300/40"
              >
                {s}
              </span>
            ))}
            {skills.length > shownSkills.length && (
              <span className="px-1 py-px text-[11px] font-medium text-base-content/60">+{skills.length - shownSkills.length}</span>
            )}
          </div>
        )}

        {/* The hiring funnel for this job (docs/ai-hiring/12-recruiter-ui.md §2) */}
        <div className="min-h-3 flex-1" />
        <dl className="grid grid-cols-4 gap-2 border-t border-base-300 pt-3">
          {stages.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dd className={`text-base font-bold leading-none tabular-nums ${value ? "text-base-content" : "text-base-content/40"}`}>{value}</dd>
              <dt className="mt-1 truncate text-[11px] font-medium text-base-content/70">{label}</dt>
            </div>
          ))}
        </dl>
      </div>

      <footer
        className="flex min-h-[44px] items-center gap-2 border-t border-base-300 px-4 py-2 text-xs text-base-content/70"
        onClick={(e) => e.stopPropagation()}
      >
        {postedOn.length ? (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
            Posted on
            {postedOn.map(([key, label], i) => {
              const url = job.published[key]?.url;
              return (
                <span key={key}>
                  {url ? (
                    <a href={url} target="_blank" rel="noopener noreferrer" className="font-medium text-base-content/80 hover:text-primary hover:underline">
                      {label}
                    </a>
                  ) : (
                    <span className="font-medium text-base-content/80">{label}</span>
                  )}
                  {i < postedOn.length - 1 ? "," : ""}
                </span>
              );
            })}
          </span>
        ) : (
          <button
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-primary/25 bg-primary/[0.06] px-2.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/10"
            onClick={() => onPublish(job)}
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" /> Publish
          </button>
        )}
        {copied && (
          <span className="inline-flex items-center gap-1 text-success" role="status">
            <Check className="h-3.5 w-3.5" /> Apply link copied
          </span>
        )}
        <span className="flex-1" />
        {created && <span className="hidden text-[11px] text-base-content/60 sm:inline">{created}</span>}
        <button
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-base-content/80 transition-colors hover:bg-base-200 group-hover:text-primary"
          onClick={open}
          aria-label={`Open ${job.title}`}
        >
          Open <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </button>
      </footer>
    </article>
  );
}
