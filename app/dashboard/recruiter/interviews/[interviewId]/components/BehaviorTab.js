"use client";

import { AlertTriangle, Eye, Loader2, ScanFace, Users } from "lucide-react";
import { formatClock, formatPercent } from "../../../components/format";
import { SURFACE } from "@/components/ui/dashboard";

// Dashboard design: white panels, tinted inner tiles, calm notes
const INSET = "rounded-xl border border-base-300 bg-base-200/40 p-3 [[data-theme=reachly-dark]_&]:bg-base-300/20";
const LABEL = "text-[11px] font-semibold uppercase tracking-wide text-base-content/70";
const PANEL_TITLE = "text-[15px] font-bold tracking-tight";
const MINI_LABEL = "text-xs font-semibold text-base-content/70";
const MINI_VALUE = "text-sm font-bold tabular-nums";

function Empty({ icon, title, children }) {
  return (
    <div className={`${SURFACE} p-8 text-center`}>
      <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/[0.08] text-primary">{icon}</span>
      <p className="font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-xl text-sm text-base-content/70">{children}</p>
    </div>
  );
}

// Colours for the strips: where the candidate looked, and what the face showed
const GAZE = {
  center: { label: "Looking at the screen", bar: "bg-success" },
  left: { label: "Looking left", bar: "bg-warning" },
  right: { label: "Looking right", bar: "bg-warning" },
  up: { label: "Looking up", bar: "bg-info" },
  down: { label: "Looking down", bar: "bg-info" },
  no_face: { label: "Face not visible", bar: "bg-base-300" },
};
const EXPRESSION = {
  neutral: { label: "Neutral", bar: "bg-base-content/25" },
  happy: { label: "Pleased / smiling", bar: "bg-success" },
  surprised: { label: "Surprised", bar: "bg-secondary" },
  concerned: { label: "Concerned", bar: "bg-warning" },
  tense: { label: "Tense", bar: "bg-error" },
};

function Stat({ icon: Icon, label, value, hint }) {
  return (
    <div className={`${SURFACE} p-4`}>
      <p className="flex items-center gap-1.5 text-xs font-semibold text-base-content/70">{Icon && <Icon size={13} className="text-primary" aria-hidden="true" />}{label}</p>
      <p className="mt-1.5 text-2xl font-bold tabular-nums">{value ?? "–"}</p>
      {hint && <p className="mt-0.5 text-[11px] leading-tight text-base-content/60">{hint}</p>}
    </div>
  );
}

function Bars({ items, palette }) {
  return (
    <div className="space-y-1.5">
      {items.map(([key, share]) => (
        <div key={key} className="flex items-center gap-2 text-xs">
          <span className="w-36 text-base-content/70 truncate">{palette[key]?.label || key}</span>
          <div className="flex-1 h-2.5 bg-base-300/60 rounded-full overflow-hidden" role="presentation">
            <div className={`h-full ${palette[key]?.bar || "bg-primary"}`} style={{ width: `${Math.min(100, Math.max(0, share))}%` }} />
          </div>
          <span className="w-10 text-right font-semibold tabular-nums">{Math.round(share)}%</span>
        </div>
      ))}
    </div>
  );
}

/** One coloured cell per point of the timeline; selecting a cell jumps the recording there. */
function Strip({ title, points, field, palette, onSeek, markers = [], total }) {
  return (
    <div>
      <p className={`${LABEL} mb-1.5`}>{title}</p>
      <div className="relative">
        <div className="flex h-5 overflow-hidden rounded-md border border-base-300 bg-base-200">
          {points.map((p) => {
            const key = p[field];
            const meta = palette[key];
            return (
              <button
                key={p.t}
                type="button"
                tabIndex={-1}
                title={`${formatClock(p.t)} · ${meta?.label || "Unknown"}`}
                aria-label={`${formatClock(p.t)} ${meta?.label || "unknown"}`}
                className={`${meta?.bar || "bg-base-200"} hover:brightness-110`}
                style={{ flex: "1 1 0", minWidth: 1 }}
                onClick={() => onSeek?.(p.t * 1000)}
              />
            );
          })}
        </div>
        {markers.map((m) => (
          <span
            key={m.key}
            className="absolute -bottom-2 w-px h-2 bg-base-content/60"
            style={{ left: `${Math.min(100, (m.sec / total) * 100)}%` }}
            title={m.label}
          />
        ))}
      </div>
    </div>
  );
}

const FLAG_LABEL = { face_absent: "Face not visible", multiple_faces: "A second face was in view" };

export default function BehaviorTab({ detail, onSeek }) {
  const { interview, turns } = detail;
  const analysis = interview.analysis;
  const behavior = analysis?.behavior;

  if (interview.analysisStatus !== "complete" || !analysis) {
    const working = ["pending", "processing"].includes(interview.analysisStatus) && interview.status === "completed";
    return (
      <Empty
        icon={working ? <Loader2 className="animate-spin" size={20} /> : <ScanFace size={20} />}
        title={working ? "The interview is being analysed" : "No behaviour analysis yet"}
      >
        {interview.status !== "completed" ? "It is measured from the camera and analysed after the interview is completed." : "This page updates by itself when it is ready."}
      </Empty>
    );
  }

  if (!behavior) {
    return (
      <Empty icon={<ScanFace size={20} />} title="No camera behaviour was measured">
        {analysis.errors?.behavior || "Camera tracking was off for this interview."}
      </Empty>
    );
  }

  const { eyeContact, head, blinks, expressions, integrity, timeline = [], perAnswer = [] } = behavior;
  const answering = behavior.answering;
  const headline = answering?.eyeContact || eyeContact;
  const total = Math.max(1, timeline.at(-1)?.t + 2 || behavior.durationSec);
  const gazeBars = Object.entries(eyeContact.distribution || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const expressionBars = Object.entries(expressions.distribution || {}).map(([k, v]) => [k, v * 100]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const answerMarkers = perAnswer.map((a, i) => ({ key: a.id, sec: a.startSec, label: `Answer ${i + 1} · ${formatClock(a.startSec)}` }));
  const textOf = (id) => {
    const turn = turns.find((t) => `turn-${t.seq}` === id);
    const words = String(turn?.text || "").split(/\s+/).slice(0, 9).join(" ");
    return words ? `${words}${String(turn.text).split(/\s+/).length > 9 ? "…" : ""}` : "";
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <Stat icon={Eye} label={answering ? "Looking at the screen (answering)" : "Looking at the screen"} value={headline.score != null ? `${Math.round(headline.score)}%` : null} hint={answering ? `${Math.round(eyeContact.score ?? 0)}% over the whole interview` : undefined} />
        <Stat label="Face visible" value={formatPercent(behavior.faceVisibleRate)} />
        <Stat label="Head steadiness" value={head.stability != null ? `${head.stability}/100` : null} hint={head.movementDegPerSec != null ? `${head.movementDegPerSec} °/s of movement` : undefined} />
        <Stat label="Blinks per minute" value={blinks.perMin} hint="typical is 10 to 25" />
        <Stat label="Most common expression" value={EXPRESSION[expressions.dominant]?.label || "–"} hint={expressions.composure != null ? `${expressions.composure}% calm or pleased` : undefined} />
      </div>

      {timeline.length > 0 && (
        <section className={`${SURFACE} space-y-4 p-5`} aria-label="Timeline">
          <h2 className={PANEL_TITLE}>Through the interview</h2>
          <Strip title="Where they looked" points={timeline} field="gaze" palette={GAZE} onSeek={onSeek} markers={answerMarkers} total={total} />
          <Strip title="Facial expression" points={timeline} field="expression" palette={EXPRESSION} onSeek={onSeek} total={total} />
          <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[11px] text-base-content/70">
            {["center", "left", "up", "no_face"].map((k) => (
              <span key={k} className="flex items-center gap-1.5"><span className={`w-2.5 h-2.5 rounded-sm ${GAZE[k].bar}`} />{k === "left" ? "Looking sideways" : k === "up" ? "Looking up or down" : GAZE[k].label}</span>
            ))}
            <span className="text-base-content/60">Ticks under the first strip mark where each answer began. Select a cell to jump the recording there.</span>
          </div>
        </section>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <section className={`${SURFACE} space-y-3 p-5`}>
          <h2 className={PANEL_TITLE}>Eye contact</h2>
          <Bars items={gazeBars} palette={GAZE} />
          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className={INSET}><p className={MINI_LABEL}>Looked away</p><p className={`${MINI_VALUE} mt-0.5`}>{eyeContact.lookAwayCount} times</p></div>
            <div className={INSET}><p className={MINI_LABEL}>Longest</p><p className={`${MINI_VALUE} mt-0.5`}>{eyeContact.longestLookAwaySec} s</p></div>
            <div className={INSET}><p className={MINI_LABEL}>In total</p><p className={`${MINI_VALUE} mt-0.5`}>{eyeContact.totalLookAwaySec} s</p></div>
          </div>
        </section>

        <section className={`${SURFACE} space-y-3 p-5`}>
          <h2 className={PANEL_TITLE}>Facial expressions</h2>
          {expressionBars.length ? <Bars items={expressionBars} palette={EXPRESSION} /> : <p className="text-xs text-base-content/70">Not measured.</p>}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className={INSET}><p className={MINI_LABEL}>Smiling</p><p className={`${MINI_VALUE} mt-0.5`}>{expressions.smileRate != null ? formatPercent(expressions.smileRate) : "–"}</p></div>
            <div className={INSET}><p className={MINI_LABEL}>Calm or pleased</p><p className={`${MINI_VALUE} mt-0.5`}>{expressions.composure != null ? `${expressions.composure}%` : "–"}</p></div>
          </div>
        </section>

        <section className={`${SURFACE} space-y-3 p-5 md:col-span-2`}>
          <h2 className={PANEL_TITLE}>Head movement</h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className={INSET}><p className={MINI_LABEL}>Nods</p><p className={`${MINI_VALUE} mt-0.5`}>{head.nods}</p></div>
            <div className={INSET}><p className={MINI_LABEL}>Head shakes</p><p className={`${MINI_VALUE} mt-0.5`}>{head.shakes}</p></div>
            <div className={INSET}><p className={MINI_LABEL}>Turn left–right</p><p className={`${MINI_VALUE} mt-0.5`}>{head.yawStdDeg != null ? `±${head.yawStdDeg}°` : "–"}</p></div>
            <div className={INSET}><p className={MINI_LABEL}>Tip up–down</p><p className={`${MINI_VALUE} mt-0.5`}>{head.pitchStdDeg != null ? `±${head.pitchStdDeg}°` : "–"}</p></div>
            <div className={INSET}><p className={MINI_LABEL}>Head tilt</p><p className={`${MINI_VALUE} mt-0.5`}>{head.tiltAvgDeg != null ? `${head.tiltAvgDeg}°` : "–"}</p></div>
          </div>
        </section>
      </div>

      {perAnswer.length > 0 && (
        <section aria-label="Per answer" className={`${SURFACE} overflow-hidden`}>
          <h2 className={`${PANEL_TITLE} border-b border-base-300 px-5 py-3.5`}>Answer by answer</h2>
          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr className="border-base-300 bg-base-200/60 text-xs font-bold text-base-content [[data-theme=reachly-dark]_&]:bg-base-300/30"><th>Answer</th><th className="text-right">Looking at the screen</th><th className="text-right">Looked away</th><th>Expression</th><th className="text-right">Head movement</th></tr>
              </thead>
              <tbody>
                {perAnswer.map((a, i) => (
                  <tr key={a.id} className={`border-base-300 ${a.eyeContact == null ? "opacity-50" : ""}`}>
                    <td>
                      <button type="button" className="link link-hover text-left" onClick={() => onSeek?.(a.startSec * 1000)} title="Jump to this answer in the recording">
                        <span className="font-medium tabular-nums">{formatClock(a.startSec)}</span>
                        <span className="text-base-content/70"> · {textOf(a.id) || `Answer ${i + 1}`}</span>
                      </button>
                    </td>
                    <td className="text-right tabular-nums">{a.eyeContact != null ? `${Math.round(a.eyeContact)}%` : "–"}</td>
                    <td className="text-right tabular-nums">{a.lookAwayCount ?? "–"}</td>
                    <td>{EXPRESSION[a.dominantExpression]?.label || "–"}</td>
                    <td className="text-right tabular-nums">{a.headMovementDegPerSec != null ? `${a.headMovementDegPerSec} °/s` : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section aria-label="Camera integrity signals" className={`${SURFACE} space-y-2 p-5`}>
        <h2 className={PANEL_TITLE}>Camera signals worth a look</h2>
        {integrity.events.length === 0 ? (
          <p className="text-sm text-base-content/70">The face stayed in view throughout, and no second face appeared.</p>
        ) : (
          <ul className="divide-y divide-base-300">
            {integrity.events.map((e, i) => (
              <li key={`${e.type}-${i}`} className="flex items-center gap-3 py-2 text-sm">
                {e.type === "multiple_faces" ? <Users size={15} className="text-warning" aria-hidden="true" /> : <AlertTriangle size={15} className="text-warning" aria-hidden="true" />}
                <button type="button" className="w-14 text-left font-semibold tabular-nums text-primary hover:underline" onClick={() => onSeek?.(e.fromSec * 1000)}>{formatClock(e.fromSec)}</button>
                <span>{FLAG_LABEL[e.type] || e.type}</span>
                <span className="ml-auto text-xs font-semibold text-base-content/70">{Math.round(e.durationSec)} s</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
