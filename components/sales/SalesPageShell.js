"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";

/** True once the signed-in user may use the sales pages (admins, or users with the sales mode). */
export function useSalesAccess() {
  const { data: session, status } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (status === "loading") return;
    if (!session) {
      router.push("/signin");
      return;
    }
    const modes = Array.isArray(session.user?.modes) ? session.user.modes : [];
    if (session.user?.role !== "admin" && !modes.includes("sales")) router.replace("/dashboard/home");
  }, [session, status, router]);
  return { ready: status === "authenticated" && Boolean(session), session };
}

export function PageSpinner() {
  return (
    <div className="flex justify-center py-20">
      <Loader2 className="h-7 w-7 animate-spin text-primary" />
    </div>
  );
}

/**
 * Layout for a sales page that is not inside one campaign (campaigns list, inbox, meetings, approvals).
 * `title` and `summary` head the page; `actions` sit on the right of the heading.
 */
export default function SalesPageShell({ title, summary, icon: Icon, activeSection, actions, wide = false, children }) {
  const { ready } = useSalesAccess();
  return (
    <DashboardShell title={title} activeSection={activeSection}>
      <div className={`space-y-5 p-4 md:p-6 ${wide ? "" : "max-w-7xl"}`}>
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex max-w-2xl items-center gap-3">
            {Icon && (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon className="h-6 w-6" />
              </span>
            )}
            <div>
              <h1 className="text-2xl font-bold leading-tight">{title}</h1>
              {summary && <p className="mt-0.5 text-sm text-base-content/65">{summary}</p>}
            </div>
          </div>
          {actions}
        </header>
        {ready ? children : <PageSpinner />}
      </div>
    </DashboardShell>
  );
}
