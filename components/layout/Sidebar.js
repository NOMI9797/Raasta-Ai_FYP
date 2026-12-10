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
        className={`bg-sidebar border-r border-sidebar-border transition-[width] duration-200 flex flex-col fixed left-0 top-0 h-screen z-50 ${
          collapsed ? "w-[72px]" : "w-[256px]"
        }`}
      >
        {/* Brand */}
        <div className={`h-16 flex items-center border-b border-sidebar-border ${collapsed ? "justify-center" : "justify-between px-5"}`}>
          {collapsed ? (
            // Collapsed: the logo opens the sidebar again (Home stays in the menu below)
            <button
              type="button"
              onClick={onToggle}
              className="rounded-lg transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-300"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <LogoMark size={30} />
            </button>
          ) : (
            <>
              <Link href="/dashboard/home" aria-label="Raasta-AI home" className="rounded-lg focus-visible:outline-indigo-300">
                <Logo size={30} onDark />
              </Link>
              <button
                onClick={onToggle}
                className="h-9 w-9 inline-flex items-center justify-center rounded-[10px] text-sidebar-icon hover:bg-sidebar-hover hover:text-sidebar-text transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-300"
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
              >
                <PanelLeftClose className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto min-h-0 px-3 py-4" aria-label="Main">
          {/* Until the session is known, quiet placeholders instead of a half menu that then jumps */}
          {sessionStatus === "loading" && (
            <div className="space-y-1" aria-hidden="true">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className={`h-11 rounded-[10px] bg-sidebar-hover animate-pulse ${collapsed ? "mx-auto w-11" : ""}`} />
              ))}
            </div>
          )}
          {sessionStatus !== "loading" && sections.map((section, idx) => (
            <div key={section.key} className={idx > 0 ? "mt-6" : ""}>
              {section.label &&
                (collapsed ? (
                  <div className="mx-2 mb-3 border-t border-sidebar-border" aria-hidden="true" />
                ) : (
                  <div className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-sidebar-muted">
                    {section.label}
                  </div>
                ))}
              <ul className="space-y-1">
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
                        className={`group relative flex items-center gap-3 rounded-[10px] h-11 text-base transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-300 ${
                          collapsed ? "justify-center px-0" : "px-3.5"
                        } ${
                          active
                            ? "bg-sidebar-active-bg text-white font-semibold"
                            : "text-sidebar-text font-medium hover:bg-sidebar-hover hover:text-white"
                        }`}
                      >
                        {active && <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-indigo-400" aria-hidden="true" />}
                        <Icon className={`h-5 w-5 flex-shrink-0 ${active ? "text-sidebar-active" : "text-sidebar-icon group-hover:text-sidebar-text"}`} aria-hidden="true" />
                        {!collapsed && <span className="truncate flex-1">{item.label}</span>}
                        {dot && (
                          <span
                            className={`h-2 w-2 rounded-full ${dot} ${collapsed ? "absolute top-2 right-2.5" : ""}`}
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
        <div className={`border-t border-sidebar-border px-3 py-3 ${collapsed ? "flex justify-center" : ""}`}>
          {collapsed ? (
            <button
              onClick={onToggle}
              className="h-11 w-11 inline-flex items-center justify-center rounded-[10px] text-sidebar-icon hover:bg-sidebar-hover hover:text-sidebar-text transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-300"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <PanelLeftOpen className="h-5 w-5" />
            </button>
          ) : (
            <p className="px-3 py-1.5 text-[13px] text-sidebar-muted">Hiring &amp; client acquisition, with AI</p>
          )}
        </div>
      </aside>
    </>
  );
}
