"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { Briefcase, Target } from "lucide-react";

// "Setup guide" is one entry in the sidebar. People who use both hiring and sales switch between the two guides here.
export default function SetupSwitch({ current }) {
  const { data: session } = useSession();
  const modes = Array.isArray(session?.user?.modes) ? session.user.modes : [];
  const isAdmin = session?.user?.role === "admin";
  const hiring = isAdmin || modes.includes("recruiter");
  const sales = isAdmin || modes.includes("sales");
  if (!hiring || !sales) return null;

  const tabs = [
    { id: "hiring", label: "Hiring programs", href: "/dashboard/recruiter/setup", icon: Briefcase },
    { id: "sales", label: "Sales checklist", href: "/dashboard/sales/setup", icon: Target },
  ];
  return (
    <nav aria-label="Setup guides" className="inline-flex rounded-xl border border-base-300 bg-base-200/60 p-1 [[data-theme=reachly-dark]_&]:bg-base-300/30">
      {tabs.map(({ id, label, href, icon: Icon }) => (
        <Link
          key={id}
          href={href}
          aria-current={current === id ? "page" : undefined}
          className={`inline-flex h-8 items-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition-colors ${
            current === id ? "bg-base-100 text-primary shadow-sm [[data-theme=reachly-dark]_&]:bg-base-200" : "text-base-content/60 hover:text-base-content"
          }`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" /> {label}
        </Link>
      ))}
    </nav>
  );
}
