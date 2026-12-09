"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import DashboardShell from "@/components/layout/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
import RozeeAccountsPanel from "@/app/dashboard/accounts/components/RozeeAccountsPanel";
import IndeedAccountsPanel from "@/app/dashboard/accounts/components/IndeedAccountsPanel";
import LinkedInAccountsPanel from "./components/LinkedInAccountsPanel";
import { Plug, CheckCircle2 } from "lucide-react";
import { PLATFORM_LIST } from "@/libs/platforms/meta";

const PLATFORMS = PLATFORM_LIST;

export default function PlatformsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [active, setActive] = useState("linkedin");

  useEffect(() => {
    if (status === "loading") return;
    if (!session) router.push("/");
  }, [session, status, router]);

  if (status === "loading") {
    return (
      <DashboardShell title="Connected accounts" activeSection="platforms">
        <div className="flex justify-center py-20">
          <div className="loading loading-spinner loading-lg text-primary" />
        </div>
      </DashboardShell>
    );
  }
  if (!session) return null;

  const activeMeta = PLATFORMS.find((p) => p.id === active);

  return (
    <DashboardShell title="Connected accounts" activeSection="platforms">
        <div className="p-4 md:p-6 max-w-7xl space-y-6">
          <PageHeader
            icon={Plug}
            title="Connected accounts"
            description="Connect the LinkedIn, Rozee.pk and Indeed accounts that hiring and sales post and search with."
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PLATFORMS.map((p) => {
              const isActive = active === p.id;
              return (
                <button
                  key={p.id}
                  disabled={p.comingSoon}
                  onClick={() => !p.comingSoon && setActive(p.id)}
                  className={`text-left p-4 rounded-xl border-2 transition-all ${
                    isActive
                      ? "border-primary bg-primary/5"
                      : "border-base-300 hover:border-base-content/30"
                  } ${p.comingSoon ? "opacity-60 cursor-not-allowed" : ""}`}
                >
                  <div className="flex items-center gap-3 mb-2">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${p.accent}`}>
                      <span className="text-white text-sm font-bold">{p.initials}</span>
                    </div>
                    <div className="font-semibold">{p.label}</div>
                    {isActive && <CheckCircle2 className="h-4 w-4 text-primary ml-auto" />}
                    {p.comingSoon && (
                      <span className="badge badge-ghost badge-sm ml-auto">Coming soon</span>
                    )}
                  </div>
                  <div className="text-xs text-base-content/60">{p.description}</div>
                </button>
              );
            })}
          </div>

          <div className="card bg-base-100 border border-base-300">
            <div className="card-body">
              <div className="flex items-center gap-2 mb-3 pb-3 border-b border-base-300">
                <div className={`w-8 h-8 rounded flex items-center justify-center ${activeMeta?.accent}`}>
                  <span className="text-white text-xs font-bold">{activeMeta?.initials}</span>
                </div>
                <h2 className="text-lg font-semibold">{activeMeta?.label} Accounts</h2>
              </div>
              {active === "linkedin" && <LinkedInAccountsPanel />}
              {active === "rozee" && <RozeeAccountsPanel />}
              {active === "indeed" && (
                <div className="space-y-6">
                  <IndeedAccountsPanel />
                  <div className="space-y-2 text-sm text-base-content/70 border-t border-base-300 pt-4">
                    <p className="font-medium text-base-content">Searching Indeed for leads</p>
                    <p>
                      Job search in Lead Scraper runs from your Raasta server and needs no Indeed account. Your deployment
                      admin enables it the same way as other scraping features.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
    </DashboardShell>
  );
}
