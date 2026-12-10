"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { useDialog } from "@/components/ui/DialogProvider";
import { ArrowLeft, Settings, Maximize2, Minimize2, Zap, Target, MessageSquare, BarChart3, Loader2, Workflow, Info } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import LeadsColumn from "./LeadsColumn";
import PostsColumn from "./PostsColumn";
import AIResponseColumn from "./AIResponseColumn";
import { useLeads } from "../hooks/useLeads";
import { useRedisWorkflow } from "../hooks/useRedisWorkflow";

// sourceFilter shows only one platform's leads (the sales Research step passes "linkedin");
// without onBack there is no Back button (the page around it has its own navigation)
export default function CampaignWorkspace({ campaign, onBack, sourceFilter, embedded = false }) {
  const { alert } = useDialog();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [selectedLead, setSelectedLead] = useState(null);
  const {
    leads: allLeads,
    setLeads,
    loading,
    error,
    fetchLeads,
    refreshLeads,
  } = useLeads();
  const leads = useMemo(
    () => (sourceFilter ? allLeads.filter((l) => (l.source || "linkedin") === sourceFilter) : allLeads),
    [allLeads, sourceFilter]
  );
  const [columnWidths, setColumnWidths] = useState([35, 30, 35]); // percentages
  const [collapsedColumns, setCollapsedColumns] = useState(new Set());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeColumn, setActiveColumn] = useState(null); // For right-side modal
  
  // Settings state
  const [scrapingSettings, setScrapingSettings] = useState({
    limitPerSource: 2,
    deepScrape: false,
    rawData: false,
  });
  const [aiSettings, setAiSettings] = useState({
    model: "llama-3.1-8b-instant",
    customPrompt: "",
  });

  // Redis Workflow (New System)
  const {
    isProcessing,
    queueAllPendingLeads,
    processMessages,
    useLeadsReadyForMessages,
    useGenerationStatus,
    isProcessingMessages
  } = useRedisWorkflow();
  
  const [showBulkMessageDialog, setShowBulkMessageDialog] = useState(false);

  // Get Redis workflow data
  const { data: leadsReadyData, isLoading: loadingLeadsReady } = useLeadsReadyForMessages(campaign?.id);
  const { data: statusData } = useGenerationStatus(campaign?.id);
  
  const leadsReadyCount = leadsReadyData?.data?.count || 0;
  const redisStatus = statusData?.data || {};
  const completedLeadsCount = leads.filter(lead => lead.status === 'completed').length;

  const containerRef = useRef(null);
  const isDragging = useRef(false);
  const dragColumn = useRef(-1);

  // Fetch leads when campaign changes
  useEffect(() => {
    if (campaign?.id) {
      fetchLeads(campaign.id);
    }
  }, [campaign?.id, fetchLeads]);

  // Handle Redis workflow message generation
  const handleBulkGenerateMessages = async () => {
    try {
      // Step 1: Queue all pending leads first
      await queueAllPendingLeads(campaign.id, {
        model: aiSettings.model,
        customPrompt: aiSettings.customPrompt
      });
      
      // Step 2: Process messages for the current campaign
      await processMessages({
        batchSize: 5,
        consumerName: 'manual-generate',
        campaignId: campaign.id
      });
      setShowBulkMessageDialog(false);
      
      // Invalidate all related React Query caches
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['messages'] });
      queryClient.invalidateQueries({ queryKey: ['redis-workflow-status'] });
      queryClient.invalidateQueries({ queryKey: ['redis-workflow-leads'] });
      
      // Refresh leads to show updated message counts
      await refreshLeads();
    } catch (error) {
      console.error('❌ Error in Redis workflow message generation:', error);
      await alert({ title: "Couldn't generate the messages", message: error.message, tone: "error" });
    }
  };

  // Column resizing logic
  const handleMouseDown = (columnIndex) => (e) => {
    isDragging.current = true;
    dragColumn.current = columnIndex;
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
    e.preventDefault();
  };

  const handleMouseMove = (e) => {
    if (!isDragging.current || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = (x / rect.width) * 100;

    const newWidths = [...columnWidths];
    if (dragColumn.current === 0) {
      newWidths[0] = Math.max(20, Math.min(60, percentage));
      newWidths[1] = Math.max(20, 100 - newWidths[0] - newWidths[2]);
    } else if (dragColumn.current === 1) {
      newWidths[1] = Math.max(20, Math.min(60, percentage));
      newWidths[2] = Math.max(20, 100 - newWidths[0] - newWidths[1]);
    }

    setColumnWidths(newWidths);
  };

  const handleMouseUp = () => {
    isDragging.current = false;
    dragColumn.current = -1;
    document.removeEventListener("mousemove", handleMouseMove);
    document.removeEventListener("mouseup", handleMouseUp);
  };

  const toggleColumn = (columnIndex) => {
    const newCollapsed = new Set(collapsedColumns);
    if (newCollapsed.has(columnIndex)) {
      newCollapsed.delete(columnIndex);
    } else {
      newCollapsed.add(columnIndex);
    }
    setCollapsedColumns(newCollapsed);
  };

  const toggleFullscreen = () => {
    setIsFullscreen(!isFullscreen);
  };

  const handleDesignWorkflow = () => {
    // Navigate to workflow page with campaign name as query parameter
    const campaignName = encodeURIComponent(campaign.name);
    router.push(`/dashboard/workflow?template=endorse-my-skills&campaign=${campaignName}&campaignId=${campaign.id}`);
  };

  return (
    <div className={`flex flex-col h-full overflow-hidden ${isFullscreen ? "fixed inset-0 z-50 bg-base-100" : ""}`}>
      {/* Modern Campaign Header with Stats */}
      <div className="flex-shrink-0 border-b border-base-300 bg-base-200/60 px-4 py-2.5 [[data-theme=reachly-dark]_&]:bg-base-300/30">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-6">
            {onBack && (
              <button
                onClick={onBack}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-base-300 bg-base-100 text-base-content/80 hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
            )}

            {/* Inside the campaign workspace the name and numbers are already in its header: show them only full screen */}
            {(!embedded || isFullscreen) && (
            <div className="flex items-center gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/[0.08] text-primary">
                <Target className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold tracking-tight text-base-content">{campaign.name}</h2>
                {campaign.description && (
                  <p className="mt-0.5 text-sm text-base-content/70">{campaign.description}</p>
                )}
              </div>
            </div>
            )}
            {embedded && !isFullscreen && (
              <p className="text-sm text-base-content/70">Pick a lead to read their posts and write a message.</p>
            )}
          </div>

          {/* Quick Stats */}
          <div className="flex items-center gap-6">
            <div className={`flex items-center gap-4 ${embedded ? "hidden" : ""}`}>
              <div className="text-center">
                <div className="text-2xl font-bold text-primary">{leads?.length || 0}</div>
                <div className="text-xs text-base-content/60">Leads</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-success">{leads?.filter(l => l.status === 'completed').length || 0}</div>
                <div className="text-xs text-base-content/60">Processed</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-info">0</div>
                <div className="text-xs text-base-content/60">Messages</div>
              </div>
            </div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={toggleFullscreen}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-base-content/60 transition-colors hover:bg-base-200 hover:text-base-content disabled:opacity-50"
                title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modern Three Column Layout with Floating Controls */}
      <div ref={containerRef} className="flex-1 flex flex-col lg:flex-row overflow-hidden bg-base-100 relative">
        {/* Column 1: Leads - Enhanced with floating action */}
        <div
          className={`bg-base-100 border-r border-base-300 transition-all duration-300 relative ${
            collapsedColumns.has(0) ? "w-12" : "w-full lg:w-auto h-80 lg:h-auto"
          }`}
          style={{ 
            width: collapsedColumns.has(0) ? "48px" : `${columnWidths[0]}%`
          }}
        >
          <LeadsColumn
            singleSource={Boolean(sourceFilter)}
            leads={leads}
            setLeads={setLeads}
            selectedLead={selectedLead}
            onSelectLead={setSelectedLead}
            collapsed={collapsedColumns.has(0)}
            onToggleCollapse={() => toggleColumn(0)}
            campaignId={campaign.id}
            onRefreshLeads={refreshLeads}
            loading={loading}
            error={error}
            onOpenSettings={() => setActiveColumn('leads')}
            scrapingSettings={scrapingSettings}
            setScrapingSettings={setScrapingSettings}
          />
          
          {/* Floating Column Config */}
          {!collapsedColumns.has(0) && (
            <div className="absolute top-4 right-4 z-10">
              <button
                onClick={() => setActiveColumn('leads')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-base-300 bg-base-100/90 text-base-content/70 shadow-sm backdrop-blur-sm transition-colors hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200/90"
                title="Configure Leads"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Resize Handle 1 */}
        {!collapsedColumns.has(0) && !collapsedColumns.has(1) && (
          <div
            className="w-1 bg-base-300 hover:bg-primary/30 cursor-col-resize transition-all duration-200 hover:w-2"
            onMouseDown={handleMouseDown(0)}
          />
        )}

        {/* Column 2: Posts - Enhanced with engagement insights */}
        <div
          className={`bg-base-100 border-r border-base-300 transition-all duration-300 relative ${
            collapsedColumns.has(1) ? "w-12" : "w-full lg:w-auto h-80 lg:h-auto"
          }`}
          style={{ width: collapsedColumns.has(1) ? "48px" : `${columnWidths[1]}%` }}
        >
          <PostsColumn
            selectedLead={selectedLead}
            collapsed={collapsedColumns.has(1)}
            onToggleCollapse={() => toggleColumn(1)}
            onOpenSettings={() => setActiveColumn('posts')}
          />
          
          {/* Floating Column Config */}
          {!collapsedColumns.has(1) && (
            <div className="absolute top-4 right-4 z-10">
              <button
                onClick={() => setActiveColumn('posts')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-base-300 bg-base-100/90 text-base-content/70 shadow-sm backdrop-blur-sm transition-colors hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200/90"
                title="Configure Posts"
              >
                <BarChart3 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Resize Handle 2 */}
        {!collapsedColumns.has(1) && !collapsedColumns.has(2) && (
          <div
            className="w-1 bg-base-300 hover:bg-primary/30 cursor-col-resize transition-all duration-200 hover:w-2"
            onMouseDown={handleMouseDown(1)}
          />
        )}

        {/* Column 3: AI Response - Enhanced with smart suggestions */}
        <div
          className={`bg-base-100 transition-all duration-300 relative ${
            collapsedColumns.has(2) ? "w-12" : "w-full lg:w-auto h-80 lg:h-auto"
          }`}
          style={{ width: collapsedColumns.has(2) ? "48px" : `${columnWidths[2]}%` }}
        >
          <AIResponseColumn
            selectedLead={selectedLead}
            campaignId={campaign?.id}
            collapsed={collapsedColumns.has(2)}
            onToggleCollapse={() => toggleColumn(2)}
            onOpenSettings={() => setActiveColumn('ai')}
            aiSettings={aiSettings}
            setAiSettings={setAiSettings}
          />
          
          {/* Floating Column Config */}
          {!collapsedColumns.has(2) && (
            <div className="absolute top-4 right-4 z-10">
              <button
                onClick={() => setActiveColumn('ai')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-base-300 bg-base-100/90 text-base-content/70 shadow-sm backdrop-blur-sm transition-colors hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200/90"
                title="Configure AI"
              >
                <Zap className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right-side Configuration Modal */}
      {activeColumn && (
        <div className="fixed inset-0 z-50 flex items-center justify-end">
          <div className="bg-black/50 w-full h-full" onClick={() => setActiveColumn(null)} />
          <div className="h-full w-full border-l border-base-300 bg-base-100 shadow-2xl animate-in slide-in-from-right sm:w-96 [[data-theme=reachly-dark]_&]:bg-base-200">
            <div className="p-6 border-b border-base-300">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold tracking-tight text-base-content">
                  {activeColumn === 'leads' && 'Leads Configuration'}
                  {activeColumn === 'posts' && 'Posts Analysis'}
                  {activeColumn === 'ai' && 'AI Settings'}
                </h3>
                <button
                  onClick={() => setActiveColumn(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-base-content/60 transition-colors hover:bg-base-200 hover:text-base-content disabled:opacity-50"
                >
                  ×
                </button>
              </div>
            </div>
            <div className="p-6">
              {activeColumn === 'leads' && (
                <div className="space-y-4">
                  {/* Design Workflow Button - At the top */}
                  <button
                    onClick={() => {
                      handleDesignWorkflow();
                      setActiveColumn(null); // Close the sidebar
                    }}
                    className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-primary bg-primary text-primary-content hover:bg-primary/90 w-full"
                  >
                    <Workflow className="h-4 w-4" />
                    Design Workflow
                  </button>

                  <div className="divider"></div>
                  
                  <h4 className="font-semibold">Scraping Configuration</h4>
                  
                  {/* Posts per Profile */}
                  <div className="form-control">
                    <label className="label">
                      <span className="label-text">Posts per Profile</span>
                      <span className="label-text-alt">{scrapingSettings.limitPerSource}</span>
                    </label>
                    <input 
                      type="range" 
                      min="1" 
                      max="20" 
                      value={scrapingSettings.limitPerSource}
                      onChange={(e) => setScrapingSettings(prev => ({
                        ...prev,
                        limitPerSource: parseInt(e.target.value)
                      }))}
                      className="range range-primary" 
                    />
                    <div className="w-full flex justify-between text-xs px-2">
                      <span>1</span>
                      <span>10</span>
                      <span>20</span>
                    </div>
                  </div>
                  
                  {/* Deep Scrape Toggle */}
                  <div className="form-control">
                    <label className="label cursor-pointer">
                      <div>
                        <span className="label-text">Deep Scrape</span>
                        <div className="text-xs text-base-content/60">Scrape more detailed information</div>
                      </div>
                      <input 
                        type="checkbox" 
                        checked={scrapingSettings.deepScrape}
                        onChange={(e) => setScrapingSettings(prev => ({
                          ...prev,
                          deepScrape: e.target.checked
                        }))}
                        className="toggle toggle-primary" 
                      />
                    </label>
                  </div>
                  
                  {/* Raw Data Toggle */}
                  <div className="form-control">
                    <label className="label cursor-pointer">
                      <div>
                        <span className="label-text">Raw Data</span>
                        <div className="text-xs text-base-content/60">Include raw HTML and metadata</div>
                      </div>
                      <input 
                        type="checkbox" 
                        checked={scrapingSettings.rawData}
                        onChange={(e) => setScrapingSettings(prev => ({
                          ...prev,
                          rawData: e.target.checked
                        }))}
                        className="toggle toggle-primary" 
                      />
                    </label>
                  </div>

                  {/* Generate All Messages Button */}
                  {completedLeadsCount > 0 && (
                    <div className="divider"></div>
                  )}
                  
                  {completedLeadsCount > 0 && (
                    <div className="space-y-3">
                      <h4 className="font-semibold">Message Generation</h4>
                      <button
                        onClick={() => setShowBulkMessageDialog(true)}
                        disabled={isProcessing || loadingLeadsReady}
                        className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-primary bg-primary text-primary-content hover:bg-primary/90 w-full"
                      >
                        <MessageSquare className="h-4 w-4" />
                        {isProcessing ? "Processing..." : 
                         loadingLeadsReady ? "Loading..." :
                         `Generate Messages (${leadsReadyCount || completedLeadsCount})`}
                      </button>
                      <div className="text-xs text-base-content/60">
                        Generate personalized messages for all completed leads that don&apos;t have messages yet.
                      </div>
                      
                      {/* Redis Workflow Status */}
                      {redisStatus.redis && (
                        <div className="mt-3 p-3 bg-base-200 rounded-lg">
                          <div className="text-xs font-semibold mb-2">Redis Workflow Status</div>
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-base-content/60">Pending:</span>
                              <span className="ml-1 font-medium">{redisStatus.leads?.pending || 0}</span>
                            </div>
                            <div>
                              <span className="text-base-content/60">Completed:</span>
                              <span className="ml-1 font-medium">{redisStatus.leads?.completed || 0}</span>
                            </div>
                            <div>
                              <span className="text-base-content/60">Messages:</span>
                              <span className="ml-1 font-medium">{redisStatus.messages?.total || 0}</span>
                            </div>
                            <div>
                              <span className="text-base-content/60">Queue:</span>
                              <span className="ml-1 font-medium">{redisStatus.redis?.queueLength || 0}</span>
                            </div>
                          </div>
                          {isProcessingMessages && (
                            <div className="mt-2 text-xs text-primary">
                              <Loader2 className="h-3 w-3 inline animate-spin mr-1" />
                              Processing messages...
                            </div>
                          )}
                          {redisStatus.redis?.queueLength > 0 && !isProcessingMessages && (
                            <div className="mt-2">
                              <button
                                onClick={() => processMessages({
                                  batchSize: 5,
                                  consumerName: 'manual-process',
                                  campaignId: campaign.id
                                })}
                                className="inline-flex h-8 items-center justify-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-primary bg-primary text-primary-content hover:bg-primary/90"
                                disabled={isProcessingMessages}
                              >
                                <Zap className="h-3 w-3" />
                                Process Queue ({redisStatus.redis.queueLength})
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {activeColumn === 'posts' && (
                <div className="space-y-4">
                  <h4 className="font-semibold">Analysis Settings</h4>
                  <div className="stats stats-vertical">
                    <div className="stat">
                      <div className="stat-title">Engagement Score</div>
                      <div className="stat-value text-primary">8.5</div>
                    </div>
                    <div className="stat">
                      <div className="stat-title">Post Frequency</div>
                      <div className="stat-value text-success">2.3/week</div>
                    </div>
                  </div>
                </div>
              )}
              {activeColumn === 'ai' && (
                <div className="space-y-4">
                  <h4 className="font-semibold">AI Configuration</h4>
                  
                  {/* Model Selection */}
                  <div className="form-control">
                    <label className="label">
                      <span className="label-text">AI Model</span>
                    </label>
                    <select 
                      className="select select-sm h-9 min-h-9 rounded-lg border-base-300 bg-base-100 text-sm font-semibold text-base-content/80 focus:border-primary/50 focus:outline-none [[data-theme=reachly-dark]_&]:bg-base-200 w-full"
                      value={aiSettings.model}
                      onChange={(e) => setAiSettings(prev => ({
                        ...prev,
                        model: e.target.value
                      }))}
                    >
                      <option value="llama-3.1-8b-instant">Llama 3.1 8B (Fast)</option>
                      <option value="llama3-8b-8192">Llama 3 8B</option>
                      <option value="mixtral-8x7b-32768">Mixtral 8x7B</option>
                      <option value="gemma-7b-it">Gemma 7B</option>
                    </select>
                  </div>
                  
                  {/* Custom Prompt */}
                  <div className="form-control">
                    <label className="label">
                      <span className="label-text">Custom Prompt</span>
                      <span className="label-text-alt">{aiSettings.customPrompt.length}/500</span>
                    </label>
                    <textarea 
                      className="w-full rounded-lg border border-base-300 bg-base-100 p-3 text-sm outline-none transition-colors focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200 h-24" 
                      placeholder="Add custom instructions for message generation..."
                      value={aiSettings.customPrompt}
                      onChange={(e) => setAiSettings(prev => ({
                        ...prev,
                        customPrompt: e.target.value.slice(0, 500)
                      }))}
                    />
                  </div>
                  
                  {/* Model Info */}
                  <div className="flex items-start gap-2.5 rounded-xl border border-base-300 bg-base-100 px-4 py-3 [[data-theme=reachly-dark]_&]:bg-base-200">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <div className="text-sm">
                      <div className="font-medium">Current: {aiSettings.model}</div>
                      <div className="text-xs opacity-70">
                        {aiSettings.model === 'llama-3.1-8b-instant' && 'Fast and efficient for quick responses'}
                        {aiSettings.model === 'mixtral-8x7b-32768' && 'Balanced performance and quality'}
                        {aiSettings.model === 'llama3-8b-8192' && 'Good balance of speed and accuracy'}
                        {aiSettings.model === 'gemma-7b-it' && 'Optimized for instruction following'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bulk Message Generation Confirmation Dialog */}
      {showBulkMessageDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="mx-4 max-w-md rounded-2xl border border-base-300 bg-base-100 p-6 shadow-xl [[data-theme=reachly-dark]_&]:bg-base-200">
            <h3 className="mb-4 text-lg font-bold tracking-tight">Generate Messages for All Completed Leads</h3>
            <p className="text-base-content/80 mb-4">
              This will generate personalized messages for {leadsReadyCount || completedLeadsCount} completed lead{(leadsReadyCount || completedLeadsCount) > 1 ? 's' : ''} that don&apos;t have messages yet.
            </p>
            <p className="text-sm text-base-content/60 mb-6">
              Each message will be generated based on the lead&apos;s scraped posts and engagement data using the {aiSettings.model} model. This process may take a few minutes.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowBulkMessageDialog(false)}
                disabled={isProcessing}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-base-300 bg-base-100 text-base-content/80 hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200"
              >
                Cancel
              </button>
              <button
                onClick={handleBulkGenerateMessages}
                disabled={isProcessing}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 border-primary bg-primary text-primary-content hover:bg-primary/90"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <MessageSquare className="h-3 w-3" />
                    Generate Messages
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
