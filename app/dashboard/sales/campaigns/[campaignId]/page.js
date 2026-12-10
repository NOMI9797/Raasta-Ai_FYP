"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Info, RefreshCw } from "lucide-react";
import { CONTROL, CONTROL_OFF, CONTROL_ON } from "@/components/ui/dashboard";
import DashboardShell from "@/components/layout/DashboardShell";
import { PageSpinner, useSalesAccess } from "@/components/sales/SalesPageShell";
import CampaignHeader, { PlatformTabs, WorkspaceTabs, campaignPlatforms } from "@/components/sales/workspace/CampaignHeader";
import CampaignOverview from "@/components/sales/workspace/CampaignOverview";
import ActivityFeed from "@/components/sales/workspace/ActivityFeed";
import { AgentBanner, AgentLaunchModal } from "@/components/sales/workspace/CampaignAgent";
import { rememberCampaign } from "@/components/sales/workspace/StepRedirect";
import useRefreshAfterChanges from "@/components/sales/workspace/useRefreshAfterChanges";
import { salesKeys, useSalesData } from "@/components/sales/salesQueries";
import CampaignLeadsTable from "@/components/sales/CampaignLeadsTable";
import LinkedInImport from "@/components/sales/find/LinkedInImport";
import JobBoardSearch from "@/components/sales/find/JobBoardSearch";
import CompanyResearch from "@/components/sales/research/CompanyResearch";
import CampaignWorkspace from "@/app/dashboard/campaigns/components/CampaignWorkspace";
import MessageReview from "@/components/sales/messages/MessageReview";
import LinkedInOutreachBoard from "@/components/sales/outreach/LinkedInOutreachBoard";
import CompanyOutreachBoard from "@/components/sales/outreach/CompanyOutreachBoard";
import ConversationsInbox from "@/components/sales/conversations/ConversationsInbox";
import MeetingsBoard from "@/components/sales/meetings/MeetingsBoard";
import CampaignResults from "@/components/sales/results/CampaignResults";
import EditCampaignModal from "@/app/dashboard/campaigns/components/EditCampaignModal";
import { useCampaigns } from "@/app/dashboard/campaigns/hooks/useCampaigns";
import { CAMPAIGNS_PATH, CAMPAIGN_STEPS, getCampaignTab } from "@/libs/sales/stages";

// Tabs where leads differ per platform (people on LinkedIn, companies on Rozee.pk and Indeed)
const PLATFORM_TABS = ["find", "research", "messages", "outreach", "results"];

/** One step's work, for the chosen platform. The same components the agent's work shows up in. */
function StepContent({ tab, campaign, platform, onDataChanged, refreshKey }) {
  switch (tab) {
    case "find":
      return (
        <div className="space-y-6">
          {platform === "linkedin" ? (
            <LinkedInImport campaignId={campaign.id} onImported={onDataChanged} />
          ) : (
            <JobBoardSearch key={platform} platform={platform} campaignId={campaign.id} onImported={onDataChanged} />
          )}
          <CampaignLeadsTable campaignId={campaign.id} platform={platform} refreshKey={refreshKey} />
        </div>
      );
    case "research":
      return platform === "linkedin" ? (
        <div className="h-[75vh] min-h-[32rem] overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200">
          <CampaignWorkspace key={campaign.id} campaign={campaign} sourceFilter="linkedin" embedded />
        </div>
      ) : (
        <CompanyResearch key={`${campaign.id}-${platform}`} campaignId={campaign.id} platform={platform} />
      );
    case "messages":
      return <MessageReview key={`${campaign.id}-${platform}`} campaignId={campaign.id} platform={platform} />;
    case "outreach":
      return platform === "linkedin" ? (
        <div className="space-y-4">
          <p className="text-sm text-base-content/70">
            LinkedIn invites and messages are sent from the Research tab (LinkedIn), or by the agent. This board shows where every person is.
          </p>
          <LinkedInOutreachBoard key={campaign.id} campaignId={campaign.id} />
        </div>
      ) : (
        <CompanyOutreachBoard key={`${campaign.id}-${platform}`} campaignId={campaign.id} platform={platform} />
      );
    case "conversations":
      return <ConversationsInbox campaignId={campaign.id} />;
    case "meetings":
      return <MeetingsBoard campaignId={campaign.id} />;
    case "results":
      return <CampaignResults key={campaign.id} campaign={campaign} platform={platform} />;
    default:
      return null;
  }
}

function Workspace({ campaignId }) {
  const { ready } = useSalesAccess();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { updateCampaign } = useCampaigns();

  const [launching, setLaunching] = useState(false);
  const [editing, setEditing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0); // overview and activity re-read
  const [dataKey, setDataKey] = useState(0); // step tabs re-read (only when you ask, so nothing jumps while you edit)
  const seenCounts = useRef(null);

  // The campaign's summary, cached (docs/ai-hiring/21 §9): coming back shows it at once and refreshes it.
  // Every 10 s while the agent works (every 30 s otherwise) for what happens elsewhere.
  const [summary, , reloadSummary, summaryQuery] = useSalesData(salesKeys.campaignSummary(campaignId), `/api/sales/campaigns/${campaignId}/summary`, {
    enabled: ready && Boolean(campaignId),
    refetchInterval: (query) => (query.state.data?.agent?.active ? 10000 : 30000),
  });
  const notFound = summaryQuery.error?.status === 404;

  const tab = getCampaignTab(searchParams.get("tab"))?.key || "overview";
  const campaign = summary?.campaign;
  const platforms = useMemo(() => campaignPlatforms(campaign), [campaign]);
  const platformParam = searchParams.get("platform");
  const platform = platforms.includes(platformParam) ? platformParam : platforms[0];

  // Re-read now (after a change); a failed read keeps what's on screen and the next refresh tries again
  const load = useCallback(() => {
    reloadSummary().catch(() => {});
  }, [reloadSummary]);

  useEffect(() => {
    if (campaignId) rememberCampaign(campaignId);
  }, [campaignId]);

  // Stay in sync right after you change something on any tab (the timer is the query's refetchInterval)
  useRefreshAfterChanges(ready ? load : null);
  const agentActive = Boolean(summary?.agent?.active);

  // While the agent works: has the campaign changed since this step was opened? The step is not
  // re-read by itself (that would throw away an edit in progress); a banner offers to show the changes.
  const countsKey = summary ? JSON.stringify(summary.counts) : null;
  useEffect(() => {
    if (countsKey && seenCounts.current === null) seenCounts.current = countsKey;
  }, [countsKey]);
  const changedSinceOpened = agentActive && Boolean(countsKey && seenCounts.current && countsKey !== seenCounts.current);

  const reloadAll = useCallback(() => {
    load();
    setRefreshKey((k) => k + 1);
  }, [load]);

  const showChanges = () => {
    seenCounts.current = countsKey;
    setDataKey((k) => k + 1);
    reloadAll();
  };

  const select = useCallback((next, extra = {}) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "overview") params.delete("tab");
    else params.set("tab", next);
    if (next !== "conversations") params.delete("lead");
    params.delete("view");
    Object.entries(extra).forEach(([k, v]) => (v ? params.set(k, v) : params.delete(k)));
    seenCounts.current = countsKey;
    router.replace(`${pathname}${params.toString() ? `?${params}` : ""}`, { scroll: false });
  }, [countsKey, pathname, router, searchParams]);

  const setPlatform = (p) => select(tab, { platform: p });

  if (notFound) {
    return (
      <div className="mx-auto max-w-lg p-10 text-center">
        <p className="text-lg font-bold tracking-tight">Campaign not found</p>
        <p className="mt-1 text-sm text-base-content/70">It may have been deleted, or it belongs to someone else.</p>
        <Link href={CAMPAIGNS_PATH} className={`${CONTROL} ${CONTROL_ON} mt-4`}>All campaigns</Link>
      </div>
    );
  }
  if (!ready || !summary) return <PageSpinner />;

  const tabInfo = getCampaignTab(tab);
  const stepIndex = CAMPAIGN_STEPS.findIndex((s) => s.key === tab);
  const nextStep = stepIndex >= 0 ? CAMPAIGN_STEPS[stepIndex + 1] : null;
  const isStep = stepIndex >= 0;

  return (
    <div className="w-full space-y-6 p-4 md:p-6">
      <CampaignHeader
        summary={summary}
        activeTab={tab}
        onSelect={(t) => select(t)}
        onEdit={() => setEditing(true)}
        onAgentChanged={reloadAll}
        onLaunchAgent={() => setLaunching(true)}
        onReview={() => select("overview")}
      />

      <WorkspaceTabs activeTab={tab} badges={summary.badges} onSelect={(t) => select(t)} />

      {!summary.ownedByYou && (
        <div
          role="note"
          className="flex items-center gap-2.5 rounded-xl border border-base-300 bg-base-100 px-4 py-2.5 text-sm text-base-content/80 [[data-theme=reachly-dark]_&]:bg-base-200"
        >
          <Info className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>
            This campaign belongs to <span className="font-semibold">{summary.owner || "another user"}</span>. As an admin you can see its numbers,
            agent and timeline; the work in its steps (leads, messages, sending) is done by its owner.
          </span>
        </div>
      )}

      {isStep && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-3xl text-sm text-base-content/70">
              <span className="font-semibold text-base-content">Step {tabInfo.step}: {tabInfo.label}.</span> {tabInfo.summary}
            </p>
            {PLATFORM_TABS.includes(tab) && <PlatformTabs platforms={platforms} value={platform} onChange={setPlatform} counts={summary.byPlatform} />}
          </div>
          <AgentBanner agent={summary.agent} onReview={() => select("overview")} onOpenActivity={() => select("activity")} />
          {changedSinceOpened && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-info/30 bg-info/5 px-4 py-2 text-sm">
              <RefreshCw className="h-4 w-4 text-info" />
              <span className="flex-1">The campaign has moved on since you opened this step (the agent is working).</span>
              <button type="button" className="btn btn-info btn-xs" onClick={showChanges}>Show it</button>
            </div>
          )}
        </div>
      )}

      {tab === "overview" && (
        <CampaignOverview
          summary={summary}
          stepLabels={summary.stepLabels}
          refreshKey={refreshKey}
          onChanged={reloadAll}
          onLaunchAgent={() => setLaunching(true)}
          onSelect={(t) => select(t)}
        />
      )}

      {tab === "activity" && (
        <section className="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200">
          <p className="mb-4 text-sm text-base-content/70">{tabInfo.summary}</p>
          <ActivityFeed campaignId={campaign.id} refreshKey={refreshKey} live={agentActive} />
        </section>
      )}

      {isStep && (
        <div key={`${tab}-${platform}-${dataKey}`}>
          <StepContent tab={tab} campaign={campaign} platform={platform} onDataChanged={reloadAll} refreshKey={refreshKey} />
        </div>
      )}

      {isStep && nextStep && (
        <div className="flex justify-end border-t border-base-300 pt-4">
          <button type="button" className={`${CONTROL} ${CONTROL_OFF}`} onClick={() => select(nextStep.key)}>
            Next: {nextStep.step}. {nextStep.label} <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      <AgentLaunchModal campaignId={campaign.id} open={launching} onClose={() => setLaunching(false)} onStarted={reloadAll} />
      <EditCampaignModal
        open={editing}
        campaign={campaign}
        onClose={() => setEditing(false)}
        onSubmit={async (id, data) => {
          try {
            await updateCampaign(id, data);
            setEditing(false);
            reloadAll();
          } catch {
            // the hook already showed the error
          }
        }}
      />
    </div>
  );
}

// A campaign's workspace: every step of the sales pipeline for this campaign, the agent and the timeline
export default function CampaignWorkspacePage({ params }) {
  return (
    <DashboardShell title="Campaign" activeSection="sales-campaigns">
      <Suspense fallback={<PageSpinner />}>
        <Workspace campaignId={params.campaignId} />
      </Suspense>
    </DashboardShell>
  );
}
