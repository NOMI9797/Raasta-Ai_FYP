"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  Link2,
  MapPin,
  MoreHorizontal,
  Send,
  Trash2,
  Video,
} from "lucide-react";
import { jobHref } from "@/libs/hiring/job-tabs";

const STATUS = {
  draft: { label: "Draft", dot: "bg-base-content/40", text: "text-base-content/60" },
  published: { label: "Published", dot: "bg-success", text: "text-success" },
  closed: { label: "Closed", dot: "bg-base-content/40", text: "text-base-content/60" },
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

  return (
    <article
      className="group flex cursor-pointer flex-col rounded-xl border border-base-300 bg-base-100 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
      onClick={open}
    >
      <div className="flex-1 space-y-4 p-5">
        <header className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${status.text}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} /> {status.label}
            </span>
            <h3 className="mt-1 line-clamp-2 text-base font-semibold leading-snug">
              <Link href={jobHref(job.id)} onClick={(e) => e.stopPropagation()} className="group-hover:text-primary">
                {job.title}
              </Link>
            </h3>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-base-content/60">
              {job.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" aria-hidden="true" /> {job.location}
                  {job.locationType && <span className="capitalize">· {words(job.locationType)}</span>}
                </span>
              )}
              {job.experienceRange && (
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="h-3 w-3" aria-hidden="true" /> {job.experienceRange}
                </span>
              )}
            </p>
          </div>

          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button className="btn btn-ghost btn-sm btn-square" aria-label={`Options for ${job.title}`} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {menu && (
              <>
                <button className="fixed inset-0 z-10 cursor-default" aria-label="Close menu" onClick={() => setMenu(false)} />
                <ul role="menu" className="absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-lg border border-base-300 bg-base-100 py-1 text-sm shadow-lg">
                  <li>
                    <button role="menuitem" className="flex w-full items-center gap-2 px-3 py-2 hover:bg-base-200" onClick={() => { setMenu(false); onPublish(job); }}>
                      <Send className="h-3.5 w-3.5" /> Publish
                    </button>
                  </li>
                  <li>
                    <button role="menuitem" className="flex w-full items-center gap-2 px-3 py-2 hover:bg-base-200" onClick={() => { copyApplyLink(); setMenu(false); }}>
                      <Link2 className="h-3.5 w-3.5" /> Copy apply link
                    </button>
                  </li>
                  <li>
                    <Link role="menuitem" className="flex items-center gap-2 px-3 py-2 hover:bg-base-200" href={jobHref(job.id, "interviews")}>
                      <Video className="h-3.5 w-3.5" /> Interviews
                    </Link>
                  </li>
                  <li className="my-1 border-t border-base-200" />
                  <li>
                    <button role="menuitem" className="flex w-full items-center gap-2 px-3 py-2 text-error hover:bg-error/10" onClick={() => { setMenu(false); onDelete(job.id); }}>
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </li>
                </ul>
              </>
            )}
          </div>
        </header>

        {shownSkills.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {shownSkills.map((s) => (
              <span key={s} className="rounded-md bg-base-200 px-2 py-0.5 text-xs text-base-content/75">{s}</span>
            ))}
            {skills.length > shownSkills.length && (
              <span className="px-1 py-0.5 text-xs text-base-content/60">+{skills.length - shownSkills.length}</span>
            )}
          </div>
        )}

        {/* The hiring funnel for this job (docs/ai-hiring/12-recruiter-ui.md §2) */}
        <dl className="grid grid-cols-4 divide-x divide-base-300/70 rounded-lg bg-base-200/60 py-2 text-center">
          {[
            ["Applied", counts.applied, ""],
            ["Shortlisted", counts.shortlisted, ""],
            ["Interviewed", counts.interviewed, counts.interviewed ? "text-info" : ""],
            ["Final", counts.final, counts.final ? "text-success" : ""],
          ].map(([label, value, tone]) => (
            <div key={label} className="px-1">
              <dt className="text-[10px] font-medium uppercase tracking-wide text-base-content/60">{label}</dt>
              <dd className={`text-lg font-semibold tabular-nums ${tone}`}>{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <footer className="flex items-center gap-3 border-t border-base-200 px-5 py-2.5 text-xs text-base-content/60" onClick={(e) => e.stopPropagation()}>
        {postedOn.length ? (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
            Posted on
            {postedOn.map(([key, label], i) => {
              const url = job.published[key]?.url;
              return (
                <span key={key}>
                  {url ? (
                    <a href={url} target="_blank" rel="noopener noreferrer" className="font-medium text-base-content/80 hover:text-primary hover:underline">{label}</a>
                  ) : (
                    <span className="font-medium text-base-content/80">{label}</span>
                  )}
                  {i < postedOn.length - 1 ? "," : ""}
                </span>
              );
            })}
          </span>
        ) : (
          <button className="inline-flex items-center gap-1 font-medium text-primary hover:underline" onClick={() => onPublish(job)}>
            <Send className="h-3.5 w-3.5" aria-hidden="true" /> Not posted yet: publish
          </button>
        )}
        {copied && (
          <span className="inline-flex items-center gap-1 text-success" role="status">
            <Check className="h-3.5 w-3.5" /> Apply link copied
          </span>
        )}
        <span className="flex-1" />
        <button className="inline-flex items-center gap-1 font-medium text-base-content/70 group-hover:text-primary" onClick={open}>
          Open <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </footer>
    </article>
  );
}
