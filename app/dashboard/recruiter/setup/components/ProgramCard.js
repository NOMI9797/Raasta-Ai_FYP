"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, Bot, ClipboardCopy, Cpu, Globe, Loader2, Mic, Play, RotateCw, ScrollText, Send, Sparkles, Square } from "lucide-react";
import { CONTROL, CONTROL_OFF, CONTROL_ON, IconChip } from "@/components/ui/dashboard";
import { SERVICE_ID } from "@/libs/system/features";

// Status pills in the dashboard style (tinted, with a dot)
const STATE = {
  running: { label: "Running", badge: "bg-success/10 text-success", dot: "bg-success" },
  starting: { label: "Starting", badge: "bg-info/10 text-info", dot: "bg-info" },
  stopped: { label: "Stopped", badge: "bg-base-200 text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300", dot: "bg-base-content/40" },
  crashed: { label: "Stopped unexpectedly", badge: "bg-error/10 text-error", dot: "bg-error" },
  not_responding: { label: "Not responding", badge: "bg-warning/10 text-warning", dot: "bg-warning" },
};
// An icon for each program (any other: a chip)
const ICON = { [SERVICE_ID.WEB]: Globe, [SERVICE_ID.WORKER]: Bot, [SERVICE_ID.ENGINE]: Mic, [SERVICE_ID.AI_ENGINE]: Sparkles, [SERVICE_ID.POSTER]: Send };
const LOG_BOX = "overflow-auto rounded-lg border border-base-300 bg-base-200/60 p-3 font-mono text-[11px] leading-snug whitespace-pre-wrap break-words text-base-content/80 [[data-theme=reachly-dark]_&]:bg-base-300/30";

function LogViewer({ id }) {
  const [lines, setLines] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/system/services/${id}/logs`, { cache: "no-store" });
        const data = await res.json();
        if (alive && res.ok) setLines(data.lines);
      } catch {
        /* the next poll tries again */
      }
    };
    load();
    const timer = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [id]);
  if (lines === null) return <Loader2 className="h-4 w-4 animate-spin" />;
  return (
    <pre className={`max-h-56 ${LOG_BOX}`} aria-label="Recent output">
      {lines.length ? lines.join("\n") : "Nothing written yet. Programs started from a terminal print there, not here."}
    </pre>
  );
}

// The last thing a stopped program said, as one readable line (JSON log lines give their message)
function lastWords(lines) {
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = String(lines[i] || "").trim();
    if (!line || line.startsWith("---")) continue;
    try {
      const parsed = JSON.parse(line);
      if (parsed && typeof parsed.msg === "string") return parsed.msg;
    } catch {
      /* a plain text line */
    }
    return line.replace(/^\/\S+:\s+/, ""); // drop a leading program path
  }
  return null;
}

// Status sentences that only repeat the pill (the pill and the output box already say it)
const SAID_BY_PILL = new Set(["crashed", "not_responding"]);

/**
 * One program as a row of the Programs panel: name, state, a short status and the buttons that make sense
 * right now; the last output, the manual command or the live output open underneath.
 * `onAction(id, "start" | "stop" | "restart")` does the work (and asks first when stopping hurts).
 */
export default function ProgramCard({ service, busy, controlEnabled, onAction }) {
  const [showLog, setShowLog] = useState(false);
  const meta = STATE[service.state] || STATE.stopped;
  const working = busy === service.id;
  const idle = service.state === "stopped" || service.state === "crashed" || service.state === "not_responding";
  const showManual = idle && service.id !== "web" && (!controlEnabled || !service.controllable);
  const note = SAID_BY_PILL.has(service.state) || service.detail === "Not running." ? null : service.detail;
  const lastLine = !showLog && SAID_BY_PILL.has(service.state) ? lastWords(service.logTail) : null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(service.manual);
      toast.success("Copied");
    } catch {
      toast.error("Could not copy. Select the text and copy it.");
    }
  };

  const Icon = ICON[service.id] || Cpu;
  const SMALL = `${CONTROL} h-8 px-3 text-xs disabled:opacity-50`;
  const ICON_BTN = "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50";

  return (
    <li className="px-5 py-3.5" aria-label={service.label}>
      <div className="flex flex-wrap items-center gap-3">
        <span title={service.role}><IconChip icon={Icon} size="sm" /></span>
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <h3 className="shrink-0 text-sm font-semibold" title={service.role}>{service.label}</h3>
          <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}>
            {service.state === "starting" ? <Loader2 className="h-3 w-3 animate-spin" /> : <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />}
            {meta.label}
          </span>
          {note && <span className="hidden min-w-0 truncate text-xs text-base-content/55 md:inline" title={note}>{note}</span>}
          {lastLine && (
            <span className="hidden min-w-0 truncate text-xs text-base-content/55 md:inline" title={service.logTail.join("\n")}>
              {lastLine}
            </span>
          )}
        </div>

        {service.controllable && controlEnabled && (
          <div className="flex shrink-0 items-center gap-1.5">
            {service.canStart && (
              <button type="button" className={`${SMALL} ${CONTROL_ON}`} disabled={Boolean(busy)} onClick={() => onAction(service.id, "start")}>
                {working ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} Start
              </button>
            )}
            {service.canStop && (
              <>
                <button type="button" className={`${ICON_BTN} ${CONTROL_OFF}`} disabled={Boolean(busy)} onClick={() => onAction(service.id, "restart")} aria-label={`Restart the ${service.label}`} title="Restart">
                  {working ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCw className="h-3.5 w-3.5" />}
                </button>
                <button type="button" className={`${ICON_BTN} border-base-300 bg-base-100 text-base-content/70 hover:border-error/40 hover:text-error [[data-theme=reachly-dark]_&]:bg-base-200`} disabled={Boolean(busy)} onClick={() => onAction(service.id, "stop")} aria-label={`Stop the ${service.label}`} title="Stop">
                  <Square className="h-3.5 w-3.5" />
                </button>
              </>
            )}
            <button type="button" className={`${ICON_BTN} ${showLog ? CONTROL_ON : CONTROL_OFF}`} onClick={() => setShowLog((v) => !v)} aria-expanded={showLog} aria-label={showLog ? "Hide output" : "Show output"} title={showLog ? "Hide output" : "Output"}>
              <ScrollText className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {(service.blockedBy.length > 0 || showManual || showLog) && (
        <div className="mt-3 space-y-2.5 pl-10">
          {service.blockedBy.length > 0 && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-warning"><AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Needs {service.blockedBy.join(" and ")} first.</p>
          )}
          {showManual && (
            <div className="flex items-center gap-2 rounded-lg border border-base-300 bg-base-200/50 px-3 py-2 text-xs [[data-theme=reachly-dark]_&]:bg-base-300/20" title={service.controllable ? "Starting from the app is off here" : "Not on this machine: start it where it runs"}>
              <code className="flex-1 break-all font-mono text-base-content/85">{service.manual}</code>
              <button type="button" className="flex h-7 w-7 items-center justify-center rounded-md text-base-content/60 hover:bg-base-300/60 hover:text-primary" onClick={copy} aria-label="Copy the command"><ClipboardCopy className="h-3.5 w-3.5" /></button>
            </div>
          )}
          {showLog && <LogViewer id={service.id} />}
        </div>
      )}
    </li>
  );
}
