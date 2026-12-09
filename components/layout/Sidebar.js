"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useSystemStatus } from "@/components/system/useSystem";
import Logo, { LogoMark } from "@/components/brand/Logo";
import { isItemActive, visibleSections } from "./nav";

export default function Sidebar({ collapsed, onToggle, activeSection = "" }) {
  const pathname = usePathname() || "";
  const { data: session, status: sessionStatus } = useSession();
  const role = session?.user?.role ?? "sales_operator";
  const modes = useMemo(() => (Array.isArray(session?.user?.modes) ? session.user.modes : []), [session]);
  const isAdmin = role === "admin";

  // A coloured dot on "Setup guide" when a hiring program is off or Redis / the database is down
  const showHiring = isAdmin || modes.includes("recruiter");
  const system = useSystemStatus({ enabled: showHiring, interval: 20000 });
  const systemOverall = system.data?.status?.overall;
  const systemDot = systemOverall === "blocked" ? "bg-error" : systemOverall === "degraded" ? "bg-warning" : null;

  const sections = useMemo(() => visibleSections({ role, modes, isAdmin }), [role, modes, isAdmin]);

  // On phones the expanded sidebar floats over the page: close it after navigating
  const closeOnMobile = () => {
    if (!collapsed && window.matchMedia("(max-width: 767px)").matches) onToggle?.();
  };

  return (
    <>
      {!collapsed && (
        <div className="fixed inset-0 bg-black/30 z-40 md:hidden" onClick={onToggle} aria-hidden="true" />
      )}
      <aside
        className={`bg-base-200 border-r border-base-300 transition-[width] duration-200 flex flex-col fixed left-0 top-0 h-screen z-50 ${
          collapsed ? "w-16" : "w-64"
        }`}
      >
        {/* Brand */}
        <div className={`h-16 flex items-center border-b border-base-300 ${collapsed ? "justify-center" : "justify-between px-4"}`}>
          {collapsed ? (
            <Link href="/dashboard/home" aria-label="Raasta-AI home">
              <LogoMark size={30} />
            </Link>
          ) : (
            <>
              <Link href="/dashboard/home" aria-label="Raasta-AI home" className="rounded-lg focus-visible:outline-primary">
                <Logo size={30} />
              </Link>
              <button
                onClick={onToggle}
                className="btn btn-ghost btn-sm btn-square text-base-content/60"
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto min-h-0 px-2 py-3" aria-label="Main">
          {/* Until the session is known, quiet placeholders instead of a half menu that then jumps */}
          {sessionStatus === "loading" && (
            <div className="space-y-2 px-1" aria-hidden="true">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className={`h-8 rounded-lg bg-base-300/50 animate-pulse ${collapsed ? "mx-auto w-8" : ""}`} />
              ))}
            </div>
          )}
          {sessionStatus !== "loading" && sections.map((section, idx) => (
            <div key={section.key} className={idx > 0 ? "mt-4" : ""}>
              {section.label &&
                (collapsed ? (
                  <div className="mx-3 mb-2 border-t border-base-300" aria-hidden="true" />
                ) : (
                  <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-base-content/60">
                    {section.label}
                  </div>
                ))}
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = isItemActive(item, pathname, activeSection);
                  const dot = item.key === "setup" ? systemDot : null;
                  return (
                    <li key={item.key}>
                      <Link
                        href={item.href}
                        aria-label={collapsed ? item.label : undefined}
                        aria-current={active ? "page" : undefined}
                        title={collapsed ? item.label : undefined}
                        onClick={closeOnMobile}
                        className={`relative flex items-center gap-3 rounded-lg h-9 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                          collapsed ? "justify-center px-0" : "px-3"
                        } ${
                          active
                            ? "bg-base-100 text-primary font-semibold shadow-sm ring-1 ring-base-300"
                            : "text-base-content/75 hover:bg-base-300/60 hover:text-base-content"
                        }`}
                      >
                        <Icon className={`h-[18px] w-[18px] flex-shrink-0 ${active ? "text-primary" : ""}`} aria-hidden="true" />
                        {!collapsed && <span className="truncate flex-1">{item.label}</span>}
                        {dot && (
                          <span
                            className={`h-2 w-2 rounded-full ${dot} ${collapsed ? "absolute top-1.5 right-3" : ""}`}
                            role="img"
                            aria-label="A program needs attention"
                          />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className={`border-t border-base-300 p-2 ${collapsed ? "flex justify-center" : ""}`}>
          {collapsed ? (
            <button
              onClick={onToggle}
              className="btn btn-ghost btn-sm btn-square text-base-content/60"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          ) : (
            <p className="px-3 py-1.5 text-xs text-base-content/60">Hiring &amp; client acquisition, with AI</p>
          )}
        </div>
      </aside>
    </>
  );
}
