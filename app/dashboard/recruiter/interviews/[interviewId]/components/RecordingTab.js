"use client";

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useDialog } from "@/components/ui/DialogProvider";
import { Download, Film, Loader2, Trash2 } from "lucide-react";
import { formatClock } from "../../../components/format";
import { CONTROL, CONTROL_OFF, SURFACE } from "@/components/ui/dashboard";

const LABEL = "text-[11px] font-semibold uppercase tracking-wide text-base-content/70";
const ICON_TILE = "mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/[0.08] text-primary";

/**
 * Audio/video player with a marker for every question. `seek` ({ ms, nonce }) jumps the player,
 * e.g. from a transcript line. Deleting removes the files; scores and the transcript stay.
 */
export default function RecordingTab({ detail, seek, onChanged }) {
  const { confirm } = useDialog();
  const { interview, turns, recording } = detail;
  const mediaRef = useRef(null);
  const [duration, setDuration] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const hasVideo = Boolean(recording.videoUrl);
  const src = recording.videoUrl || recording.audioUrl;

  // Jump to a moment chosen elsewhere (transcript). Waits for the metadata when the player is still loading.
  useEffect(() => {
    const media = mediaRef.current;
    if (!seek || !media) return undefined;
    const go = () => {
      media.currentTime = seek.ms / 1000;
      media.play().catch(() => {}); // the browser may require a click first
    };
    if (media.readyState >= 1) {
      go();
      return undefined;
    }
    media.addEventListener("loadedmetadata", go, { once: true });
    return () => media.removeEventListener("loadedmetadata", go);
  }, [seek, src]);

  const jump = (ms) => {
    const media = mediaRef.current;
    if (!media) return;
    media.currentTime = ms / 1000;
    media.play().catch(() => {});
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: "Delete this recording permanently?",
      message: "The audio and video files are removed. Scores, the transcript and the analysis stay, but the interview can no longer be re-analysed.",
      confirmText: "Delete recording",
      tone: "danger",
    });
    if (!ok) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/hiring/interviews/${interview.id}/recording`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete the recording");
      toast.success("Recording deleted");
      await onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  if (recording.deleted) {
    return (
      <div className={`${SURFACE} p-8 text-center`}>
        <span className={ICON_TILE}>
          <Trash2 size={20} />
        </span>
        <p className="font-bold">The recording was deleted</p>
        <p className="mt-1 text-sm text-base-content/70">
          Scores, the transcript and the analysis are still available.
          {recording.retentionDays > 0 && ` Recordings are deleted by a recruiter, or automatically ${recording.retentionDays} days after the interview.`}
        </p>
      </div>
    );
  }

  if (!src && recording.refreshingLinks) {
    return (
      <div className={`${SURFACE} p-8 text-center`}>
        <span className={ICON_TILE}>
          <Loader2 className="animate-spin" size={20} />
        </span>
        <p className="font-bold">Getting a fresh link to the recording</p>
      </div>
    );
  }

  if (!src) {
    const waiting = ["none", "uploading"].includes(recording.status);
    // The parts the candidate's browser sent are kept: a failed join can be tried again
    const received = (recording.parts?.audio || 0) + (recording.parts?.video || 0);
    const failed = recording.status === "failed";
    return (
      <div className={`${SURFACE} p-8 text-center`}>
        <span className={ICON_TILE}>
          {waiting && interview.status === "completed" ? <Loader2 className="animate-spin" size={20} /> : <Film size={20} />}
        </span>
        <p className="font-bold">
          {failed && received > 0 ? "The recording was received but couldn't be put together" : failed ? "No recording was received" : waiting ? "No recording available yet" : "No recording available"}
        </p>
        <p className="mt-1 text-sm text-base-content/70">
          {failed && received > 0
            ? `The candidate's browser uploaded ${received} parts, and they are still stored. Press Re-analyse above to try again.`
            : waiting
              ? "It is joined together after the interview ends."
              : "The candidate's browser didn't upload any audio or video."}
        </p>
        {failed && recording.problem && (
          <p className="mx-auto mt-4 max-w-xl break-words rounded-xl border border-error/30 bg-error/10 p-3 text-left text-sm text-error">{recording.problem}</p>
        )}
      </div>
    );
  }

  // MediaRecorder files can report an infinite length, so fall back to what the interview recorded
  const knownOffsets = turns.map((t) => t.offsetMs).filter((v) => v != null);
  const total = (Number.isFinite(duration) && duration > 0 ? duration : null)
    ?? interview.durationSec
    ?? (knownOffsets.length ? Math.max(...knownOffsets) / 1000 + 30 : null);
  let questionNumber = 0;
  const markers = turns
    .filter((t) => t.speaker === "ai" && ["question", "follow_up"].includes(t.kind) && t.offsetMs != null)
    .map((t) => {
      if (t.kind === "question") questionNumber += 1;
      return { id: t.id, ms: t.offsetMs, label: t.kind === "question" ? `Q${questionNumber}` : "F", follow: t.kind === "follow_up", text: t.text };
    });

  return (
    <div className={`${SURFACE} max-w-4xl space-y-5 p-5`}>
      <p className={LABEL}>{hasVideo ? "Video recording" : "Audio recording"}</p>
      {hasVideo ? (
        <video
          ref={mediaRef}
          key={src}
          src={src}
          controls
          preload="metadata"
          className="max-h-[28rem] w-full rounded-xl bg-black"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        />
      ) : (
        <audio
          ref={mediaRef}
          key={src}
          src={src}
          controls
          preload="metadata"
          className="w-full"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        />
      )}

      {markers.length > 0 && total ? (
        <div>
          <p className={`${LABEL} mb-2`}>Questions on the timeline</p>
          <div className="relative h-9 rounded-xl border border-base-300 bg-base-200/40 [[data-theme=reachly-dark]_&]:bg-base-300/20">
            {markers.map((m) => (
              <button
                key={m.id}
                type="button"
                title={`${m.label} · ${formatClock(m.ms / 1000)} · ${m.text}`}
                aria-label={`${m.label} at ${formatClock(m.ms / 1000)}`}
                className={`absolute -translate-x-1/2 rounded-md px-1.5 text-[10px] font-semibold transition hover:brightness-110 ${m.follow ? "top-2.5 h-4 bg-primary/20 text-primary" : "top-1.5 h-6 bg-primary text-primary-content"}`}
                style={{ left: `${Math.min(98, Math.max(2, (m.ms / 1000 / total) * 100))}%` }}
                onClick={() => jump(m.ms)}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-base-content/70">Q = question, F = follow-up. Select one to jump there.</p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 border-t border-base-300 pt-4">
        {recording.audioUrl && (
          <a href={recording.audioUrl} className={`${CONTROL} ${CONTROL_OFF}`} download>
            <Download size={14} /> Audio
          </a>
        )}
        {recording.videoUrl && (
          <a href={recording.videoUrl} className={`${CONTROL} ${CONTROL_OFF}`} download>
            <Download size={14} /> Video
          </a>
        )}
        <button
          className={`${CONTROL} ml-auto border-error/30 text-error hover:border-error/50 hover:bg-error/10 disabled:opacity-50`}
          onClick={handleDelete}
          disabled={deleting}
        >
          {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Delete recording
        </button>
      </div>
      <p className="text-xs text-base-content/70">
        Links work for {Math.round(recording.expiresInSec / 60)} minutes. Reload the page for fresh ones. Candidates agreed to the recording before the interview.
        {recording.deletesOn && ` It is deleted automatically on ${new Date(recording.deletesOn).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}; the scores and transcript stay.`}
      </p>
    </div>
  );
}
