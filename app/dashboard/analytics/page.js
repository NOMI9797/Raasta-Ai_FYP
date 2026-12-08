"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Filter, Briefcase, Target, BarChart3 } from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
import StatsDashboard from "@/app/dashboard/statistics/components/StatsDashboard";
import { useGlobalStats, useCampaignStats } from "@/app/dashboard/campaigns/hooks/useStats";
import { statsKeys } from "@/app/dashboard/campaigns/hooks/queryKeys";
import HiringAnalytics from "./components/HiringAnalytics";

function SalesAnalytics() {
  const [selectedCampaignId, setSelectedCampaignId] = useState(null);
  const globalStatsQuery = useGlobalStats();
  const campaignStatsQuery = useCampaignStats(selectedCampaignId);
  const activeQuery = selectedCampaignId ? campaignStatsQuery : globalStatsQuery;
  const { data, isLoading, error } = activeQuery;
  // The campaign list only comes with the unfiltered stats
  const campaigns = globalStatsQuery.data?.campaigns || [];

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <div className="dropdown dropdown-end">
          <label tabIndex={0} className="btn btn-outline btn-sm gap-2">
            <Filter className="h-4 w-4" />
            {selectedCampaignId
              ? campaigns.find((c) => c.id === selectedCampaignId)?.name || "Campaign"
              : "All campaigns"}
          </label>
          <ul tabIndex={0} className="dropdown-content z-[1] menu p-2 shadow-lg bg-base-100 rounded-box w-64 mt-2 max-h-96 overflow-y-auto">
            <li>
              <button onClick={() => setSelectedCampaignId(null)} className={!selectedCampaignId ? "active" : ""}>
                All campaigns
              </button>
            </li>
            {campaigns.length > 0 && <li className="menu-title"><span>Filter by campaign</span></li>}
            {campaigns.map((c) => (
              <li key={c.id}>
                <button
                  onClick={() => setSelectedCampaignId(c.id)}
                  className={selectedCampaignId === c.id ? "active" : ""}
                >
                  {c.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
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
        <div className="p-4 md:p-6 max-w-7xl space-y-6">
          <PageHeader
            icon={BarChart3}
            title="Analytics"
            description={tab === "sales" ? "LinkedIn invite performance across your campaigns." : "Applicants, screening and hiring outcomes across your jobs."}
            actions={
              <div className="flex flex-wrap items-center gap-3">
                {tabs.length > 1 && (
                  <div className="tabs tabs-boxed" role="tablist">
                    {tabs.map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        role="tab"
                        aria-selected={tab === id}
                        className={`tab gap-2 ${tab === id ? "tab-active" : ""}`}
                        onClick={() => setActiveTab(id)}
                      >
                        <Icon className="h-4 w-4" /> {label}
                      </button>
                    ))}
                  </div>
                )}
                <button onClick={refresh} className="btn btn-outline btn-sm gap-2">
                  <RefreshCw className="h-4 w-4" />
                  Refresh
                </button>
              </div>
            }
          />

          {tab === "hiring" && <HiringAnalytics />}
          {tab === "sales" && <SalesAnalytics />}
        </div>
    </DashboardShell>
  );
}
