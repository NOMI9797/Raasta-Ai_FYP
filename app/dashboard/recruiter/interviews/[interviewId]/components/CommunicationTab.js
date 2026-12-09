"use client";

import { AlertTriangle, Loader2 } from "lucide-react";
import { formatPercent } from "../../../components/format";
import { SURFACE } from "@/components/ui/dashboard";

const PILL = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold";

const ERROR_LABELS = { voice: "Speaking pace and fluency", emotion: "Tone of voice", gaze: "Eye contact", face: "Facial expression", behavior: "Camera tracking" };
const EMOTION_BAR = {
  neutral: "progress-info", calm: "progress-info", happy: "progress-success",
  sad: "progress-warning", angry: "progress-error", fear: "progress-warning", disgust: "progress-error", surprise: "progress-secondary",
};

function Card({ title, score, weight, children }) {
  return (
    <div className={`${SURFACE} space-y-3 p-5`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[15px] font-bold tracking-tight">{title}</p>
        <div className="text-right">
          <p className="text-2xl font-bold tabular-nums leading-none">{score ?? "–"}</p>
          {weight != null && <p className="mt-1 text-[11px] text-base-content/60">{Math.round(weight * 100)}% of communication</p>}
        </div>
      </div>
      {score != null && <progress className="progress progress-primary h-1.5 w-full" value={score} max="100" aria-label={`${title} score`} />}
      {children}
    </div>
  );
}

function Stat({ label, value, hint }) {
  return (
    <div>
      <p className="text-xs font-semibold text-base-content/70">{label}</p>
      <p className="mt-0.5 text-sm font-bold tabular-nums">{value ?? "–"}</p>
      {hint && <p className="text-[11px] text-base-content/60">{hint}</p>}
    </div>
  );
}

export default function CommunicationTab({ detail }) {
  const { interview, candidate } = detail;
  const analysis = interview.analysis;
  const comm = candidate?.finalAnalysis?.communication;

  if (interview.analysisStatus !== "complete" || !analysis) {
    const working = ["pending", "processing"].includes(interview.analysisStatus) && interview.status === "completed";
    return (
      <div className={`${SURFACE} p-8 text-center`}>
        <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/[0.08] text-primary">
          {working ? <Loader2 className="animate-spin" size={20} /> : <AlertTriangle size={20} />}
        </span>
        <p className="font-bold">
          {working ? "The recording is being analysed" : interview.analysisStatus === "failed" ? "The analysis failed" : "No analysis yet"}
        </p>
        <p className="mt-1 text-sm text-base-content/70">
          {interview.status !== "completed" ? "Analysis starts after the interview is completed." : "This page updates by itself when it is ready."}
        </p>
      </div>
    );
  }

  const { voice, emotion, gaze, face, behavior, errors = {} } = analysis;
  const components = comm?.components || {};
  const weights = comm?.weights || {};
  const faceComposure = behavior?.expressions?.composure;
  const distribution = Object.entries(emotion?.distribution || {}).sort((a, b) => b[1] - a[1]);
  const notes = Object.entries(errors).filter(([, reason]) => reason && reason !== "disabled");

  return (
    <div className="space-y-4">
      <div className={`${SURFACE} flex flex-wrap items-center gap-5 p-5`}>
        <div className="rounded-xl bg-primary/[0.08] px-5 py-3">
          <p className="text-xs font-semibold text-primary">Communication score</p>
          <p className="text-3xl font-bold tabular-nums">{interview.communicationScore ?? comm?.score ?? "–"}</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Speaking pace" score={components.pace} weight={weights.pace}>
          {voice ? (
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Words per minute" value={voice.wpm != null ? Math.round(voice.wpm) : null} hint="Best between 110 and 160" />
              <Stat label="Speaking time" value={voice.durationSec != null ? `${Math.round(voice.durationSec)} s` : null} />
            </div>
          ) : <p className="text-xs text-base-content/70">Not measured.</p>}
          {voice?.source === "transcript" && <p className="text-xs text-base-content/70">There was no usable audio, so pace and pauses could not be measured.</p>}
        </Card>

        <Card title="Fluency" score={components.fluency} weight={weights.fluency}>
          {voice ? (
            <>
              <div className="grid grid-cols-3 gap-3">
                <Stat label="Fillers per minute" value={voice.fillerPerMin != null ? `${voice.estimated ? "~" : ""}${voice.fillerPerMin.toFixed(1)}` : null} hint={voice.estimated ? "estimated from the transcript" : undefined} />
                <Stat label="Time in pauses" value={voice.pauseRatio != null ? formatPercent(voice.pauseRatio) : null} />
                <Stat label="Long pauses" value={voice.longPauses ?? voice.pauseCount} hint={voice.longestPauseSec != null ? `longest ${voice.longestPauseSec.toFixed(1)} s` : undefined} />
              </div>
              {voice.fillerTop?.length > 0 && (
                <div className="flex flex-wrap gap-1 items-center">
                  <span className="mr-1 text-xs font-semibold text-base-content/70">Most used fillers</span>
                  {voice.fillerTop.map((f) => <span key={f} className={`${PILL} bg-base-200 text-base-content/80 [[data-theme=reachly-dark]_&]:bg-base-300/40`}>{f}</span>)}
                </div>
              )}
            </>
          ) : <p className="text-xs text-base-content/70">Not measured.</p>}
        </Card>

        <Card title="Eye contact" score={components.eyeContact} weight={weights.eyeContact}>
          {gaze ? (
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Looking at the screen" value={gaze.eyeContactScore != null ? `${Math.round(gaze.eyeContactScore)}%` : null} hint={gaze.source === "camera" ? (gaze.scope === "answering" ? "while answering" : "whole interview") : undefined} />
              <Stat label="Attention" value={gaze.attentionScore != null ? `${Math.round(gaze.attentionScore)}%` : null} />
              <Stat label="Looked away" value={gaze.lookAwayCount != null ? `${gaze.lookAwayCount} times` : null} hint={gaze.longestLookAwaySec != null ? `longest ${gaze.longestLookAwaySec.toFixed(1)} s` : undefined} />
              <Stat label="Face visible" value={formatPercent(gaze.faceDetectionRate)} />
            </div>
          ) : <p className="text-xs text-base-content/70">Not measured{errors.gaze ? `: ${errors.gaze}` : ""}.</p>}
        </Card>

        <Card title={emotion || faceComposure == null ? "Tone of voice" : "Composure (facial expression)"} score={components.composure} weight={weights.composure}>
          {!emotion && faceComposure != null ? (
            <div className="space-y-1.5">
              <p className="text-xs text-base-content/60">
                {faceComposure}% of the time the face looked calm or pleased
                {behavior.expressions.dominant ? <>, mostly <span className="font-semibold text-base-content">{behavior.expressions.dominant}</span></> : null}. The tone-of-voice model didn&apos;t run, so this is measured from the camera.
              </p>
            </div>
          ) : emotion ? (
            <div className="space-y-1.5">
              <p className="text-xs text-base-content/60">Mostly <span className="font-semibold text-base-content">{emotion.dominant}</span>{emotion.confidenceAvg != null ? ` (model confidence ${formatPercent(emotion.confidenceAvg)})` : ""}</p>
              {distribution.slice(0, 5).map(([label, share]) => (
                <div key={label} className="flex items-center gap-2 text-xs">
                  <span className="w-16 capitalize text-base-content/70">{label}</span>
                  <progress className={`progress h-1.5 flex-1 ${EMOTION_BAR[label] || "progress-primary"}`} value={Math.round(share * 100)} max="100" aria-label={`${label} share`} />
                  <span className="w-9 text-right font-semibold tabular-nums">{formatPercent(share)}</span>
                </div>
              ))}
              {face?.dominant && <p className="text-xs text-base-content/60 pt-1">Facial expression: mostly {face.dominant}</p>}
            </div>
          ) : <p className="text-xs text-base-content/70">Not measured.</p>}
        </Card>
      </div>

      {notes.length > 0 && (
        <div className={`${SURFACE} space-y-0.5 p-4 text-xs text-base-content/70`}>
          {notes.map(([key, reason]) => <p key={key}>{ERROR_LABELS[key] || key}: {reason}</p>)}
        </div>
      )}
    </div>
  );
}
