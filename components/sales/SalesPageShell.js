"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";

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
 * `bare`: the dashboard layout of the hiring screens instead: full width, the title only in the top bar.
 */
export default function SalesPageShell({ title, summary, icon: Icon, activeSection, actions, wide = false, bare = false, children }) {
  const { ready } = useSalesAccess();
  return (
    <DashboardShell title={title} activeSection={activeSection}>
      <div className={`space-y-6 p-4 md:p-6 ${bare ? "w-full" : wide ? "" : "max-w-7xl"}`}>
        {!bare && <PageHeader icon={Icon} title={title} description={summary} actions={actions} />}
        {ready ? children : <PageSpinner />}
      </div>
    </DashboardShell>
  );
}
