"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";

/** True once the signed-in user may use the recruiter pages (admins, or users with the recruiter mode). */
export default function useRecruiterAccess() {
  const { data: session, status } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (status === "loading") return;
    if (!session) {
      router.push("/");
      return;
    }
    const modes = Array.isArray(session.user?.modes) ? session.user.modes : [];
    if (session.user?.role !== "admin" && !modes.includes("recruiter")) router.replace("/dashboard/home");
  }, [session, status, router]);
  return { ready: status === "authenticated" && Boolean(session), session };
}
