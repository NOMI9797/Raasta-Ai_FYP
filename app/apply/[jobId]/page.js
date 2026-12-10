"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Send, CheckCircle, Loader2, Briefcase, MapPin, AlertCircle, ShieldCheck } from "lucide-react";
import Logo from "@/components/brand/Logo";

// Mirrors MAX_RESUME_BYTES in libs/hiring/resume-text.js (that module is server-only)
const MAX_RESUME_BYTES = 5 * 1024 * 1024;

const words = (v) => String(v || "").replace(/_/g, "-").replace(/^./, (c) => c.toUpperCase());

// A light frame for the candidate pages: the brand on top, the content centred below
function ApplyFrame({ children }) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/[0.06] via-base-100 to-base-100">
      <header className="border-b border-base-300/70 bg-base-100/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Logo size={28} />
          <span className="text-xs text-base-content/60">Careers</span>
        </div>
      </header>
      {children}
    </div>
  );
}

export default function ApplyPage({ params }) {
  const { jobId } = params;
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    name: "",
    email: "",
    linkedinUrl: "",
    coverNote: "",
  });
  const [resumeFile, setResumeFile] = useState(null);

  useEffect(() => {
    fetch(`/api/hiring/apply/${jobId}/info`)
      .then((r) => r.json())
      .then((data) => {
        if (data.job) setJob(data.job);
        else setError(data.error || "Job not found");
      })
      .catch(() => setError("Failed to load job details"))
      .finally(() => setLoading(false));
  }, [jobId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim()) {
      setError("Name and email are required");
      return;
    }
    if (resumeFile && resumeFile.size > MAX_RESUME_BYTES) {
      setError("Resume must be 5 MB or smaller");
      return;
    }

    // Accept "linkedin.com/in/…" without the scheme
    const linkedinUrl = form.linkedinUrl.trim();
    const normalizedLinkedin =
      linkedinUrl && !/^https?:\/\//i.test(linkedinUrl) ? `https://${linkedinUrl}` : linkedinUrl;

    setSubmitting(true);
    setError("");

    try {
      const fd = new FormData();
      fd.append("name", form.name);
      fd.append("email", form.email);
      if (normalizedLinkedin) fd.append("linkedinUrl", normalizedLinkedin);
      if (form.coverNote) fd.append("coverNote", form.coverNote);
      if (resumeFile) fd.append("resume", resumeFile);
      // The job post's apply link says where the applicant came from (?src=linkedin); the server checks the value
      const source = new URLSearchParams(window.location.search).get("src");
      if (source) fd.append("source", source);

      const res = await fetch(`/api/hiring/apply/${jobId}`, {
        method: "POST",
        body: fd,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submission failed");
      setSubmitted(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <ApplyFrame>
        <div className="flex justify-center py-32">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </ApplyFrame>
    );
  }

  if (!job) {
    return (
      <ApplyFrame>
        <div className="mx-auto max-w-md px-4 py-24 text-center space-y-3">
          <AlertCircle className="h-12 w-12 text-error mx-auto" />
          <h1 className="text-xl font-semibold">Job not found</h1>
          <p className="text-base-content/60">{error || "This position may have been removed."}</p>
        </div>
      </ApplyFrame>
    );
  }

  if (submitted) {
    return (
      <ApplyFrame>
        <div className="mx-auto max-w-md px-4 py-24 text-center space-y-4" role="status">
          <div className="bg-success/10 rounded-full w-20 h-20 flex items-center justify-center mx-auto">
            <CheckCircle className="h-10 w-10 text-success" />
          </div>
          <h1 className="text-2xl font-bold">Application sent</h1>
          <p className="text-base-content/65">
            Thank you for applying to <strong>{job.title}</strong>. We will email you about the next step, which may be a short
            interview with the Raasta AI Interviewer.
          </p>
        </div>
      </ApplyFrame>
    );
  }

  return (
    <ApplyFrame>
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 lg:grid-cols-[minmax(0,1fr)_26rem]">
        {/* The job */}
        <section className="space-y-4 lg:pt-2">
          <p className="text-sm font-medium text-primary">Open position</p>
          <h1 className="text-3xl font-bold tracking-tight">{job.title}</h1>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {job.location && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-base-300 bg-base-100 px-3 py-1 text-base-content/75">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {job.location}
              </span>
            )}
            {job.employmentType && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-base-300 bg-base-100 px-3 py-1 text-base-content/75">
                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" /> {words(job.employmentType)}
              </span>
            )}
          </div>
          {job.formalDescription && (
            <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-base-content/80">{job.formalDescription}</div>
          )}
        </section>

        {/* Apply form */}
        <form onSubmit={handleSubmit} className="h-fit space-y-4 rounded-2xl border border-base-300 bg-base-100 p-6 shadow-sm lg:sticky lg:top-6">
          <h2 className="text-lg font-semibold">Apply for this position</h2>

          {error && (
            <div className="alert alert-error text-sm py-2" role="alert">
              <AlertCircle className="h-4 w-4" />
              {error}
            </div>
          )}

          <div className="form-control">
            <label className="label" htmlFor="apply-name">
              <span className="label-text">Full name *</span>
            </label>
            <input
              id="apply-name"
              type="text"
              autoComplete="name"
              className="input input-bordered w-full"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>

          <div className="form-control">
            <label className="label" htmlFor="apply-email">
              <span className="label-text">Email *</span>
            </label>
            <input
              id="apply-email"
              type="email"
              autoComplete="email"
              className="input input-bordered w-full"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </div>

          <div className="form-control">
            <label className="label" htmlFor="apply-linkedin">
              <span className="label-text">LinkedIn profile URL</span>
            </label>
            <input
              id="apply-linkedin"
              type="text"
              inputMode="url"
              autoComplete="url"
              className="input input-bordered w-full"
              placeholder="linkedin.com/in/your-name"
              value={form.linkedinUrl}
              onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })}
            />
          </div>

          <div className="form-control">
            <label className="label" htmlFor="apply-resume">
              <span className="label-text">Resume / CV</span>
            </label>
            <input
              id="apply-resume"
              type="file"
              className="file-input file-input-bordered w-full"
              accept=".pdf,.docx,.txt"
              aria-describedby="apply-resume-hint"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                setResumeFile(file);
                setError(file && file.size > MAX_RESUME_BYTES ? "Resume must be 5 MB or smaller" : "");
              }}
            />
            <label className="label">
              <span id="apply-resume-hint" className="label-text-alt text-base-content/60">
                PDF, DOCX or TXT, up to 5 MB
              </span>
            </label>
          </div>

          <div className="form-control">
            <label className="label" htmlFor="apply-cover-note">
              <span className="label-text">Cover note</span>
            </label>
            <textarea
              id="apply-cover-note"
              className="textarea textarea-bordered w-full"
              rows={4}
              placeholder="Why are you a great fit for this role?"
              value={form.coverNote}
              onChange={(e) => setForm({ ...form, coverNote: e.target.value })}
            />
          </div>

          <p className="flex gap-2 text-xs text-base-content/60">
            <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
            Your application is reviewed with AI-assisted screening, and a recruiter makes the final
            decision. See our{" "}
            <Link href="/privacy-policy" className="link link-primary" target="_blank">
              Privacy Policy
            </Link>
            .
            </span>
          </p>

          <button
            type="submit"
            className="btn btn-primary w-full gap-2"
            disabled={submitting}
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Submitting…
              </>
            ) : (
              <>
                <Send className="h-4 w-4" /> Submit application
              </>
            )}
          </button>
        </form>
      </div>
    </ApplyFrame>
  );
}
