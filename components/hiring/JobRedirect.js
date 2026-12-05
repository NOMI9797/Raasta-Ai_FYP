"use client";

import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { JOBS_PATH, jobHref } from "@/libs/hiring/job-tabs";

export const LAST_JOB_KEY = "hiring:lastJob";

export function rememberJob(id) {
  try {
    window.localStorage.setItem(LAST_JOB_KEY, id);
  } catch {
    /* private mode: just don't remember */
  }
}

function readLastJob() {
  try {
    return window.localStorage.getItem(LAST_JOB_KEY);
  } catch {
    return null;
  }
}

function Redirect({ tab }) {
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let id = null;
      try {
        const res = await fetch("/api/hiring/jobs");
        const list = (await res.json()).jobs || [];
        const last = readLastJob();
        id = (list.find((j) => j.id === last) || list[0])?.id || null;
      } catch {
        id = null;
      }
      if (!cancelled) router.replace(id ? jobHref(id, tab) : JOBS_PATH);
    })();
    return () => {
      cancelled = true;
    };
  }, [router, tab]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-base-100">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );
}

/**
 * An old address that showed every job at once (the Pipeline board): opens that tab of the job used last,
 * else the newest job, else the jobs list.
 */
export default function JobRedirect({ tab }) {
  return (
    <Suspense fallback={null}>
      <Redirect tab={tab} />
    </Suspense>
  );
}
