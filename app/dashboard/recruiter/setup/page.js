"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { CheckCircle2, Cpu, Database, Info, ListChecks, Loader2, Play, RefreshCw, Server, Settings2, ShieldAlert, XCircle } from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import { CONTROL, CONTROL_OFF, CONTROL_ON, MetricTile } from "@/components/ui/dashboard";
import { Panel } from "@/app/dashboard/analytics/components/parts";
import SetupSwitch from "@/components/system/SetupSwitch";
import { useDialog } from "@/components/ui/DialogProvider";
import { START_ORDER, sentenceName } from "@/libs/system/features";
import { controlService, refreshSystem, useSystemStatus } from "@/components/system/useSystem";
import { useServiceGuard } from "@/components/system/useServiceGuard";
import ProgramCard from "./components/ProgramCard";
import Checklist from "./components/Checklist";

// The overall state as a tinted banner (success, warning, error), in the dashboard style
const OVERALL = {
  ready: { box: "border-success/30 bg-success/[0.06]", chip: "bg-success/10 text-success", icon: CheckCircle2 },
  degraded: { box: "border-warning/30 bg-warning/[0.06]", chip: "bg-warning/10 text-warning", icon: Info },
  blocked: { box: "border-error/30 bg-error/[0.06]", chip: "bg-error/10 text-error", icon: ShieldAlert },
};

// One service or setting: the name and its state on one line; what to do only when it is not ok
function StatusRow({ ok, optional = false, label, okText, badText, hint, why }) {
  const tone = ok ? "bg-success/10 text-success" : optional ? "bg-warning/10 text-warning" : "bg-error/10 text-error";
  return (
    <li className="px-5 py-3" title={ok ? undefined : why}>
      <div className="flex items-center gap-3">
        {ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" /> : <XCircle className={`h-4 w-4 shrink-0 ${optional ? "text-warning" : "text-error"}`} aria-hidden="true" />}
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{label}</span>
        {optional && !ok && <span className="rounded-full bg-base-200 px-2 py-0.5 text-[11px] font-semibold text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-300">optional</span>}
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{ok ? okText : badText}</span>
      </div>
      {!ok && hint && <p className="mt-1 pl-7 text-xs leading-relaxed text-base-content/60">{hint}</p>}
    </li>
  );
}

// What stopping one of them costs, in words (shown before it is stopped)
function stopWarning(service) {
  if (service.id === "engine" && service.activeSessions > 0) {
    const n = service.activeSessions;
    return { tone: "danger", message: `${n} interview${n === 1 ? " is" : "s are"} in progress. Stopping ends ${n === 1 ? "it" : "them"} for the candidate.` };
  }
  if (service.id === "engine") return { tone: "warning", message: "Candidates cannot start an interview until it is running again." };
  if (service.id === "worker") return { tone: "warning", message: "Screening, invites and the Hiring agent pause until you start it again (the web server will not restart it by itself). Jobs it was in the middle of are picked up again after a few minutes." };
  return { tone: "warning", message: "Questions are not spoken and recordings cannot be analysed until it runs again." };
}

export default function SetupPage() {
  const { data: session, status: authStatus } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { confirm } = useDialog();
  const { startPrograms } = useServiceGuard();
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    if (authStatus === "unauthenticated") router.push("/signin");
    if (authStatus !== "authenticated") return;
    const modes = Array.isArray(session.user?.modes) ? session.user.modes : [];
    if (session.user?.role !== "admin" && !modes.includes("recruiter")) router.replace("/dashboard/home");
  }, [session, authStatus, router]);

  // Poll quickly while something is starting, slowly otherwise
  const { data, isLoading, isFetching, refetch } = useSystemStatus({
    guidance: true,
    interval: (query) => (query.state.data?.status?.services?.some((s) => s.state === "starting") ? 2000 : 8000),
    enabled: authStatus === "authenticated",
  });
  const status = data?.status;
  const guidance = data?.guidance;
  const refresh = () => refreshSystem(queryClient).catch(() => {});

  const act = async (id, action) => {
    const service = status.services.find((s) => s.id === id);
    if (action === "stop" || action === "restart") {
      const warning = stopWarning(service);
      const ok = await confirm({
        title: `${action === "stop" ? "Stop" : "Restart"} the ${sentenceName(service.label)}?`,
        message: warning.message,
        confirmText: action === "stop" ? "Stop it" : "Restart",
        tone: warning.tone,
      });
      if (!ok) return;
    }
    setBusy(id);
    try {
      await controlService(id, action);
      toast.success(action === "stop" ? `${service.label} stopped` : `${service.label} is starting`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(null);
      refresh();
    }
  };

  const startAll = async () => {
    const ids = START_ORDER.filter((id) => status.services.find((s) => s.id === id)?.canStart);
    setBusy("all");
    try {
      await startPrograms(ids);
    } finally {
      setBusy(null);
      refresh();
    }
  };

  if (authStatus === "loading" || isLoading || !status) {
    return (
      <DashboardShell title="Setup guide" activeSection="recruiter-setup">
        <div className="flex justify-center py-20"><Loader2 className="animate-spin text-primary" size={28} /></div>
      </DashboardShell>
    );
  }

  const overall = OVERALL[status.overall] || OVERALL.degraded;
  const OverallIcon = overall.icon;
  const startable = status.services.filter((s) => s.canStart && !s.optional); // "start everything" leaves out the optional posting engine
  const running = status.services.filter((s) => s.state === "running").length;
  const reachable = status.infra.filter((i) => i.up).length;
  const settingsSet = status.config.filter((c) => c.ok).length;
  const requiredMissing = status.config.filter((c) => !c.ok && !c.optional).length;
  const stepsDone = (guidance?.steps || []).filter((st) => st.done).length;
  const requiredLeft = (guidance?.steps || []).filter((st) => !st.done && !st.optional).length;

  return (
    <DashboardShell title="Setup guide" activeSection="recruiter-setup">
      <div className="w-full space-y-5 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <SetupSwitch current="hiring" />
          <button type="button" className={`${CONTROL} ${CONTROL_OFF} ml-auto disabled:opacity-60`} onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} aria-hidden="true" /> Check again
          </button>
        </div>

        <div role="status" className={`flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 ${overall.box}`}>
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${overall.chip}`}>
            <OverallIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{status.overall === "ready" ? "Everything is running" : status.summary}</p>
          </div>
          {status.controlEnabled && startable.length > 0 && (
            <button type="button" className={`${CONTROL} ${CONTROL_ON} disabled:opacity-60`} onClick={startAll} disabled={Boolean(busy)}>
              {busy === "all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Start what is stopped ({startable.length})
            </button>
          )}
        </div>
        {!status.controlEnabled && (
          <p className="flex gap-2 text-sm text-base-content/70"><Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> Starting from the app is turned off on this server. Start each program from a terminal with the command shown in its row.</p>
        )}

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <MetricTile icon={Cpu} label="Programs running" value={`${running} / ${status.services.length}`} sub={startable.length ? `${startable.length} to start` : "nothing to start"} />
          <MetricTile icon={Database} label="Services reachable" value={`${reachable} / ${status.infra.length}`} sub={reachable === status.infra.length ? "all reachable" : `${status.infra.length - reachable} not reachable`} />
          <MetricTile icon={Settings2} label="Settings" value={`${settingsSet} / ${status.config.length}`} sub={requiredMissing ? `${requiredMissing} required missing` : "required ones set"} />
          <MetricTile icon={ListChecks} label="Steps done" value={guidance?.steps ? `${stepsDone} / ${guidance.steps.length}` : "—"} sub={guidance?.next ? `Next: ${guidance.next.title}` : requiredLeft === 0 && stepsDone < (guidance?.steps?.length || 0) ? "only optional steps left" : "all done"} />
        </div>

        {/* Two columns that stack on their own, so neither leaves a gap: what to run and set on the left, where you are on the right */}
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-3">
          <div className="space-y-5 xl:col-span-2">
            <Panel id="programs" title="Programs" icon={Cpu} bodyClassName="">
              <ul className="divide-y divide-base-300">
                {status.services.map((service) => (
                  <ProgramCard key={service.id} service={service} busy={busy} controlEnabled={status.controlEnabled} onAction={act} />
                ))}
              </ul>
            </Panel>
            <Panel title="Settings" icon={Settings2} bodyClassName="">
              <ul className="divide-y divide-base-300">
                {status.config.map((item) => (
                  <StatusRow key={item.id} ok={item.ok} optional={item.optional} label={item.label} okText="Set" badText={item.optional ? "Not set" : "Missing"} hint={item.hint} why={item.impact} />
                ))}
              </ul>
            </Panel>
          </div>
          <div className="space-y-5">
            <Panel title="What to do next" icon={ListChecks} bodyClassName="">
              <Checklist guidance={guidance} onSetupPage />
            </Panel>
            <Panel title="Services" icon={Server} bodyClassName="">
              <ul className="divide-y divide-base-300">
                {status.infra.map((item) => (
                  <StatusRow key={item.id} ok={item.up} label={item.label} okText="Reachable" badText="Not reachable" hint={item.hint} />
                ))}
              </ul>
            </Panel>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
