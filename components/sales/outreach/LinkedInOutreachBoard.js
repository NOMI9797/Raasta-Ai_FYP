"use client";

import { useMemo } from "react";
import { ExternalLink } from "lucide-react";
import { salesKeys, useSalesData } from "@/components/sales/salesQueries";

const COLUMNS = [
  { value: "pending", label: "Not invited", accent: "bg-base-content/30", match: (l) => !l.inviteSent },
  {
    value: "sent",
    label: "Invite sent",
    accent: "bg-info",
    match: (l) => l.inviteSent && !["accepted", "failed", "rejected"].includes(l.inviteStatus),
  },
  { value: "accepted", label: "Connected", accent: "bg-success", match: (l) => l.inviteStatus === "accepted" && !l.messageSent },
  { value: "messaged", label: "Message sent", accent: "bg-primary", match: (l) => l.inviteStatus === "accepted" && l.messageSent },
  { value: "failed", label: "Failed / declined", accent: "bg-error", match: (l) => ["failed", "rejected"].includes(l.inviteStatus) },
];

/** Where each LinkedIn lead of the campaign is: invite → connected → messaged. */
export default function LinkedInOutreachBoard({ campaignId }) {
  // The campaign's leads, cached and shared with Find and Research (docs/ai-hiring/21 §11)
  const [data, , , leadsQuery] = useSalesData(salesKeys.campaignLeads(campaignId), `/api/campaigns/${campaignId}/leads`, { enabled: Boolean(campaignId) });
  const loading = leadsQuery.isLoading;
  const leads = useMemo(() => (data?.leads || []).filter((l) => (l.source || "linkedin") === "linkedin"), [data]);

  const byColumn = useMemo(() => {
    const grouped = Object.fromEntries(COLUMNS.map((c) => [c.value, []]));
    for (const lead of leads) {
      const column = COLUMNS.find((c) => c.match(lead));
      if (column) grouped[column.value].push(lead);
    }
    return grouped;
  }, [leads]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <span className="loading loading-spinner loading-md text-primary" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {COLUMNS.map((column) => (
        <div key={column.value} className="flex max-h-[60vh] flex-col rounded-2xl border border-base-300 bg-base-200/40 [[data-theme=reachly-dark]_&]:bg-base-300/20">
          <div className="flex items-center gap-2 border-b border-base-300 px-3.5 py-3">
            <span className={`h-2 w-2 shrink-0 rounded-full ${column.accent}`} aria-hidden="true" />
            <h3 className="flex-1 truncate text-sm font-bold tracking-tight">{column.label}</h3>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-base-100 px-1.5 text-xs font-semibold tabular-nums text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-200">{byColumn[column.value].length}</span>
          </div>
          <div className="p-2 space-y-2 flex-1 overflow-y-auto">
            {byColumn[column.value].length === 0 ? (
              <p className="py-4 text-center text-xs text-base-content/60">Nobody here</p>
            ) : (
              byColumn[column.value].map((lead) => (
                <a
                  key={lead.id}
                  href={lead.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-xl border border-base-300 bg-base-100 p-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors hover:border-primary/30 [[data-theme=reachly-dark]_&]:bg-base-200"
                >
                  <div className="font-medium text-sm truncate flex items-center gap-1">
                    {lead.name || "Not read yet"} <ExternalLink className="h-3 w-3 text-base-content/60" />
                  </div>
                  {lead.title && <div className="text-xs text-base-content/60 truncate">{lead.title}</div>}
                </a>
              ))
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
