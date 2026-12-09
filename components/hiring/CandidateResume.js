"use client";

// A candidate's parsed resume (summary, skills, experience, projects, education, strengths), as the
// job steps' candidate cards and the candidate page show it.

import { Briefcase, Clock, Code2, FolderGit2, GraduationCap, Sparkles, Zap } from "lucide-react";

const PILL = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold";
// A tinted inner box (experience, projects, education)
const INSET = "rounded-xl border border-base-300 bg-base-200/40 p-3 [[data-theme=reachly-dark]_&]:bg-base-300/20";
const SKILL_TONE = {
  "badge-primary": "bg-primary/10 text-primary",
  "badge-secondary": "bg-base-200 text-base-content/80 [[data-theme=reachly-dark]_&]:bg-base-300/40",
  "badge-accent": "bg-success/10 text-success",
};

export function hasUsableParsedData(parsed) {
  if (!parsed || parsed.parseError) return false;
  return (
    parsed.skills?.length > 0 ||
    parsed.jobTitles?.length > 0 ||
    parsed.experience?.length > 0 ||
    parsed.projects?.length > 0 ||
    parsed.education?.length > 0 ||
    parsed.summary
  );
}

export function SkillBadge({ label, color = "badge-primary" }) {
  return <span className={`${PILL} font-medium ${SKILL_TONE[color] || SKILL_TONE["badge-primary"]}`}>{label}</span>;
}

export function SectionTitle({ icon, children }) {
  return (
    <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-base-content/70">
      {icon}
      {children}
    </p>
  );
}

export default function CandidateResume({ parsed }) {
  const p = parsed || {};
  return (
    <div className="space-y-5">
      {p.summary && (
        <div>
          <SectionTitle icon={<Sparkles className="h-3.5 w-3.5" />}>Professional Summary</SectionTitle>
          <p className="rounded-xl border border-primary/15 bg-primary/5 p-3 text-sm leading-relaxed text-base-content/80">{p.summary}</p>
        </div>
      )}

      {(p.skills?.length > 0 || p.skillsByCategory) && (
        <div>
          <SectionTitle icon={<Code2 className="h-3.5 w-3.5" />}>Technical Skills</SectionTitle>
          {p.skillsByCategory && Object.values(p.skillsByCategory).some((arr) => arr?.length > 0) ? (
            <div className="space-y-2">
              {Object.entries(p.skillsByCategory).map(([cat, skills]) => {
                if (!skills?.length) return null;
                return (
                  <div key={cat} className="flex items-start gap-2">
                    <span className="w-20 shrink-0 pt-0.5 text-[11px] font-semibold uppercase tracking-wide text-base-content/70">{cat}</span>
                    <div className="flex flex-wrap gap-1">
                      {skills.map((s, i) => (
                        <SkillBadge key={i} label={s} color="badge-primary" />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {p.skills.map((s, i) => (
                <SkillBadge key={i} label={s} color="badge-primary" />
              ))}
            </div>
          )}
        </div>
      )}

      {p.experience?.length > 0 && (
        <div>
          <SectionTitle icon={<Briefcase className="h-3.5 w-3.5" />}>
            Experience
            {p.yearsExperience != null && (
              <span className="ml-1 normal-case text-base-content/60">
                (~{p.yearsExperience} yr{p.yearsExperience !== 1 ? "s" : ""})
              </span>
            )}
          </SectionTitle>
          <div className="space-y-3">
            {p.experience.map((exp, i) => (
              <div key={i} className={`${INSET} space-y-1.5`}>
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div>
                    <p className="text-sm font-semibold text-base-content">{exp.title}</p>
                    <p className="text-xs text-base-content/70">{exp.company}</p>
                  </div>
                  {exp.period && (
                    <span className="flex shrink-0 items-center gap-1 text-xs text-base-content/70">
                      <Clock className="h-3 w-3" /> {exp.period}
                    </span>
                  )}
                </div>
                {exp.bullets?.length > 0 && (
                  <ul className="space-y-1">
                    {exp.bullets.map((b, j) => (
                      <li key={j} className="text-xs text-base-content/70 flex gap-1.5">
                        <span className="text-primary mt-0.5 shrink-0">•</span>
                        {b}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {p.projects?.length > 0 && (
        <div>
          <SectionTitle icon={<FolderGit2 className="h-3.5 w-3.5" />}>Key Projects</SectionTitle>
          <div className="space-y-2">
            {p.projects.map((proj, i) => (
              <div key={i} className={`${INSET} space-y-1.5`}>
                <p className="text-sm font-semibold text-base-content">{proj.name}</p>
                {proj.description && <p className="text-xs text-base-content/70">{proj.description}</p>}
                {proj.technologies?.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {proj.technologies.map((t, j) => (
                      <SkillBadge key={j} label={t} color="badge-secondary" />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {p.education?.length > 0 && (
        <div>
          <SectionTitle icon={<GraduationCap className="h-3.5 w-3.5" />}>Education</SectionTitle>
          <div className="space-y-2">
            {p.education.map((edu, i) => (
              <div key={i} className={INSET}>
                <p className="text-sm font-semibold text-base-content">{edu.degree}</p>
                <p className="text-xs text-base-content/70">{edu.institution}</p>
                {edu.period && <p className="mt-0.5 text-xs text-base-content/60">{edu.period}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {p.strengths?.length > 0 && (
        <div>
          <SectionTitle icon={<Zap className="h-3.5 w-3.5" />}>Strengths</SectionTitle>
          <div className="flex flex-wrap gap-1.5">
            {p.strengths.map((s, i) => (
              <SkillBadge key={i} label={s} color="badge-accent" />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
