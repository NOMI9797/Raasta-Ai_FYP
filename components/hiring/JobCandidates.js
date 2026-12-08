"use client";

// The candidates of one job, as the job workspace shows them in a step: Screening shows the applied
// stage, Shortlist the shortlisted and closed ones, and so on. Each card opens the resume, the AI
// screening, the interview invite and the actions a recruiter may take (docs/ai-hiring/12-recruiter-ui.md §3).

import { useState, useEffect, useCallback } from "react";
import {
  Loader2,
  Users,
  ChevronDown,
  FileText,
  Linkedin,
  Mail,
  Sparkles,
  AlertCircle,
  GraduationCap,
  Briefcase,
  Code2,
  Clock,
  MessageSquare,
  MapPin,
  Phone,
  Github,
  FolderGit2,
  Zap,
  Gauge,
  ListChecks,
} from "lucide-react";
import toast from "react-hot-toast";
import { useDialog } from "@/components/ui/DialogProvider";
import { CANDIDATE_STATUS, KANBAN_STAGES, MANUAL_TRANSITIONS, STATUS_META } from "@/libs/hiring/statuses";
import FitBadge, { fitState } from "@/app/dashboard/recruiter/components/FitBadge";
import ScreeningSection from "@/app/dashboard/recruiter/components/ScreeningSection";
import InterviewInviteSection from "@/app/dashboard/recruiter/components/InterviewInviteSection";
import ScoreBadge from "@/app/dashboard/recruiter/components/ScoreBadge";
import CandidateActions from "@/app/dashboard/recruiter/components/CandidateActions";
import { formatAgo, formatUntil } from "@/app/dashboard/recruiter/components/format";
import { sourceLabel } from "./sourceLabel";

// Statuses where the row offers a "Screen" action (docs/ai-hiring/12-recruiter-ui.md §3)
const SCREENABLE = [CANDIDATE_STATUS.NEW, CANDIDATE_STATUS.SCREENED, CANDIDATE_STATUS.REVIEWED];
const POLL_MS = 5000;

function statusBadge(status) {
  const meta = STATUS_META[status] || STATUS_META[CANDIDATE_STATUS.NEW];
  return { label: meta.label, color: meta.badge };
}

// The current status plus the moves a recruiter may make from it
function statusChoices(status) {
  return [status, ...(MANUAL_TRANSITIONS[status] || [])].filter((s) => STATUS_META[s]);
}

function hasUsableParsedData(parsed) {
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

function SkillBadge({ label, color = "badge-primary" }) {
  return <span className={`badge badge-sm badge-outline ${color}`}>{label}</span>;
}

function SectionTitle({ icon, children }) {
  return (
    <p className="flex items-center gap-1.5 text-xs font-semibold text-base-content/60 uppercase tracking-wider mb-2">
      {icon}
      {children}
    </p>
  );
}

/**
 * @param jobId   the job
 * @param stages  pipeline stages to show (KANBAN_STAGES values); all when null
 * @param actions bulk buttons to offer: "screen" (screen every new applicant), "shortlist" (re-run the shortlist)
 * @param refreshKey re-read when it changes (the workspace bumps it when the agent has moved things on)
 * @param emptyText what to say when nobody is in these stages yet
 */
export default function JobCandidates({ jobId, stages = null, actions = [], refreshKey = 0, emptyText = "No candidates here yet" }) {
  const { confirm } = useDialog();
  const [candidateList, setCandidateList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [reparsingId, setReparsingId] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [filter, setFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [screeningIds, setScreeningIds] = useState(new Set());
  const [bulkAction, setBulkAction] = useState(null);

  const fetchCandidates = useCallback(async () => {
    try {
      const res = await fetch(`/api/hiring/candidates?jobId=${jobId}`);
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to load candidates");
      setCandidateList(data.candidates || []);
      setLoadError("");
    } catch (err) {
      setLoadError(err.message || "Failed to load candidates");
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates, refreshKey]);

  // While any screening is queued (or delayed), refresh so scores appear without a reload
  const anyQueued = candidateList.some((c) => ["queued", "stalled"].includes(fitState(c)));
  useEffect(() => {
    if (!anyQueued) return undefined;
    const timer = setInterval(fetchCandidates, POLL_MS);
    return () => clearInterval(timer);
  }, [anyQueued, fetchCandidates]);

  const handleScreen = async (candidate) => {
    setScreeningIds((ids) => new Set(ids).add(candidate.id));
    try {
      const res = await fetch(`/api/hiring/candidates/${candidate.id}/screen`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success("Screening queued");
      await fetchCandidates();
    } catch (err) {
      toast.error(err.message || "Failed to queue screening");
    } finally {
      setScreeningIds((ids) => {
        const next = new Set(ids);
        next.delete(candidate.id);
        return next;
      });
    }
  };

  const screenAllNew = async () => {
    setBulkAction("screen");
    try {
      const res = await fetch(`/api/hiring/jobs/${jobId}/screen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(data.queued ? `Queued ${data.queued} candidate(s) for screening` : "No new candidates to screen");
      await fetchCandidates();
    } catch (err) {
      toast.error(err.message || "Failed to queue screening");
    } finally {
      setBulkAction(null);
    }
  };

  const rerunShortlist = async () => {
    setBulkAction("shortlist");
    try {
      const res = await fetch(`/api/hiring/jobs/${jobId}/shortlist`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(`Shortlist updated: ${data.shortlisted} shortlisted, ${data.notShortlisted} not shortlisted`);
      await fetchCandidates();
    } catch (err) {
      toast.error(err.message || "Failed to run shortlist");
    } finally {
      setBulkAction(null);
    }
  };

  const handleStatusChange = async (candidateId, newStatus) => {
    setUpdatingId(candidateId);
    try {
      const res = await fetch(`/api/hiring/candidates/${candidateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setCandidateList((prev) =>
        prev.map((c) => (c.id === candidateId ? { ...c, status: newStatus } : c))
      );
      toast.success("Status updated");
    } catch (err) {
      toast.error(err.message || "Failed to update status");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleReparse = async (candidate) => {
    setReparsingId(candidate.id);
    try {
      const res = await fetch(`/api/hiring/candidates/${candidate.id}/reparse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setCandidateList((prev) =>
        prev.map((c) =>
          c.id === candidate.id ? { ...c, parsedData: data.candidate.parsedData } : c
        )
      );
      toast.success("Resume parsed successfully");
    } catch (err) {
      toast.error(err.message || "Failed to parse resume");
    } finally {
      setReparsingId(null);
    }
  };

  const handleDelete = async (candidateId) => {
    const ok = await confirm({
      title: "Remove this candidate?",
      message: "Their application, resume and any interview are deleted. This cannot be undone.",
      confirmText: "Remove",
      tone: "danger",
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/hiring/candidates/${candidateId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setCandidateList((prev) => prev.filter((c) => c.id !== candidateId));
      toast.success("Candidate removed");
    } catch {
      toast.error("Failed to remove candidate");
    }
  };


  const stageOf = (c) => STATUS_META[c.status]?.stage || "applied";
  const stageList = stages || KANBAN_STAGES.map((s) => s.value);
  const inStages = candidateList.filter((c) => stageList.includes(stageOf(c)));
  const filtered = (filter === "all" ? inStages : inStages.filter((c) => stageOf(c) === filter))
    .slice()
    .sort((a, b) =>
      sortBy === "fit"
        ? (b.fitScore ?? -1) - (a.fitScore ?? -1) || new Date(a.appliedAt) - new Date(b.appliedAt)
        : new Date(b.appliedAt) - new Date(a.appliedAt)
    );
  const stageCount = (stage) => inStages.filter((c) => stageOf(c) === stage).length;
  const stageLabel = (stage) => KANBAN_STAGES.find((s) => s.value === stage)?.label || stage;
  const newCount = candidateList.filter((c) => c.status === CANDIDATE_STATUS.NEW).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-xl border border-error/30 bg-error/5 p-6 text-center text-sm">
        <AlertCircle className="mx-auto mb-2 h-6 w-6 text-error" />
        <p>{loadError}</p>
        <button className="btn btn-ghost btn-sm mt-2" onClick={() => { setLoading(true); fetchCandidates(); }}>Try again</button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {actions.includes("screen") && (
          <button
            className="btn btn-primary btn-sm gap-1"
            onClick={screenAllNew}
            disabled={bulkAction !== null || newCount === 0}
            title="Queue AI screening for every new applicant"
          >
            {bulkAction === "screen" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gauge className="h-4 w-4" />}
            Screen all new{newCount ? ` (${newCount})` : ""}
          </button>
        )}
        {actions.includes("shortlist") && (
          <button
            className="btn btn-primary btn-sm gap-1"
            onClick={rerunShortlist}
            disabled={bulkAction !== null}
            title="Shortlist screened candidates using the current settings"
          >
            {bulkAction === "shortlist" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ListChecks className="h-4 w-4" />}
            Run the shortlist
          </button>
        )}
        {stageList.length > 1 && (
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Filter by stage">
            {["all", ...stageList].map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                className={`filter-chip whitespace-nowrap ${filter === f ? "filter-chip-active" : ""}`}
                onClick={() => setFilter(f)}
              >
                {f === "all" ? "All" : stageLabel(f)}
                <span className="tabular-nums opacity-70">{f === "all" ? inStages.length : stageCount(f)}</span>
              </button>
            ))}
          </div>
        )}
        <select
          className="select select-bordered select-sm ml-auto"
          aria-label="Sort candidates"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
        >
          <option value="newest">Newest first</option>
          <option value="fit">Best fit first</option>
        </select>
      </div>

        {filtered.length === 0 ? (
          <div className="text-center py-12">
            <Users className="h-10 w-10 text-base-content/20 mx-auto mb-3" />
            <p className="text-base-content/60">
              {filter !== "all"
                ? `Nobody in "${stageLabel(filter)}"`
                : candidateList.length > 0
                  ? `Nobody is at this step right now. ${candidateList.length === 1 ? "This job's candidate is" : `All ${candidateList.length} of this job's candidates are`} at other steps (see the Board).`
                  : emptyText}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((c) => {
              const badge = statusBadge(c.status);
              const isExpanded = expandedId === c.id;
              const p = c.parsedData || {};
              const hasParsed = hasUsableParsedData(p);
              const isReparsing = reparsingId === c.id;

              const displayName = p.name || c.name;
              const displayEmail = p.email || c.email;
              const displayPhone = p.phone || null;
              const displayLocation = p.location || null;
              const displayGithub = p.github || null;
              const displayLinkedin = p.linkedin || c.linkedinUrl || null;
              const displayAvailability = p.availability || null;

              return (
                <div
                  key={c.id}
                  className="bg-base-100 rounded-xl border border-base-300 shadow-sm overflow-hidden"
                >
                  <div
                    className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4 cursor-pointer hover:bg-base-300/40 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                    role="button"
                    tabIndex={0}
                    aria-expanded={isExpanded}
                    aria-label={`${displayName}, ${badge.label}. ${isExpanded ? "Hide" : "Show"} details`}
                    onClick={() => setExpandedId(isExpanded ? null : c.id)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setExpandedId(isExpanded ? null : c.id);
                      }
                    }}
                  >
                    <div className="bg-primary/10 text-primary rounded-full w-10 h-10 flex items-center justify-center shrink-0 font-bold text-sm">
                      {displayName?.charAt(0)?.toUpperCase() || "?"}
                    </div>

                    <div className="flex-1 min-w-[10rem]">
                      <p className="font-medium text-sm truncate">{displayName}</p>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-xs text-base-content/60 truncate">{displayEmail}</p>
                        {displayLocation && (
                          <p className="text-xs text-base-content/40 flex items-center gap-0.5">
                            <MapPin className="h-2.5 w-2.5" />{displayLocation}
                          </p>
                        )}
                      </div>
                      {c.status === CANDIDATE_STATUS.INTERVIEW_INVITED && c.latestInterview && (
                        <p className="text-[11px] text-base-content/50">
                          Invited {formatAgo(c.latestInterview.invitedAt)} · {formatUntil(c.latestInterview.expiresAt)}
                        </p>
                      )}
                    </div>

                    {hasParsed && (
                      <span className="hidden sm:flex items-center gap-1 text-[10px] text-success font-medium">
                        <Sparkles className="h-3 w-3" /> AI parsed
                      </span>
                    )}

                    {c.source && c.source !== 'linkedin' && (
                      <span
                        className="text-[11px] text-base-content/60"
                        title="Where the application came from"
                      >
                        {sourceLabel(c.source)}
                      </span>
                    )}

                    <FitBadge candidate={c} size="badge-xs" />
                    <ScoreBadge label="Interview" score={c.latestInterview?.interviewScore} />
                    <ScoreBadge label="Final" score={c.finalScore} />

                    <span className={`badge badge-xs ${badge.color}`}>{badge.label}</span>

                    {SCREENABLE.includes(c.status) && (
                      <button
                        className="btn btn-ghost btn-xs gap-1"
                        title={c.fitScore != null ? "Re-screen" : "Screen"}
                        onClick={(e) => { e.stopPropagation(); handleScreen(c); }}
                        disabled={screeningIds.has(c.id) || fitState(c) === "queued"}
                      >
                        <Gauge className="h-3.5 w-3.5" />
                        <span className="hidden md:inline">{c.fitScore != null ? "Re-screen" : "Screen"}</span>
                      </button>
                    )}

                    <CandidateActions candidate={c} onStatusChange={handleStatusChange} onChanged={fetchCandidates} />

                    <select
                      className="select select-bordered select-xs w-36"
                      aria-label={`Status for ${displayName}`}
                      value={c.status}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => handleStatusChange(c.id, e.target.value)}
                      disabled={updatingId === c.id || statusChoices(c.status).length < 2}
                    >
                      {statusChoices(c.status).map((s) => (
                        <option key={s} value={s}>{STATUS_META[s].label}</option>
                      ))}
                    </select>

                    <ChevronDown
                      className={`h-4 w-4 text-base-content/40 transition-transform shrink-0 ${isExpanded ? "rotate-180" : ""}`}
                    />
                  </div>

                  {isExpanded && (
                    <div className="border-t border-base-300 divide-y divide-base-300/50">
                      <div className="p-4 flex flex-wrap gap-2 items-center">
                        <a href={`mailto:${displayEmail}`} className="btn btn-ghost btn-xs gap-1">
                          <Mail className="h-3.5 w-3.5" /> Email
                        </a>
                        {displayPhone && (
                          <a href={`tel:${displayPhone}`} className="btn btn-ghost btn-xs gap-1">
                            <Phone className="h-3.5 w-3.5" /> {displayPhone}
                          </a>
                        )}
                        {displayLinkedin && (
                          <a
                            href={displayLinkedin.startsWith("http") ? displayLinkedin : `https://${displayLinkedin}`}
                            target="_blank" rel="noopener noreferrer"
                            className="btn btn-ghost btn-xs gap-1"
                          >
                            <Linkedin className="h-3.5 w-3.5" /> LinkedIn
                          </a>
                        )}
                        {displayGithub && (
                          <a
                            href={displayGithub.startsWith("http") ? displayGithub : `https://${displayGithub}`}
                            target="_blank" rel="noopener noreferrer"
                            className="btn btn-ghost btn-xs gap-1"
                          >
                            <Github className="h-3.5 w-3.5" /> GitHub
                          </a>
                        )}
                        {c.resumeKey ? (
                          <a
                            href={`/api/hiring/candidates/${c.id}/resume`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-ghost btn-xs gap-1"
                            title="Download resume"
                          >
                            <FileText className="h-3.5 w-3.5 text-primary" />
                            {c.resumeUrl || "Resume"}
                          </a>
                        ) : c.resumeUrl && (
                          <span className="btn btn-ghost btn-xs gap-1 cursor-default">
                            <FileText className="h-3.5 w-3.5 text-primary" />
                            {c.resumeUrl.replace("uploaded:", "")}
                          </span>
                        )}
                        {displayAvailability && (
                          <span className="badge badge-outline badge-xs ml-auto">{displayAvailability}</span>
                        )}
                        <p className="text-[10px] text-base-content/40 ml-auto">
                          Applied {new Date(c.appliedAt).toLocaleDateString()}
                        </p>
                      </div>

                      <ScreeningSection
                        candidate={c}
                        onScreen={handleScreen}
                        screening={screeningIds.has(c.id)}
                      />

                      <InterviewInviteSection candidate={c} onChanged={fetchCandidates} />

                      {c.coverNote && (
                        <div className="p-4">
                          <SectionTitle icon={<MessageSquare className="h-3.5 w-3.5" />}>Cover Note</SectionTitle>
                          <p className="text-sm text-base-content/80 whitespace-pre-wrap leading-relaxed">
                            {c.coverNote}
                          </p>
                        </div>
                      )}

                      <div className="p-4 space-y-5">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <SectionTitle icon={<Sparkles className="h-3.5 w-3.5" />}>
                            AI Resume Analysis
                          </SectionTitle>
                          <button
                            className="btn btn-primary btn-xs gap-1"
                            disabled={isReparsing}
                            onClick={(e) => { e.stopPropagation(); handleReparse(c); }}
                          >
                            {isReparsing
                              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              : <Sparkles className="h-3.5 w-3.5" />}
                            {isReparsing ? "Parsing…" : "Re-parse with AI"}
                          </button>
                        </div>

                        {(p.parseError || !hasParsed) && (
                          <div className="flex items-start gap-2 bg-warning/10 border border-warning/20 rounded-lg p-3">
                            <AlertCircle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                            <div>
                              <p className="text-sm font-medium text-warning">
                                {p.parseError ? "Resume could not be parsed" : "No resume data extracted yet"}
                              </p>
                              <p className="text-xs text-base-content/60 mt-0.5">
                                Click &quot;Re-parse with AI&quot; to extract information from the resume and cover note.
                              </p>
                            </div>
                          </div>
                        )}

                        {hasParsed && (
                          <div className="space-y-5">
                            {p.summary && (
                              <div>
                                <SectionTitle icon={<Sparkles className="h-3.5 w-3.5" />}>
                                  Professional Summary
                                </SectionTitle>
                                <p className="text-sm text-base-content/80 bg-primary/5 border border-primary/15 rounded-lg p-3 leading-relaxed">
                                  {p.summary}
                                </p>
                              </div>
                            )}

                            {(p.skills?.length > 0 || p.skillsByCategory) && (
                              <div>
                                <SectionTitle icon={<Code2 className="h-3.5 w-3.5" />}>Technical Skills</SectionTitle>
                                {p.skillsByCategory &&
                                Object.values(p.skillsByCategory).some((arr) => arr?.length > 0) ? (
                                  <div className="space-y-2">
                                    {Object.entries(p.skillsByCategory).map(([cat, skills]) => {
                                      if (!skills?.length) return null;
                                      return (
                                        <div key={cat} className="flex items-start gap-2">
                                          <span className="text-[10px] text-base-content/50 uppercase tracking-wide w-20 shrink-0 pt-0.5 font-semibold">
                                            {cat}
                                          </span>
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
                                    <span className="ml-1 text-base-content/40 normal-case">
                                      (~{p.yearsExperience} yr{p.yearsExperience !== 1 ? "s" : ""})
                                    </span>
                                  )}
                                </SectionTitle>
                                <div className="space-y-3">
                                  {p.experience.map((exp, i) => (
                                    <div key={i} className="bg-base-300/40 rounded-lg p-3 space-y-1.5">
                                      <div className="flex items-start justify-between gap-2 flex-wrap">
                                        <div>
                                          <p className="text-sm font-semibold text-base-content">{exp.title}</p>
                                          <p className="text-xs text-base-content/60">{exp.company}</p>
                                        </div>
                                        {exp.period && (
                                          <span className="text-xs text-base-content/40 flex items-center gap-1 shrink-0">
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
                                    <div key={i} className="bg-base-300/40 rounded-lg p-3 space-y-1.5">
                                      <p className="text-sm font-semibold text-base-content">{proj.name}</p>
                                      {proj.description && (
                                        <p className="text-xs text-base-content/70">{proj.description}</p>
                                      )}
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
                                    <div key={i} className="bg-base-300/40 rounded-lg p-3">
                                      <p className="text-sm font-semibold text-base-content">{edu.degree}</p>
                                      <p className="text-xs text-base-content/60">{edu.institution}</p>
                                      {edu.period && (
                                        <p className="text-xs text-base-content/40 mt-0.5">{edu.period}</p>
                                      )}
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
                        )}
                      </div>

                      <div className="p-3 flex justify-end">
                        <button
                          className="btn btn-ghost btn-xs text-error"
                          onClick={(e) => { e.stopPropagation(); handleDelete(c.id); }}
                        >
                          Remove candidate
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
    </div>
  );
}
