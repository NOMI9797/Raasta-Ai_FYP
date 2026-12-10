"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, CheckCircle2, Inbox, Loader2, RefreshCw, RotateCcw } from "lucide-react";
import { CONTROL, CONTROL_OFF, TABLE_HEAD_ROW, TABLE_ROW } from "@/components/ui/dashboard";
import { Panel } from "@/app/dashboard/analytics/components/parts";

const PILL = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold";

const POLL_MS = 10000;

function ago(ms) {
  if (ms == null) return "never";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m}m ago` : `${Math.round(m / 60)}h ago`;
}

// One figure of the queue, as a cell of the stat strip
function Stat({ label, value, tone = "" }) {
  return (
    <div className="px-5 py-4">
      <p className="text-xs font-semibold text-base-content/60">{label}</p>
      <p className={`mt-1.5 text-2xl font-semibold leading-none tabular-nums text-base-content/80 ${tone}`}>{value ?? "–"}</p>
    </div>
  );
}

/**
 * Health of the hiring job queue (admin only): what is waiting, whether the worker is alive,
 * and failed jobs that can be retried.
 */
export default function HiringQueueCard() {
  const [queue, setQueue] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/hiring-queue");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load the queue");
      setQueue(data.queue);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  const retry = async (id) => {
    setRetrying(id);
    try {
      const res = await fetch("/api/admin/hiring-queue/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Retry failed");
      toast.success("Queued again");
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRetrying(null);
    }
  };

  const worker = queue?.worker;
  const waiting = queue?.waiting;
  const stuck = queue && !worker.active && ((waiting ?? 0) > 0 || queue.delayed > 0);

  return (
    <Panel
      title="Hiring queue"
      icon={Inbox}
      bodyClassName=""
      action={
        <div className="flex items-center gap-2">
          {worker && (
            worker.active ? (
              <span className={`${PILL} bg-success/10 text-success`}><CheckCircle2 size={12} /> Worker running</span>
            ) : worker.seen ? (
              <span className={`${PILL} bg-warning/10 text-warning`}><AlertTriangle size={12} /> Worker stopped · last seen {ago(worker.lastSeenMs)}</span>
            ) : (
              <span className={`${PILL} bg-error/10 text-error`}><AlertTriangle size={12} /> No worker has connected</span>
            )
          )}
          <button className={`${CONTROL} ${CONTROL_OFF} h-8 w-8 justify-center px-0`} onClick={load} aria-label="Refresh the queue" title="Refresh (it also refreshes every 10 seconds)">
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      }
    >
      {loading ? (
        <div className="flex justify-center p-8"><Loader2 className="animate-spin text-primary" size={20} /></div>
      ) : error ? (
        <div role="alert" className="m-5 rounded-xl border border-error/30 bg-error/[0.06] px-4 py-2.5 text-sm text-error">{error}</div>
      ) : (
        <>
          {stuck && (
            <p role="status" className="flex items-center gap-2 border-b border-warning/20 bg-warning/[0.07] px-5 py-2.5 text-sm">
              <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
              <span>
                Jobs are waiting but no worker is running, so screening, invites and the agent are paused.
                Start it with <code className="rounded bg-base-200 px-1 font-mono text-xs [[data-theme=reachly-dark]_&]:bg-base-300">npm run worker:hiring</code>.
              </span>
            </p>
          )}

          <div className="grid grid-cols-2 divide-base-300 border-b border-base-300 sm:grid-cols-4 sm:divide-x">
            <Stat label="Waiting" value={waiting} tone={stuck && waiting ? "!text-warning" : ""} />
            <Stat label="Running now" value={queue.inFlight} />
            <Stat label="Scheduled for later" value={queue.delayed} />
            <Stat label="Failed" value={queue.deadTotal} tone={queue.deadTotal ? "!text-error" : ""} />
          </div>

          <div className="flex items-center gap-2 px-5 pb-2 pt-4">
            <h3 className="text-sm font-bold tracking-tight">Failed jobs</h3>
            {queue.deadTotal > queue.dead.length && <span className="text-xs text-base-content/55">newest {queue.dead.length} of {queue.deadTotal}</span>}
          </div>
          {queue.dead.length === 0 ? (
            <p className="flex items-center gap-2 px-5 pb-5 text-sm text-base-content/60">
              <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" /> No failed jobs.
            </p>
          ) : (
            <div className="overflow-x-auto border-t border-base-300">
              <table className="table table-sm [&_td:first-child]:pl-5 [&_td:last-child]:pr-5 [&_th:first-child]:pl-5 [&_th:last-child]:pr-5">
                <thead>
                  <tr className={TABLE_HEAD_ROW}><th>When</th><th>Job</th><th>Error</th><th className="text-right">Tries</th><th><span className="sr-only">Retry</span></th></tr>
                </thead>
                <tbody>
                  {queue.dead.map((job) => (
                    <tr key={job.id} className={TABLE_ROW}>
                      <td className="whitespace-nowrap text-xs tabular-nums text-base-content/70">{job.failedAt ? new Date(job.failedAt).toLocaleString() : "–"}</td>
                      <td className="whitespace-nowrap"><span className="rounded-md bg-base-200 px-1.5 py-0.5 font-mono text-[11px] [[data-theme=reachly-dark]_&]:bg-base-300">{job.type}</span></td>
                      <td className="max-w-md break-words text-xs text-error/90">{job.error}</td>
                      <td className="text-right tabular-nums">{job.attempt + 1}</td>
                      <td className="text-right">
                        <button className={`${CONTROL} ${CONTROL_OFF} h-8 px-3 text-xs disabled:opacity-50`} disabled={retrying === job.id} onClick={() => retry(job.id)}>
                          {retrying === job.id ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />} Retry
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
