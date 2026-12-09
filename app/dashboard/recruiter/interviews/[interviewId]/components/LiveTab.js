"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Radio, ShieldAlert, User, WifiOff } from "lucide-react";
import ScoreBadge from "../../../components/ScoreBadge";
import { SURFACE } from "@/components/ui/dashboard";

const PILL = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold";
const LABEL = "text-[11px] font-semibold uppercase tracking-wide text-base-content/70";

const INTEGRITY_LABEL = {
  tab_hidden: "Left the interview tab",
  tab_visible: "Came back to the tab",
  mic_muted: "Muted the microphone",
  net_offline: "Lost the internet connection",
};
const STATUS_NOTE = {
  disconnected: "The candidate's connection dropped. They have a few minutes to rejoin.",
  time_up: "Time is up.",
};
const FINISHED = ["completed", "abandoned"];
const MAX_FEED = 200;

// The feed starts from the transcript saved so far, then grows with live events
function feedFromTurns(turns) {
  return turns.map((t) => ({ key: `turn-${t.id}`, kind: t.speaker === "ai" ? "ai" : "candidate", text: t.text, label: t.kind }));
}

/**
 * Read-only live view of an interview in progress. Everything arrives over server-sent events
 * from /api/hiring/interviews/[id]/stream; nothing here can affect the interview.
 */
export default function LiveTab({ detail, onFinished }) {
  const { interview } = detail;
  const [feed, setFeed] = useState(() => feedFromTurns(detail.turns));
  const [scores, setScores] = useState({}); // by response id, for answers scored while watching
  const [pending, setPending] = useState(""); // what the candidate is saying right now
  const [question, setQuestion] = useState(null); // { index, total, text, kind }
  const [note, setNote] = useState(null);
  const [connection, setConnection] = useState("connecting"); // connecting | live | lost | unavailable
  const endRef = useRef(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    const source = new EventSource(`/api/hiring/interviews/${interview.id}/stream`);
    const add = (item) => setFeed((prev) => [...prev, item].slice(-MAX_FEED));

    source.onopen = () => setConnection("live");
    source.onerror = () => setConnection((c) => (c === "unavailable" ? c : "lost"));
    source.onmessage = (message) => {
      let event;
      try {
        event = JSON.parse(message.data);
      } catch {
        return;
      }
      switch (event.type) {
        case "connected":
          setConnection("live");
          break;
        case "error":
          // The server can't relay events; stop retrying
          setConnection("unavailable");
          source.close();
          break;
        case "question":
          setQuestion({ index: event.index, total: event.total, text: event.text, kind: event.kind });
          add({ key: `q-${event.at}-${event.index}`, kind: "ai", text: event.text, label: event.kind });
          setPending("");
          break;
        case "caption_final":
          setPending((prev) => `${prev} ${event.text}`.trim());
          break;
        case "answer_finalized":
          add({ key: `a-${event.responseId}`, kind: "candidate", text: event.text, label: event.isFollowUp ? "follow-up answer" : "answer", responseId: event.responseId });
          setPending("");
          break;
        case "answer_scored":
          setScores((prev) => ({ ...prev, [event.responseId]: { score: event.score, reasoning: event.reasoning, fallback: event.fallback } }));
          break;
        case "integrity":
          add({ key: `i-${event.at}-${event.event}`, kind: "integrity", text: INTEGRITY_LABEL[event.event] || event.event });
          break;
        case "status":
          setNote(STATUS_NOTE[event.status] || null);
          if (FINISHED.includes(event.status) && !finishedRef.current) {
            finishedRef.current = true;
            source.close();
            onFinished();
          }
          break;
        default:
          break;
      }
    };
    return () => source.close();
  }, [interview.id, onFinished]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [feed.length, pending]);

  const lastQuestion = question || (() => {
    const last = [...feed].reverse().find((f) => f.kind === "ai");
    return last ? { text: last.text } : null;
  })();

  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {connection === "live" && (
          <span className={`${PILL} bg-error/10 text-error`}>
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-error opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-error" />
            </span>
            <Radio size={12} aria-hidden="true" /> Live
          </span>
        )}
        {connection === "connecting" && <span className={`${PILL} bg-base-200 text-base-content/80 [[data-theme=reachly-dark]_&]:bg-base-300/40`}>Connecting…</span>}
        {connection === "lost" && <span className={`${PILL} bg-warning/10 text-warning`}><WifiOff size={12} /> Reconnecting…</span>}
        {connection === "unavailable" && <span className={`${PILL} bg-error/10 text-error`}><WifiOff size={12} /> Live updates unavailable</span>}
        <span className="text-base-content/70">Read-only: nothing you do here affects the interview.</span>
      </div>

      {note && <div className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning">{note}</div>}

      <div className={`${SURFACE} space-y-4 p-5`}>
      <div className="rounded-xl border border-primary/15 bg-primary/5 p-3">
        <p className={`${LABEL} mb-1`}>
          {question?.total && question.index ? `Question ${question.index} of ${question.total}` : "Current question"}
          {question?.kind === "follow_up" ? " · follow-up" : ""}
        </p>
        <p className="text-sm font-medium">{lastQuestion?.text || "Waiting for the first question…"}</p>
      </div>

      <div className="space-y-2" aria-live="polite">
        {feed.map((item) => {
          if (item.kind === "integrity") {
            return (
              <p key={item.key} className="flex w-fit items-center gap-1.5 rounded-full bg-warning/10 px-2.5 py-0.5 text-xs font-semibold text-warning">
                <ShieldAlert size={13} /> {item.text}
              </p>
            );
          }
          const ai = item.kind === "ai";
          const score = item.responseId ? scores[item.responseId] : null;
          return (
            <div key={item.key} className={`chat ${ai ? "chat-start" : "chat-end"}`}>
              <div className="chat-header mb-0.5 flex items-center gap-1.5 text-xs text-base-content/70">
                {ai ? <Bot size={12} /> : <User size={12} />}
                {ai ? "Raasta AI Interviewer" : "Candidate"}
                {item.label && (
                  <span className="rounded-full bg-base-200 px-2 py-0.5 text-[10px] font-semibold text-base-content/80 [[data-theme=reachly-dark]_&]:bg-base-300/40">
                    {String(item.label).replace("_", " ")}
                  </span>
                )}
                {score && <ScoreBadge label="Score" score={score.score} size="badge-xs" title={score.reasoning || "Answer score"} />}
              </div>
              <div className={`chat-bubble text-sm whitespace-pre-wrap ${ai ? "" : "chat-bubble-primary"}`}>{item.text}</div>
            </div>
          );
        })}
        {pending && (
          <div className="chat chat-end opacity-70">
            <div className="chat-header mb-0.5 text-xs text-base-content/70">Candidate · speaking…</div>
            <div className="chat-bubble chat-bubble-primary text-sm">{pending}</div>
          </div>
        )}
        <div ref={endRef} />
      </div>
      </div>
    </div>
  );
}
