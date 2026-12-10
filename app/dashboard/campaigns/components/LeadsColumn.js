"use client";

import { useState, memo } from "react";
import { toast } from "react-hot-toast";
import {
  Plus,
  Upload,
  Search,
  Play,
  ChevronLeft,
  ChevronRight,
  Loader2,
  CheckCircle,
  XCircle,
  Clock,
  Settings,
  Link,
  User,
  MapPin,
  Trash2,
  MessageSquare,
  UserCheck,
} from "lucide-react";
import { getPlatformMeta, AVAILABLE_PLATFORMS } from "@/libs/platforms/meta";
import { detectPlatformFromUrl, isSupportedLeadUrl, isRozeeJobPostingUrl } from "@/libs/platform-urls";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useLeads } from "../hooks/useLeads";
import { useScraping } from "../hooks/useScraping";

// Sortable Lead Item Component
function SortableLeadItem({ lead, isSelected, onSelect, getDisplayName, getStatusIcon, getStatusColor, scrapingProgress }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: lead._id || lead.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`card rounded-2xl border border-base-300 bg-base-100 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200 cursor-grab active:cursor-grabbing transition-all hover:shadow-sm ${
        isSelected
          ? "ring-2 ring-primary bg-primary/5"
          : "hover:bg-base-200"
      } ${isDragging ? "z-50" : ""}`}
      onClick={(e) => {
        // Only select if not dragging
        if (!isDragging) {
          onSelect(lead);
        }
      }}
      title="Drag to reorder or click to select"
    >
      <div className="card-body p-3">
        <div className="flex items-start gap-3">
          {/* Profile Picture or Status Icon */}
          {lead.profilePicture ? (
            <div className="avatar">
              <div className="w-8 h-8 rounded-full">
                <img 
                  src={lead.profilePicture} 
                  alt={getDisplayName(lead)}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    // Fallback to initials if image fails to load
                    e.target.style.display = 'none';
                    e.target.nextSibling.style.display = 'flex';
                  }}
                />
                <div 
                  className="w-full h-full bg-primary text-primary-content rounded-full flex items-center justify-center text-xs font-medium"
                  style={{ display: 'none' }}
                >
                  {getDisplayName(lead).split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                </div>
              </div>
            </div>
          ) : (
            <div className="w-8 h-8 rounded-full bg-primary text-primary-content flex items-center justify-center text-xs font-medium">
              {lead.status === 'processing' ? (
                <div className="loading loading-spinner loading-xs"></div>
              ) : (
                getDisplayName(lead).split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
              )}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <h4 className="font-semibold text-sm text-base-content truncate">
                {getDisplayName(lead)}
              </h4>
              
              {/* Connection Status Indicator */}
              {lead.inviteSent && (
                <div 
                  className={`w-2 h-2 rounded-full ${
                    lead.inviteStatus === 'accepted' 
                      ? 'bg-green-500' 
                      : lead.inviteStatus === 'sent' 
                      ? 'bg-yellow-500' 
                      : 'bg-red-500'
                  }`}
                  title={
                    lead.inviteStatus === 'accepted' 
                      ? 'Connection accepted' 
                      : lead.inviteStatus === 'sent' 
                      ? 'Invite Pending...' 
                      : 'Invite Failed'
                  }
                />
              )}
              
              {/* Message Sent Indicator */}
              {lead.messageSent && (
                <div 
                  className="w-2 h-2 rounded-full bg-blue-500"
                  title={`Message Sent ${lead.messageSentAt ? new Date(lead.messageSentAt).toLocaleDateString() : ''}`}
                />
              )}
              
              <div className={`badge badge-sm ${getStatusColor(lead.status)}`}>
                {lead.status}
              </div>

              {lead.source && lead.source !== 'linkedin' && (
                <div className="inline-flex items-center rounded-full border border-base-300 px-2 py-px text-[11px] font-medium text-base-content/80">
                  {getPlatformMeta(lead.source)?.shortLabel || lead.source}
                </div>
              )}
            </div>

            {lead.title && (
              <div className="flex items-center gap-1 text-xs text-base-content/60 mb-1">
                <User className="h-3 w-3" />
                <span className="truncate">{lead.title}</span>
              </div>
            )}

            {lead.location && (
              <div className="flex items-center gap-1 text-xs text-base-content/60 mb-1">
                <MapPin className="h-3 w-3" />
                <span className="truncate">{lead.location}</span>
              </div>
            )}

            <p className="text-xs text-base-content/60 truncate mt-1">
              {lead.url}
            </p>

            {/* Progress Bar for Processing Leads */}
            {lead.status === "processing" && scrapingProgress[lead._id || lead.id] && (
              <div className="mt-2 space-y-1">
                <div className="flex justify-between text-xs text-base-content/60">
                  <span>{scrapingProgress[lead._id || lead.id].message}</span>
                  <span>{scrapingProgress[lead._id || lead.id].progress}%</span>
                </div>
                <progress
                  className="progress progress-primary w-full h-1"
                  value={scrapingProgress[lead._id || lead.id].progress}
                  max="100"
                ></progress>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const LeadsColumn = memo(function LeadsColumn({
  leads,
  setLeads,
  selectedLead,
  onSelectLead,
  collapsed,
  onToggleCollapse,
  campaignId,
  onRefreshLeads,
  loading,
  error,
  onOpenSettings,
  scrapingSettings,
  setScrapingSettings,
  singleSource = false, // the page already shows one platform: no source filter
}) {
  const { addLeads } = useLeads();
  const { checkConnections, isChecking } = require("../hooks/useConnectionCheck").useConnectionCheck();
  const {
    isProcessing,
    scrapingProgress,
    scrapeLead,
    scrapeMultipleLeads,
  } = useScraping();
  
  const [showAddForm, setShowAddForm] = useState(false);
  const [newUrls, setNewUrls] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [showClearErrorDialog, setShowClearErrorDialog] = useState(false);
  const [isClearingErrors, setIsClearingErrors] = useState(false);

  // Drag and drop sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8, // Require 8px of movement before drag starts
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Handle drag end
  const handleDragEnd = (event) => {
    const { active, over } = event;

    if (active.id !== over?.id) {
      const oldIndex = leads.findIndex(lead => (lead._id || lead.id) === active.id);
      const newIndex = leads.findIndex(lead => (lead._id || lead.id) === over.id);

      const newLeads = arrayMove(leads, oldIndex, newIndex);
      setLeads(newLeads);
    }
  };

  const getDisplayName = (lead) => {
    if (lead.name) return lead.name;
    if (lead.status === "processing") return "Processing...";

    const source = lead.source || detectPlatformFromUrl(lead.url) || "linkedin";

    if (source === "linkedin") {
      const urlMatch = new RegExp("linkedin\\.com/in/([^/?#]+)").exec(lead.url);
      if (urlMatch) {
        return urlMatch[1]
          .split("-")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ");
      }
      return "LinkedIn Profile";
    }

    if (source === "rozee") {
      const urlMatch = new RegExp("rozee\\.pk/[^/]+/([^/?#]+)").exec(lead.url);
      if (urlMatch) {
        return urlMatch[1]
          .replace(/[-_]+/g, " ")
          .split(" ")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ");
      }
      return "Rozee Candidate";
    }

    return "Profile";
  };

  const handleImportCSV = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".csv";
    input.onchange = (e) => {
      const file = e.target.files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
          try {
            const csv = e.target?.result;
            const lines = csv.split("\n").filter((line) => line.trim());

            if (lines.length === 0) {
              toast.error("CSV file is empty");
              return;
            }

            const urls = [];
            lines.forEach((line) => {
              const trimmedLine = line.trim();
              if (!trimmedLine) return;

              if (isSupportedLeadUrl(trimmedLine) && !trimmedLine.includes(",")) {
                urls.push(trimmedLine);
              } else {
                const columns = trimmedLine.split(",").map((col) => col.trim().replace(/"/g, ""));
                const url = columns[0];
                if (url && isSupportedLeadUrl(url)) {
                  urls.push(url);
                }
              }
            });

            if (urls.length === 0) {
              toast.error("No valid LinkedIn or Rozee.pk URLs found in CSV");
              return;
            }

            handleAddUrls(urls);
          } catch (error) {
            console.error("CSV import error:", error);
            toast.error("Failed to parse CSV file");
          }
        };
        reader.readAsText(file);
      }
    };
    input.click();
  };

  const handleAddUrls = async (urls = null) => {
    const urlsToAdd =
      urls ||
      newUrls
        .split("\n")
        .map((u) => u.trim())
        .filter((u) => u && isSupportedLeadUrl(u));

    if (urlsToAdd.length === 0) {
      toast.error("Please enter valid LinkedIn or Rozee.pk profile URLs");
      return;
    }

    try {
      await addLeads(campaignId, urlsToAdd);
        setNewUrls("");
        setShowAddForm(false);
        onRefreshLeads();
    } catch (error) {
      console.error("Error adding leads:", error);
    }
  };

  const scrapeRozeeLeads = async (rozeeLeadList) => {
    if (!rozeeLeadList.length) return;
    try {
      const res = await fetch("/api/rozee/leads/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadIds: rozeeLeadList.map((l) => l._id || l.id) }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to process Rozee leads");
        return;
      }
      toast.success(`Rozee: processed ${data.scraped} / ${rozeeLeadList.length}${data.failed ? `, ${data.failed} failed` : ""}`);
      onRefreshLeads();
    } catch (error) {
      console.error("Rozee scrape error:", error);
      toast.error(error.message || "Failed to process Rozee leads");
    }
  };

  const rozeeJobsNeedingEnrichment = leads.filter((l) => {
    if ((l.source || "linkedin") !== "rozee") return false;
    if (!isRozeeJobPostingUrl(l.url)) return false;
    if (l.status === "pending" || l.status === "error") return false;
    return !l.sourceData?.conversion?.enrichment?.enrichedAt;
  });

  const pendingLeadsCount = leads.filter(
    (lead) => lead.status === "pending" || lead.status === "error"
  ).length;

  const canRunAll = pendingLeadsCount > 0 || rozeeJobsNeedingEnrichment.length > 0;

  const handleRunSelected = async () => {
    if (!selectedLead) return;
    if ((selectedLead.source || "linkedin") === "rozee") {
      await scrapeRozeeLeads([selectedLead]);
      return;
    }
    await scrapeLead(selectedLead, scrapingSettings, leads, setLeads, campaignId);
  };

  const handleRunAll = async () => {
    const pendingLeads = leads.filter(
      (lead) => lead.status === "pending" || lead.status === "error"
    );
    const rozeePending = pendingLeads.filter((l) => (l.source || "linkedin") === "rozee");
    const linkedinPending = pendingLeads.filter((l) => (l.source || "linkedin") === "linkedin");

    if (rozeeJobsNeedingEnrichment.length) await scrapeRozeeLeads(rozeeJobsNeedingEnrichment);
    if (rozeePending.length) await scrapeRozeeLeads(rozeePending);
    if (linkedinPending.length) {
      await scrapeMultipleLeads(linkedinPending, scrapingSettings, leads, setLeads, campaignId);
    }
  };

  const handleClearErrorLeads = async () => {
    setIsClearingErrors(true);
    try {
      const response = await fetch(`/api/leads/clear-failed?campaignId=${campaignId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to clear error leads');
      }

      const result = await response.json();
      
      // Update the leads list by removing error leads
      const updatedLeads = leads.filter(lead => lead.status !== 'error');
      setLeads(updatedLeads);
      
      // Clear selection if selected lead was an error lead
      if (selectedLead && selectedLead.status === 'error') {
        onSelectLead(null);
      }

      // Show success toast
      toast.success(`Successfully removed ${result.data.deletedLeads} error lead${result.data.deletedLeads > 1 ? 's' : ''}`);
      
      setShowClearErrorDialog(false);
    } catch (error) {
      console.error('Error clearing failed leads:', error);
      toast.error('Failed to clear error leads. Please try again.');
    } finally {
      setIsClearingErrors(false);
    }
  };


  const getStatusIcon = (status) => {
    switch (status) {
      case "pending":
        return <Clock className="h-4 w-4 text-base-content/60" />;
      case "processing":
        return <Loader2 className="h-4 w-4 text-primary animate-spin" />;
      case "completed":
        return <CheckCircle className="h-4 w-4 text-success" />;
      case "error":
        return <XCircle className="h-4 w-4 text-error" />;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "pending":
        return "badge-neutral";
      case "processing":
        return "badge-primary";
      case "completed":
        return "badge-success";
      case "error":
        return "badge-error";
    }
  };

  const filteredLeads = leads.filter((lead) => {
    const matchesSearch =
      !searchQuery ||
      lead.url.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.company?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSource =
      sourceFilter === 'all' || (lead.source || 'linkedin') === sourceFilter;
    return matchesSearch && matchesSource;
  });

  const errorLeadsCount = leads.filter(lead => lead.status === 'error').length;

  if (collapsed) {
    return (
      <div className="h-full flex flex-col items-center py-4 bg-base-100">
        <button
          onClick={onToggleCollapse}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-base-content/60 transition-colors hover:bg-base-200 hover:text-base-content disabled:opacity-50 mb-4"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <div className="writing-mode-vertical text-sm text-base-content/60">
          Leads ({leads.length})
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-base-100">
      {/* Header */}
      <div className="p-4 border-b border-base-300">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <h2 className="font-bold text-base-content">Leads</h2>
            <div className="inline-flex items-center rounded-full bg-primary/10 px-2 py-px text-[11px] font-semibold text-primary">{leads.length}</div>
            
            {/* Connection Status Legend */}
            <div className="dropdown dropdown-end">
              <div 
                tabIndex={0} 
                role="button" 
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-base-content/60 transition-colors hover:bg-base-200 hover:text-base-content disabled:opacity-50"
                title="Connection status indicators"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" className="w-4 h-4 stroke-current">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                </svg>
              </div>
              <div tabIndex={0} className="dropdown-content z-[1] card card-compact w-64 p-3 shadow bg-base-200 border border-base-300">
                <div className="text-xs space-y-2">
                  <div className="font-semibold mb-2">Connection Status:</div>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-green-500"></div>
                    <span>Accepted - Connection confirmed</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-yellow-500"></div>
                    <span>Pending - Invite sent, awaiting</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-red-500"></div>
                    <span>Failed - Invite error</span>
                  </div>
                  <div className="border-t border-base-300 my-2"></div>
                  <div className="font-semibold mb-2">Message Status:</div>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                    <span>Message sent successfully</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <button
            onClick={onToggleCollapse}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-base-content/60 transition-colors hover:bg-base-200 hover:text-base-content disabled:opacity-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="relative mb-2">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-base-content/60" />
          <input
            type="text"
            placeholder="Search leads..."
            className="h-9 w-full rounded-lg border border-base-300 bg-base-100 px-3 text-sm outline-none transition-colors focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200 pl-9"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Source Filter */}
        {!singleSource && (
          <div className="mb-2">
            <select
              className="select select-sm h-9 min-h-9 rounded-lg border-base-300 bg-base-100 text-sm font-semibold text-base-content/80 focus:border-primary/50 focus:outline-none [[data-theme=reachly-dark]_&]:bg-base-200 w-full"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
            >
              <option value="all">All sources</option>
              {AVAILABLE_PLATFORMS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} only
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2 mb-2">
          <button
            onClick={handleRunSelected}
            disabled={!selectedLead || isProcessing}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-primary bg-primary text-primary-content hover:bg-primary/90"
          >
            <Play className="h-3 w-3" />
            Run Selected
          </button>
          <button
            onClick={handleRunAll}
            disabled={isProcessing || !canRunAll}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-base-300 bg-base-100 text-base-content/80 hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200"
          >
            <Play className="h-3 w-3" />
            Run All
          </button>
        </div>

        {/* Connection Check Button — LinkedIn-only feature */}
        {leads.some((l) => (l.source || "linkedin") === "linkedin") && (
          <div className="mb-2">
            <button
              onClick={() => checkConnections()}
              disabled={isChecking || isProcessing}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-primary bg-primary text-primary-content hover:bg-primary/90 w-full"
              title="Check for accepted LinkedIn connection requests"
            >
              {isChecking ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <UserCheck className="h-3 w-3" />
              )}
              {isChecking ? "Checking..." : "Check Connections"}
            </button>
          </div>
        )}

        {/* Add/Import Buttons */}
        <div className="grid grid-cols-2 gap-2 mb-2">
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-base-300 bg-base-100 text-base-content/80 hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200"
          >
            <Plus className="h-3 w-3" />
            Add URLs
          </button>
          <button
            onClick={handleImportCSV}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-base-300 bg-base-100 text-base-content/80 hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200"
          >
            <Upload className="h-3 w-3" />
            Import CSV
          </button>
        </div>

        {/* Clear Error Leads Button */}
        {errorLeadsCount > 0 && (
          <div className="mb-3">
            <button
              onClick={() => setShowClearErrorDialog(true)}
              disabled={isClearingErrors}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-error/30 bg-error/5 text-error hover:bg-error/10 w-full"
            >
              <Trash2 className="h-3 w-3" />
              {isClearingErrors ? "Removing..." : `Remove ${errorLeadsCount} Error Lead${errorLeadsCount > 1 ? 's' : ''}`}
            </button>
          </div>
        )}


      </div>

      {/* Add URLs Form */}
      {showAddForm && (
        <div className="p-4 border-b border-base-300 bg-base-200">
          <textarea
            placeholder="Paste LinkedIn or Rozee.pk URLs (one per line)..."
            className="w-full rounded-lg border border-base-300 bg-base-100 p-3 text-sm outline-none transition-colors focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200 mb-3"
            rows={4}
            value={newUrls}
            onChange={(e) => setNewUrls(e.target.value)}
          />
          <div className="flex gap-2">
            <button
              onClick={() => handleAddUrls()}
              disabled={!newUrls.trim()}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-primary bg-primary text-primary-content hover:bg-primary/90"
            >
              Add Leads
            </button>
            <button
              onClick={() => setShowAddForm(false)}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-base-300 bg-base-100 text-base-content/80 hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Leads List with Drag and Drop */}
      <div className="flex-1 overflow-y-auto">
        {filteredLeads.length === 0 ? (
          <div className="p-4 text-center text-base-content/60">
            <Link className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">No leads yet</p>
            <p className="text-xs">Add LinkedIn or Rozee.pk URLs to get started</p>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={filteredLeads.map(lead => lead._id || lead.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="p-2 space-y-2">
                {filteredLeads.map((lead) => (
                  <SortableLeadItem
                    key={lead._id || lead.id}
                    lead={lead}
                    isSelected={(selectedLead?._id || selectedLead?.id) === (lead._id || lead.id)}
                    onSelect={onSelectLead}
                    getDisplayName={getDisplayName}
                    getStatusIcon={getStatusIcon}
                    getStatusColor={getStatusColor}
                    scrapingProgress={scrapingProgress}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>

      {/* Clear Error Leads Confirmation Dialog */}
      {showClearErrorDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-base-100 rounded-lg p-6 max-w-md mx-4">
            <h3 className="font-bold text-lg mb-4">Remove Error Leads</h3>
            <p className="text-base-content/80 mb-6">
              Are you sure you want to remove {errorLeadsCount} error lead{errorLeadsCount > 1 ? 's' : ''}? 
              This action cannot be undone and will also remove any associated posts and messages.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowClearErrorDialog(false)}
                disabled={isClearingErrors}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-base-300 bg-base-100 text-base-content/80 hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200"
              >
                Cancel
              </button>
              <button
                onClick={handleClearErrorLeads}
                disabled={isClearingErrors}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-error/30 bg-error/5 text-error hover:bg-error/10"
              >
                {isClearingErrors ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Removing...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
});

export default LeadsColumn;
