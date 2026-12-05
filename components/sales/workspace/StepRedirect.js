"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { CAMPAIGNS_PATH, campaignHref } from "@/libs/sales/stages";

export const LAST_CAMPAIGN_KEY = "sales:lastCampaign";

export function rememberCampaign(id) {
  try {
    window.localStorage.setItem(LAST_CAMPAIGN_KEY, id);
  } catch {
    /* private mode: just don't remember */
  }
}

function readLastCampaign() {
  try {
    return window.localStorage.getItem(LAST_CAMPAIGN_KEY);
  } catch {
    return null;
  }
}

function Redirect({ tab }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const extra = Object.fromEntries([...searchParams.entries()].filter(([k]) => k !== "campaign"));
      let id = searchParams.get("campaign");
      if (!id) {
        try {
          const res = await fetch("/api/campaigns");
          const list = (await res.json()).campaigns || [];
          const last = readLastCampaign();
          id = (list.find((c) => c.id === last) || list[0])?.id || null;
        } catch {
          id = null;
        }
      }
      if (!cancelled) router.replace(id ? campaignHref(id, tab, extra) : CAMPAIGNS_PATH);
    })();
    return () => {
      cancelled = true;
    };
  }, [router, searchParams, tab]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-base-100">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );
}

/**
 * The old address of a step (/dashboard/sales/research?campaign=…): opens that tab of the campaign's
 * workspace. Without a campaign it uses the last one opened, else the newest, else the campaigns list.
 */
export default function StepRedirect({ tab }) {
  return (
    <Suspense fallback={null}>
      <Redirect tab={tab} />
    </Suspense>
  );
}
