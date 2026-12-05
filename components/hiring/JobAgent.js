"use client";

import toast from "react-hot-toast";
import { useServiceGuard } from "@/components/system/useServiceGuard";
import HiringAgentForm from "./HiringAgentForm";

// How stopping the hiring agent is worded (the switch and banner are shared with the sales campaign workspace)
export const HIRING_STOP = {
  title: "Stop the hiring agent?",
  message: "It stops for good and withdraws its requests from Decisions. Invites already sent and decisions already made stay. You can start it again later.",
};
export const HIRING_PAUSED_NOTE = "Nothing is screened, sent or decided until you resume it";

/**
 * Start the hiring agent on this job: its settings (saved for the job, reused next time), then the run.
 * The agent runs in the hiring worker, so the worker is offered to be started first when it's off.
 */
export function JobAgentLaunch({ jobId, config, open, onClose, onStarted }) {
  const { ensure } = useServiceGuard();
  if (!open) return null;

  const start = async (saved) => {
    if (!(await ensure("agent"))) return;
    try {
      const res = await fetch("/api/agents/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentConfigId: saved.id }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Could not start the agent");
      toast.success("Agent started. Its work shows up on this job as it happens.");
      onStarted?.();
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <HiringAgentForm
      fixedJobId={jobId}
      editConfig={config || null}
      submitLabel="Save and start the agent"
      onClose={onClose}
      onSaved={(saved) => start(saved)}
    />
  );
}
