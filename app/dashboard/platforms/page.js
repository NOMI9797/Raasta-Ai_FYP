"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import DashboardShell from "@/components/layout/DashboardShell";
import RozeeAccountsPanel from "@/app/dashboard/accounts/components/RozeeAccountsPanel";
import IndeedAccountsPanel from "@/app/dashboard/accounts/components/IndeedAccountsPanel";
import LinkedInAccountsPanel from "./components/LinkedInAccountsPanel";
import { PLATFORM_LIST } from "@/libs/platforms/meta";
import { PlatformMark } from "@/app/dashboard/accounts/components/AccountsFrame";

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

  return (
    <DashboardShell title="Connected accounts" activeSection="platforms">
      <div className="w-full space-y-5 p-4 md:p-6">
        {/* One platform at a time, picked from a segmented switch (the platform's description shows on hover) */}
        <div className="inline-flex flex-wrap gap-1 rounded-xl border border-base-300 bg-base-200/60 p-1 [[data-theme=reachly-dark]_&]:bg-base-300/30" role="tablist" aria-label="Platform">
          {PLATFORMS.map((p) => {
            const isActive = active === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                disabled={p.comingSoon}
                title={p.description}
                onClick={() => !p.comingSoon && setActive(p.id)}
                className={`flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors ${
                  isActive ? "bg-base-100 text-base-content shadow-sm [[data-theme=reachly-dark]_&]:bg-base-200" : "text-base-content/60 hover:text-base-content"
                } ${p.comingSoon ? "cursor-not-allowed opacity-60" : ""}`}
              >
                <PlatformMark id={p.id} size="h-6 w-6 text-[10px]" />
                {p.label}
                {p.comingSoon && <span className="rounded-full bg-base-200 px-2 py-0.5 text-[11px] font-semibold text-base-content/60">Coming soon</span>}
              </button>
            );
          })}
        </div>

        {active === "linkedin" && <LinkedInAccountsPanel />}
        {active === "rozee" && <RozeeAccountsPanel />}
        {active === "indeed" && <IndeedAccountsPanel />}
      </div>
    </DashboardShell>
  );
}
