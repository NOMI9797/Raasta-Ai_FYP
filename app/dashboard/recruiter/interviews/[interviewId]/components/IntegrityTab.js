"use client";

import { formatClock } from "../../../components/format";
import { SURFACE } from "@/components/ui/dashboard";

const INSET = "rounded-xl border border-base-300 bg-base-200/40 p-3 [[data-theme=reachly-dark]_&]:bg-base-300/20";

const EVENT_LABEL = {
  tab_hidden: "Left the interview tab",
  tab_visible: "Came back to the tab",
  mic_muted: "Muted the microphone",
  net_offline: "Lost the internet connection",
  non_english_speech: "Spoke a language other than English (reminded to answer in English)",
};

export default function IntegrityTab({ detail }) {
  const { interview } = detail;
  const summary = interview.analysis?.integrity;
  const camera = interview.analysis?.behavior?.integrity;
  const events = (Array.isArray(interview.integrityEvents) ? interview.integrityEvents : [])
    .filter((e) => e?.at)
    .sort((a, b) => new Date(a.at) - new Date(b.at));
  const startedAt = interview.startedAt ? new Date(interview.startedAt).getTime() : null;

  return (
    <div className="space-y-5">
      {summary && (
        <div className={`${SURFACE} grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 md:grid-cols-6`}>
          {[
            ["Times the tab was left", summary.tabHiddenCount],
            ["Total time away", summary.tabHiddenSec != null ? `${summary.tabHiddenSec} s` : null],
            ["Microphone muted", summary.micMutedCount],
            ["Connection lost", summary.offlineCount],
            ["Reminded to use English", summary.languageNoticeCount],
            ...(camera ? [["Face out of view", camera.faceAbsentCount], ["Second face in view", camera.multipleFacesCount]] : []),
          ].map(([label, value]) => (
            <div key={label} className={INSET}>
              <p className="text-xs font-semibold text-base-content/70">{label}</p>
              <p className="mt-1 text-xl font-bold tabular-nums">{value ?? "–"}</p>
            </div>
          ))}
        </div>
      )}

      {events.length === 0 ? (
        <div className={`${SURFACE} p-8 text-center`}>
          <p className="font-bold">Nothing unusual recorded</p>
          <p className="mt-1 text-sm text-base-content/70">No tab switches, muted microphone or lost connection during this interview.</p>
        </div>
      ) : (
        <ol className={`${SURFACE} divide-y divide-base-300 px-5 py-1`}>
          {events.map((e, i) => (
            <li key={`${e.at}-${i}`} className="flex items-center gap-3 py-2.5 text-sm">
              <span className="w-14 font-semibold tabular-nums text-primary">
                {startedAt ? formatClock((new Date(e.at).getTime() - startedAt) / 1000) : "–"}
              </span>
              <span>{EVENT_LABEL[e.type] || e.type}</span>
              <span className="ml-auto text-xs text-base-content/60">{new Date(e.at).toLocaleTimeString()}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
