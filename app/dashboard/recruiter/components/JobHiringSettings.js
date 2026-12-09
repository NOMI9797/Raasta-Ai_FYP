"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Settings2, ChevronDown, AlertTriangle, Loader2, Clock } from "lucide-react";
import { getHiringConfig } from "@/libs/hiring/config";
import { CONTROL, CONTROL_OFF, CONTROL_ON } from "@/components/ui/dashboard";

// Number fields: the same height, border and focus as the dashboard's search and filter controls
const FIELD =
  "h-9 w-full rounded-lg border border-base-300 bg-base-100 px-3 text-sm tabular-nums outline-none transition-colors focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200";
const GROUP_TITLE = "text-[11px] font-semibold uppercase tracking-wide text-base-content/60";
import { INTERVIEW_LENGTH_PRESETS, MAX_INTERVIEW_MINUTES, MIN_INTERVIEW_MINUTES, clampMinutes, questionsThatFit } from "@/libs/interview/time-plan";

const WEIGHT_LABELS = { resume: "Resume fit", interview: "Interview", communication: "Communication" };

const NUMBER_FIELDS = [
  { key: "minFitScore", label: "Min fit score", min: 0, max: 100, hint: "0–100" },
  { key: "maxShortlist", label: "Max shortlist", min: 1, max: 1000, hint: "Blank = no cap", optional: true },
  { key: "questionCount", label: "Question pool", min: 3, max: 15, hint: "3–15 questions to choose from" },
  { key: "inviteExpiryHours", label: "Invite expiry (hours)", min: 1, max: 720 },
  { key: "finalThreshold", label: "Final threshold", min: 0, max: 100, hint: "0–100" },
];

const TOGGLES = [
  { key: "autoScreen", label: "Auto-screen", hint: "Score each application as it arrives" },
  { key: "autoInvite", label: "Auto-invite", hint: "Email the interview link when shortlisted" },
  { key: "recordVideo", label: "Record video", hint: "Record the camera during interviews" },
  { key: "trackBehavior", label: "Track behaviour", hint: "Measure eye contact, head movement and expressions from the camera (needs video)" },
  { key: "autoFinalize", label: "Auto-finalize", hint: "Apply final decisions without your approval" },
];

// Percentages that always add up to 100
function toPercents(weights) {
  const keys = Object.keys(WEIGHT_LABELS);
  const total = keys.reduce((sum, k) => sum + (weights[k] || 0), 0) || 1;
  const pct = Object.fromEntries(keys.map((k) => [k, Math.round(((weights[k] || 0) / total) * 100)]));
  pct[keys[0]] += 100 - keys.reduce((sum, k) => sum + pct[k], 0);
  return pct;
}

// Set one weight and rescale the others proportionally so the total stays 100
function rebalance(percents, changedKey, value) {
  const others = Object.keys(percents).filter((k) => k !== changedKey);
  const remaining = 100 - value;
  const othersTotal = others.reduce((sum, k) => sum + percents[k], 0);
  const next = { ...percents, [changedKey]: value };
  others.forEach((k, i) => {
    next[k] =
      othersTotal > 0 ? Math.round((percents[k] / othersTotal) * remaining) : Math.round(remaining / others.length) + (i === 0 ? remaining % others.length : 0);
  });
  const drift = 100 - Object.values(next).reduce((a, b) => a + b, 0);
  next[others[0]] += drift;
  return next;
}

function toForm(job) {
  const config = getHiringConfig(job);
  return { ...config, finalWeights: toPercents(config.finalWeights) };
}

// What the chosen length means for the interview, in the words the interviewer will act on
function lengthSummary(minutes, pool) {
  if (!(pool >= 1)) return "Set the question pool below to see how many questions fit.";
  const length = clampMinutes(minutes);
  const fit = questionsThatFit(length, 1000);
  const asked = Math.min(fit, pool);
  const parts = [
    `At ${length} minutes the interviewer asks ${asked} of the ${pool} questions${asked < pool ? " (the most important first, across every topic)" : ""}, adding follow-ups while time allows, and warns the candidate before time runs out.`,
  ];
  // The pool holds at most 15; a pool one short of what fits is close enough not to mention
  const roomFor = Math.min(fit, 15);
  if (roomFor - pool >= 2)
    parts.push(`This length has room for more: raise the question pool to ${roomFor} to use the time on new questions, not only follow-ups.`);
  return parts.join(" ");
}

/**
 * "Hiring automation" card: edits jobs.hiring_config (docs/ai-hiring/12-recruiter-ui.md §2).
 */
export default function JobHiringSettings({ job, onSaved }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => toForm(job));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState([]);

  const setNumber = (key, raw, optional) => {
    const value = raw === "" ? (optional ? null : "") : Number(raw);
    setForm((f) => ({ ...f, [key]: value }));
  };

  const save = async () => {
    setSaving(true);
    setErrors([]);
    try {
      const hiringConfig = {
        ...form,
        finalWeights: Object.fromEntries(Object.entries(form.finalWeights).map(([k, v]) => [k, v / 100])),
      };
      const res = await fetch(`/api/hiring/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hiringConfig }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors(data.details || [data.error || "Failed to save"]);
        throw new Error(data.error || "Failed to save");
      }
      setForm(toForm(data.job));
      onSaved?.(data.job);
      toast.success("Hiring settings saved");
    } catch (err) {
      toast.error(err.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-base-300 bg-base-100 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200">
      <button
        className="flex w-full items-center gap-3 rounded-2xl px-5 py-4 text-left transition-colors hover:bg-base-200/40"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/[0.08] text-primary">
          <Settings2 className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold tracking-tight">Hiring automation</p>
          <p className="mt-0.5 text-xs text-base-content/70">
            Min fit {form.minFitScore} · {form.maxShortlist == null ? "no shortlist cap" : `top ${form.maxShortlist}`}
            {" · "}interview up to {clampMinutes(form.interviewMaxMinutes)} min
            {" · "}auto-screen {form.autoScreen ? "on" : "off"} · auto-invite {form.autoInvite ? "on" : "off"}
          </p>
        </div>
        <ChevronDown className={`h-4 w-4 shrink-0 text-base-content/60 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      {open && (
        <div className="space-y-6 border-t border-base-300 p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            {TOGGLES.map(({ key, label, hint }) => (
              <label
                key={key}
                className="flex cursor-pointer items-start gap-3 rounded-xl border border-base-300 p-3 transition-colors hover:border-primary/30"
              >
                <input
                  type="checkbox"
                  className={`toggle toggle-sm mt-0.5 ${key === "autoFinalize" ? "toggle-warning" : "toggle-primary"}`}
                  checked={Boolean(form[key])}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.checked }))}
                />
                <span>
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="text-xs text-base-content/70">{hint}</span>
                </span>
              </label>
            ))}
          </div>

          {form.autoFinalize && (
            <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-warning/40 bg-warning/10 px-4 py-2.5 text-sm text-base-content">
              <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
              <span>Candidates will be rejected without your review.</span>
            </div>
          )}

          <div className="space-y-3 rounded-xl border border-base-300 bg-base-200/40 p-4 [[data-theme=reachly-dark]_&]:bg-base-300/20">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
              <p className="text-sm font-bold tracking-tight">Interview length</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {INTERVIEW_LENGTH_PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`${CONTROL} h-8 px-3 ${Number(form.interviewMaxMinutes) === m ? CONTROL_ON : CONTROL_OFF}`}
                  onClick={() => setForm((f) => ({ ...f, interviewMaxMinutes: m }))}
                >
                  {m} min
                </button>
              ))}
              <label className="ml-1 flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-base-content/70">Custom</span>
                <input
                  type="number"
                  className={`${FIELD} h-8 w-20`}
                  min={MIN_INTERVIEW_MINUTES}
                  max={MAX_INTERVIEW_MINUTES}
                  value={form.interviewMaxMinutes ?? ""}
                  onChange={(e) => setNumber("interviewMaxMinutes", e.target.value)}
                  aria-label="Interview length in minutes"
                />
                <span className="text-base-content/70">
                  min ({MIN_INTERVIEW_MINUTES}–{MAX_INTERVIEW_MINUTES})
                </span>
              </label>
            </div>
            <p className="text-xs text-base-content/70">{lengthSummary(form.interviewMaxMinutes, Number(form.questionCount) || 0)}</p>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {NUMBER_FIELDS.map(({ key, label, min, max, hint, optional }) => (
              <label key={key} className="flex flex-col">
                <span className="mb-1.5 text-xs font-semibold text-base-content/80">{label}</span>
                <input
                  type="number"
                  className={FIELD}
                  min={min}
                  max={max}
                  value={form[key] ?? ""}
                  placeholder={optional ? "No cap" : ""}
                  onChange={(e) => setNumber(key, e.target.value, optional)}
                />
                {hint && <span className="mt-1 text-xs text-base-content/60">{hint}</span>}
              </label>
            ))}
          </div>

          <div>
            <p className={`${GROUP_TITLE} mb-3`}>Final score weights</p>
            <div className="space-y-2.5">
              {Object.entries(WEIGHT_LABELS).map(([key, label]) => (
                <div key={key} className="flex items-center gap-3">
                  <span className="w-28 text-sm text-base-content/80">{label}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    className="range range-xs range-primary flex-1"
                    value={form.finalWeights[key]}
                    onChange={(e) => setForm((f) => ({ ...f, finalWeights: rebalance(f.finalWeights, key, Number(e.target.value)) }))}
                  />
                  <span className="w-12 text-right text-sm font-semibold tabular-nums">{form.finalWeights[key]}%</span>
                </div>
              ))}
            </div>
          </div>

          {errors.length > 0 && (
            <ul className="text-xs text-error list-disc list-inside">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}

          <div className="flex justify-end gap-2 border-t border-base-300 pt-4">
            <button className={`${CONTROL} ${CONTROL_OFF} disabled:opacity-50`} onClick={() => setForm(toForm(job))} disabled={saving}>
              Reset
            </button>
            <button className={`${CONTROL} ${CONTROL_ON} disabled:opacity-60`} onClick={save} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save settings
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
