"use client";

import { Bot, PlayCircle, User } from "lucide-react";
import { formatClock } from "../../../components/format";
import { SURFACE } from "@/components/ui/dashboard";

const KIND_LABEL = {
  greeting: "Greeting",
  question: "Question",
  follow_up: "Follow-up",
  answer: "Answer",
  closing: "Closing",
  system: "System",
};

/**
 * Chat-style transcript. Turns with a known offset can jump the recording to that moment.
 */
export default function TranscriptTab({ detail, onSeek }) {
  const { turns, candidate, recording } = detail;
  const canSeek = Boolean(recording.audioUrl || recording.videoUrl);

  if (!turns.length) {
    return (
      <div className={`${SURFACE} px-6 py-12 text-center`}>
        <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/[0.08] text-primary">
          <Bot size={20} />
        </span>
        <p className="font-bold">No transcript yet</p>
        <p className="text-sm text-base-content/70 mt-1">The conversation appears here once the interview starts.</p>
      </div>
    );
  }

  return (
    <div className={`${SURFACE} p-5 space-y-3`}>
      {turns.map((turn) => {
        const ai = turn.speaker === "ai";
        const seconds = turn.offsetMs != null ? turn.offsetMs / 1000 : null;
        return (
          <div key={turn.id} className={`chat ${ai ? "chat-start" : "chat-end"}`}>
            <div className="chat-header text-xs font-semibold text-base-content/70 flex items-center gap-1.5 mb-1">
              {ai ? <Bot size={12} /> : <User size={12} />}
              {ai ? "Raasta AI Interviewer" : candidate?.name || "Candidate"}
              <span className="inline-flex items-center rounded-full bg-base-200 px-1.5 py-px text-[10px] font-semibold text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300/40">{KIND_LABEL[turn.kind] || turn.kind}</span>
              {seconds != null && (
                canSeek ? (
                  <button
                    type="button"
                    className="inline-flex items-center gap-0.5 text-primary hover:underline tabular-nums"
                    onClick={() => onSeek(turn.offsetMs)}
                    aria-label={`Play the recording from ${formatClock(seconds)}`}
                  >
                    <PlayCircle size={12} />{formatClock(seconds)}
                  </button>
                ) : (
                  <span className="tabular-nums">{formatClock(seconds)}</span>
                )
              )}
            </div>
            <div
              className={`chat-bubble min-h-0 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap text-base-content before:hidden ${
                ai ? "bg-base-200 [[data-theme=reachly-dark]_&]:bg-base-300/40" : "bg-primary/10"
              }`}
            >
              {turn.text}
            </div>
          </div>
        );
      })}
    </div>
  );
}
