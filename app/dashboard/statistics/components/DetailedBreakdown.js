/**
 * Detailed Breakdown Component
 * 
 * Expandable table showing per-campaign and per-lead statistics
 */

"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight, ExternalLink, Table2 } from "lucide-react";
import { TABLE_HEAD_ROW, TABLE_ROW } from "@/components/ui/dashboard";
import { Panel } from "@/app/dashboard/analytics/components/parts";

// Invite status pills in the dashboard style (tinted, with a dot)
const STATUS_PILL = {
  accepted: ["bg-success/10 text-success", "bg-success"],
  sent: ["bg-warning/10 text-warning", "bg-warning"],
  pending: ["bg-base-200 text-base-content/70", "bg-base-content/40"],
  rejected: ["bg-error/10 text-error", "bg-error"],
  failed: ["bg-error/10 text-error", "bg-error"],
};
const rateTone = (rate) => (rate >= 30 ? "bg-success/10 text-success" : rate >= 15 ? "bg-warning/10 text-warning" : "bg-base-200 text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300");

export default function DetailedBreakdown({ byCampaign, loading }) {
  const [expandedCampaigns, setExpandedCampaigns] = useState(new Set());
  const [campaignLeads, setCampaignLeads] = useState({});
  const [loadingLeads, setLoadingLeads] = useState({});
  
  const toggleCampaign = async (campaignId) => {
    const newExpanded = new Set(expandedCampaigns);
    
    if (newExpanded.has(campaignId)) {
      newExpanded.delete(campaignId);
    } else {
      newExpanded.add(campaignId);
      
      // Fetch leads for this campaign if not already loaded
      if (!campaignLeads[campaignId]) {
        setLoadingLeads(prev => ({ ...prev, [campaignId]: true }));
        
        try {
          const response = await fetch(`/api/campaigns/${campaignId}/leads`);
          const data = await response.json();
          
          setCampaignLeads(prev => ({
            ...prev,
            [campaignId]: data.leads || []
          }));
        } catch (error) {
          console.error('Failed to fetch leads:', error);
        } finally {
          setLoadingLeads(prev => ({ ...prev, [campaignId]: false }));
        }
      }
    }
    
    setExpandedCampaigns(newExpanded);
  };
  
  const formatDate = (dateString) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };
  
  /**
   * Extract a readable name from LinkedIn URL or use fallback
   */
  const getDisplayName = (lead) => {
    // If name exists and is not "Unknown", use it
    if (lead.name && lead.name.trim() !== '' && lead.name.toLowerCase() !== 'unknown') {
      return lead.name;
    }
    
    // Try to extract name from URL (LinkedIn username)
    if (lead.url) {
      try {
        const match = lead.url.match(/linkedin\.com\/in\/([^/?]+)/i);
        if (match && match[1]) {
          // Format username: "john-doe-123" -> "John Doe"
          const username = match[1];
          const formatted = username
            .split('-')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
          return formatted;
        }
      } catch (error) {
        // Fall through to default
      }
    }
    
    // Use title if available
    if (lead.title && lead.title.trim() !== '' && lead.title.toLowerCase() !== 'unknown') {
      return lead.title;
    }
    
    // Use company if available
    if (lead.company && lead.company.trim() !== '' && lead.company.toLowerCase() !== 'unknown') {
      return lead.company;
    }
    
    // Final fallback
    return 'Unknown';
  };
  
  if (loading) {
    return <div className="skeleton h-64 rounded-2xl" />;
  }

  if (byCampaign.length === 0) {
    return (
      <Panel title="Campaign breakdown" icon={Table2}>
        <p className="py-10 text-center text-sm text-base-content/50">No campaign data available</p>
      </Panel>
    );
  }

  return (
    <Panel title="Campaign breakdown" icon={Table2} bodyClassName="">
      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            <tr className={TABLE_HEAD_ROW}>
              <th className="w-10 pl-5"><span className="sr-only">Expand</span></th>
              <th>Campaign</th>
              <th className="text-right">Total</th>
              <th className="text-right">Pending</th>
              <th className="text-right">Sent</th>
              <th className="text-right">Accepted</th>
              <th className="text-right">Rejected</th>
              <th className="text-right">Failed</th>
              <th className="pr-5 text-right">Acceptance rate</th>
            </tr>
          </thead>
          <tbody className="text-sm tabular-nums">
            {byCampaign.map((campaign) => {
              const isExpanded = expandedCampaigns.has(campaign.campaignId);
              const leads = campaignLeads[campaign.campaignId] || [];
              const isLoadingLeads = loadingLeads[campaign.campaignId];

              return (
                <React.Fragment key={campaign.campaignId}>
                  <tr
                    className={`${TABLE_ROW} cursor-pointer ${isExpanded ? "bg-base-200/40 [[data-theme=reachly-dark]_&]:bg-base-300/20" : ""}`}
                    onClick={() => toggleCampaign(campaign.campaignId)}
                    aria-expanded={isExpanded}
                  >
                    <td className="pl-5 text-base-content/50">
                      {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </td>
                    <td className="font-semibold text-base-content">{campaign.campaignName}</td>
                    <td className="text-right">{campaign.stats.total}</td>
                    <td className="text-right">{campaign.stats.pending}</td>
                    <td className="text-right">{campaign.stats.sent}</td>
                    <td className="text-right font-semibold text-success">{campaign.stats.accepted}</td>
                    <td className="text-right text-error">{campaign.stats.rejected}</td>
                    <td className="text-right text-base-content/60">{campaign.stats.failed}</td>
                    <td className="pr-5 text-right">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${rateTone(campaign.stats.acceptanceRate)}`}>
                        {campaign.stats.acceptanceRate}%
                      </span>
                    </td>
                  </tr>

                  {isExpanded && (
                    <tr className="border-base-300">
                      <td colSpan="9" className="p-0">
                        <div className="bg-base-200/40 px-5 py-4 [[data-theme=reachly-dark]_&]:bg-base-300/20">
                          {isLoadingLeads ? (
                            <div className="flex items-center justify-center py-8">
                              <span className="loading loading-spinner loading-md text-primary"></span>
                            </div>
                          ) : leads.length === 0 ? (
                            <div className="py-4 text-center text-sm text-base-content/60">No leads found</div>
                          ) : (
                            <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-100 [[data-theme=reachly-dark]_&]:bg-base-200">
                              <table className="table table-sm w-full">
                                <thead>
                                  <tr className="border-base-300 text-xs font-semibold text-base-content/60">
                                    <th className="w-1/3 pl-4">Lead</th>
                                    <th className="w-1/4">Profile</th>
                                    <th className="w-1/4 text-center">Invite status</th>
                                    <th className="w-1/4 pr-4 text-right">Date sent</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {leads
                                    .filter((lead) => lead.inviteSent || lead.inviteStatus)
                                    .map((lead) => {
                                      const [pill, dot] = STATUS_PILL[lead.inviteStatus] || STATUS_PILL.pending;
                                      return (
                                        <tr key={lead.id} className={TABLE_ROW}>
                                          <td className="pl-4 align-middle text-sm font-medium">{getDisplayName(lead)}</td>
                                          <td className="align-middle">
                                            <a
                                              href={lead.url}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="flex w-fit items-center gap-1 text-xs font-medium text-primary hover:underline"
                                              onClick={(e) => e.stopPropagation()}
                                            >
                                              View profile
                                              <ExternalLink className="h-3 w-3 flex-shrink-0" />
                                            </a>
                                          </td>
                                          <td className="text-center align-middle">
                                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${pill}`}>
                                              <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" />
                                              {lead.inviteStatus || "pending"}
                                            </span>
                                          </td>
                                          <td className="whitespace-nowrap pr-4 text-right align-middle text-xs text-base-content/60">{formatDate(lead.inviteSentAt)}</td>
                                        </tr>
                                      );
                                    })}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
