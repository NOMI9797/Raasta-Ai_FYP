"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, RefreshCw, Filter, Briefcase, Target } from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import { CONTROL, CONTROL_OFF, SELECT } from "@/components/ui/dashboard";
import StatsDashboard from "@/app/dashboard/statistics/components/StatsDashboard";
import { useGlobalStats, useCampaignStats } from "@/app/dashboard/campaigns/hooks/useStats";
import { statsKeys } from "@/app/dashboard/campaigns/hooks/queryKeys";
import HiringAnalytics from "./components/HiringAnalytics";

/** The campaign filter for the Sales view (the campaign list only comes with the unfiltered stats). */
function CampaignFilter({ value, onChange }) {
  const globalStatsQuery = useGlobalStats();
  const campaigns = globalStatsQuery.data?.campaigns || [];
  return (
    <label className="inline-flex items-center gap-2">
      <span className="sr-only">Campaign</span>
      <Filter className="h-4 w-4 text-base-content/50" aria-hidden="true" />
      <select className={`${SELECT} w-auto max-w-[16rem]`} value={value || ""} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">All campaigns</option>
        {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>
  );
}

function SalesAnalytics({ selectedCampaignId }) {
  const globalStatsQuery = useGlobalStats();
  const campaignStatsQuery = useCampaignStats(selectedCampaignId);
  const activeQuery = selectedCampaignId ? campaignStatsQuery : globalStatsQuery;
  const { data, isLoading, error } = activeQuery;

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-error/30 bg-error/[0.06] px-5 py-3 text-sm text-error" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Failed to load analytics: {error.message}</span>
        </div>
      )}

      <StatsDashboard data={data} loading={isLoading} />
    </div>
  );
}

export default function AnalyticsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  const isAdmin = session?.user?.role === "admin";
  const modes = Array.isArray(session?.user?.modes) ? session.user.modes : [];
  const tabs = [
    (isAdmin || modes.includes("recruiter")) && { id: "hiring", label: "Hiring", icon: Briefcase },
    (isAdmin || modes.includes("sales")) && { id: "sales", label: "Sales", icon: Target },
  ].filter(Boolean);
  const [activeTab, setActiveTab] = useState(null);
  const [selectedCampaignId, setSelectedCampaignId] = useState(null);
  const tab = tabs.find((t) => t.id === activeTab)?.id || tabs[0]?.id;

  useEffect(() => {
    if (status === "loading") return;
    if (!session) router.push("/");
  }, [session, status, router]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["hiring-analytics"] });
    queryClient.invalidateQueries({ queryKey: statsKeys.all });
  };

  if (status === "loading") {
    return (
      <DashboardShell title="Analytics" activeSection="analytics">
        <div className="flex justify-center py-20">
          <div className="loading loading-spinner loading-lg text-primary" />
        </div>
      </DashboardShell>
    );
  }
  if (!session) return null;

  return (
    <DashboardShell title="Analytics" activeSection="analytics">
      <div className="w-full space-y-6 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          {tabs.length > 1 && (
            <div role="tablist" aria-label="Analytics for" className="inline-flex rounded-xl border border-base-300 bg-base-200/60 p-1 [[data-theme=reachly-dark]_&]:bg-base-300/30">
              {tabs.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={tab === id}
                  className={`inline-flex h-8 items-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition-colors ${tab === id ? "bg-base-100 text-primary shadow-sm [[data-theme=reachly-dark]_&]:bg-base-200" : "text-base-content/60 hover:text-base-content"}`}
                  onClick={() => setActiveTab(id)}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" /> {label}
                </button>
              ))}
            </div>
          )}
          <p className="hidden text-sm text-base-content/60 md:block">
            {tab === "sales" ? "LinkedIn invite performance across your campaigns." : "Applicants, screening and hiring outcomes across your jobs."}
          </p>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {tab === "sales" && <CampaignFilter value={selectedCampaignId} onChange={setSelectedCampaignId} />}
            <button onClick={refresh} className={`${CONTROL} ${CONTROL_OFF}`}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>

        {tab === "hiring" && <HiringAnalytics />}
        {tab === "sales" && <SalesAnalytics selectedCampaignId={selectedCampaignId} />}
      </div>
    </DashboardShell>
  );
}
