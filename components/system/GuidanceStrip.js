"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Compass, Loader2, Play, ShieldAlert } from "lucide-react";
import { FEATURE_NEEDS, FEATURE_WHY, sentenceName } from "@/libs/system/features";
import { SETUP_PATH } from "@/libs/system/paths";
import { useSystemStatus } from "./useSystem";
import { useServiceGuard } from "./useServiceGuard";

const names = (list) => list.map((s) => sentenceName(s.label)).join(", ").replace(/, ([^,]*)$/, " and $1");

/**
 * The little guide at the top of a screen. It says, only when it matters:
 *   - Postgres or Redis is down (nothing can work),
 *   - a program this screen depends on is off (with a Start button),
 *   - something is waiting for the person (agent approvals),
 *   - and, with `showNext`, the next step of the hiring flow.
 * `feature` is one of agent | screening | invites | interviews (libs/system/features.js).
 */
export default function GuidanceStrip({ feature, showNext = false }) {
  const { data } = useSystemStatus({ guidance: true });
  const { startPrograms } = useServiceGuard();
  const [starting, setStarting] = useState(false);

  if (!data || data.forbidden || !data.status) return null;
  const { status, guidance } = data;
  const missing = (FEATURE_NEEDS[feature] || []).map((id) => status.services.find((s) => s.id === id)).filter((s) => s && s.state !== "running");
  const booting = missing.some((s) => s.state === "starting");
  const startable = status.controlEnabled && missing.length > 0 && missing.every((s) => s.canStart);
  const infraDown = status.infra.filter((i) => !i.up);

  const start = async () => {
    setStarting(true);
    try {
      await startPrograms(missing.map((s) => s.id));
    } finally {
      setStarting(false);
    }
  };

  // Slim one-line notices: tinted, not shouting. Same actions as before (Start now, Open setup, the next step).
  const notice = (tone) =>
    `flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3 py-2 text-sm ${
      {
        error: "border-error/30 bg-error/5",
        warning: "border-warning/30 bg-warning/5",
        info: "border-base-300 bg-base-200/60",
        primary: "border-primary/20 bg-primary/5",
      }[tone]
    }`;
  const smallBtn = "btn btn-xs h-7 min-h-0 px-3 !normal-case gap-1";

  const alerts = [];
  if (infraDown.length) {
    alerts.push(
      <div key="infra" role="alert" className={notice("error")}>
        <ShieldAlert className="h-4 w-4 text-error shrink-0" aria-hidden="true" />
        <p className="flex-1 min-w-[12rem]">
          <span className="font-medium">{status.summary}</span>{" "}
          <span className="text-base-content/65">{infraDown[0].hint}</span>
        </p>
        <Link href={SETUP_PATH} className={`${smallBtn} btn-outline`}>Open setup</Link>
      </div>
    );
  } else if (missing.length) {
    alerts.push(
      <div key="missing" role="alert" className={notice("warning")}>
        <AlertTriangle className="h-4 w-4 text-warning shrink-0" aria-hidden="true" />
        <p className="flex-1 min-w-[12rem]">
          <span className="font-medium">{`The ${names(missing)} ${missing.length === 1 ? "is" : "are"} not running.`}</span>{" "}
          <span className="text-base-content/65">{FEATURE_WHY[feature]}</span>
        </p>
        {booting || starting ? (
          <span className="flex items-center gap-1 text-xs text-base-content/70"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Starting</span>
        ) : startable ? (
          <button type="button" className={`${smallBtn} btn-warning`} onClick={start}><Play className="h-3 w-3" /> Start now</button>
        ) : (
          <Link href={SETUP_PATH} className={`${smallBtn} btn-outline`}>Setup guide</Link>
        )}
      </div>
    );
  }

  for (const item of guidance?.attention || []) {
    if (item.id === "worker-waiting" && missing.length) continue; // the warning above already says it
    alerts.push(
      <div key={item.id} role="status" className={notice("info")}>
        <Compass className="h-4 w-4 text-info shrink-0" aria-hidden="true" />
        <p className="flex-1 min-w-[12rem]">
          <span className="font-medium">{item.title}</span>{" "}
          <span className="text-base-content/65">{item.detail}</span>
        </p>
        <Link href={item.href} className={`${smallBtn} btn-outline`}>{item.cta}</Link>
      </div>
    );
  }

  const next = guidance?.next;
  if (showNext && next && alerts.length === 0) {
    alerts.push(
      <div key="next" className={notice("primary")}>
        <Compass className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
        <p className="flex-1 min-w-[12rem]">
          <span className="font-medium">Next: {next.title}</span>{" "}
          <span className="text-base-content/65">{next.detail}</span>
        </p>
        <Link href={next.href} className={`${smallBtn} btn-primary`}>{next.cta} <ArrowRight className="h-3 w-3" /></Link>
      </div>
    );
  }

  return alerts.length ? <div className="space-y-2">{alerts}</div> : null;
}
