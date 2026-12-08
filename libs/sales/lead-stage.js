// Where a lead is in the pipeline, as one short label with its colour (Find leads table).
// Pure and browser-safe; unit-tested.

export function leadStage(lead, isCompany) {
  if (isCompany && !(lead.company || lead.sourceData?.company?.name)) return { label: "No company", tone: "bg-base-200 text-base-content/70" };
  const s = lead.conversationStatus;
  if (s === "meeting_booked") return { label: "Meeting booked", tone: "bg-success/10 text-success" };
  if (["replied", "in_conversation", "meeting_proposed"].includes(s)) return { label: "Replied", tone: "bg-info/10 text-info" };
  if (["not_interested", "unsubscribed", "no_response"].includes(s)) return { label: "Closed", tone: "bg-base-200 text-base-content/70" };
  if (lead.messageSent) return { label: "Contacted", tone: "bg-primary/10 text-primary" };
  const fit = lead.sourceData?.fit?.score;
  if (Number.isFinite(fit)) return { label: `Fit ${fit}`, tone: fit >= 70 ? "bg-success/10 text-success" : fit >= 50 ? "bg-warning/10 text-warning" : "bg-error/10 text-error" };
  if (isCompany ? lead.sourceData?.research : lead.status === "completed") return { label: isCompany ? "Researched" : "Profile read", tone: "bg-secondary/10 text-secondary" };
  if (!isCompany && lead.status === "error") return { label: "Read failed", tone: "bg-error/10 text-error" };
  return { label: "New", tone: "bg-base-200 text-base-content/70" };
}
