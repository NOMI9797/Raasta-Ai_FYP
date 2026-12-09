"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import NotificationBell from "./NotificationBell";
import { DARK_THEME, LIGHT_THEME, applyTheme, getTheme, onThemeChange, setTheme as saveTheme } from "./theme";
import { breadcrumbFor } from "./nav";
import { Moon, Sun, LogOut, Settings, ChevronRight, ChevronDown, Presentation } from "lucide-react";
import { getPresentation, onPresentationChange, setPresentation } from "./presentation";

function initials(name, email) {
  const src = (name || email || "?").trim();
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] || "?") + (parts[1]?.[0] || "")).toUpperCase();
}

// Breadcrumb on the left (where you are), view controls and account on the right. Setup health shows as a dot on Setup guide in the sidebar.
// The page itself carries the big title, so the bar does not repeat it.
export default function TopBar({ title = "", activeSection = "", crumb = null }) {
  const { data: session, status: sessionStatus } = useSession();
  const pathname = usePathname() || "";
  const [theme, setTheme] = useState(LIGHT_THEME);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [presenting, setPresenting] = useState(false);

  useEffect(() => {
    const currentTheme = getTheme();
    setTheme(currentTheme);
    applyTheme(currentTheme);
    // Stay in sync when the theme is changed in Settings
    return onThemeChange(setTheme);
  }, []);

  useEffect(() => {
    setPresenting(getPresentation());
    return onPresentationChange(setPresenting);
  }, []);

  const toggleTheme = () => {
    saveTheme(theme === DARK_THEME ? LIGHT_THEME : DARK_THEME);
  };

  const handleLogout = () => {
    signOut({ callbackUrl: "/" });
  };

  const modes = Array.isArray(session?.user?.modes) ? session.user.modes : [];

  const { item } = breadcrumbFor(pathname, activeSection);
  // On a page deeper than the nav item (one job, one interview) the item links back to its list
  // and the page adds the record's name (usePageCrumb).
  const deeper = Boolean(item && !(item.matchPaths || [item.href]).includes(pathname));
  // Just the page name (no section such as "Hiring"); a record's name follows it on deeper pages
  const crumbs = [item?.label || title, deeper && crumb].filter(Boolean);
  const roleLabel = session?.user?.role === "admin" ? "Admin" : modes.includes("recruiter") && modes.includes("sales") ? "Hiring & Sales" : modes.includes("recruiter") ? "Hiring" : modes.includes("sales") ? "Sales" : "";
  const iconBtn = "h-9 w-9 inline-flex items-center justify-center rounded-lg text-base-content/70 hover:bg-base-300/70 hover:text-base-content transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";

  return (
    <header className="h-16 shrink-0 bg-[#F7F8FA]/95 [[data-theme=reachly-dark]_&]:bg-base-100/95 backdrop-blur px-4 md:px-6 flex items-center justify-between gap-4 z-40">
      <nav aria-label="Breadcrumb" className="min-w-0 flex items-center gap-3">
        {/* The page's icon tile and its name as a heading, styled like the page headers */}
        {item?.icon && (
          <span className="h-10 w-10 shrink-0 rounded-xl bg-primary/10 text-primary flex items-center justify-center" aria-hidden="true">
            <item.icon className="h-5 w-5" />
          </span>
        )}
        <ol className="flex items-center gap-1.5 text-sm min-w-0">
          {crumbs.map((c, i) => {
            const last = i === crumbs.length - 1;
            const href = deeper && item && c === item.label && !last ? item.href : null;
            return (
              <li key={`${c}-${i}`} className="flex items-center gap-1.5 min-w-0">
                {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-base-content/40 shrink-0" aria-hidden="true" />}
                {href ? (
                  <Link href={href} className="text-base-content/70 hover:text-primary truncate">{c}</Link>
                ) : (
                  <span
                    className={last ? "text-2xl font-bold tracking-tight text-base-content truncate" : "text-base-content/70 truncate"}
                    aria-current={last ? "page" : undefined}
                  >
                    {c}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="flex items-center gap-1">

        <button
          onClick={() => setPresentation(!presenting)}
          className={presenting ? `${iconBtn} bg-primary text-primary-content hover:bg-primary hover:text-primary-content` : iconBtn}
          aria-pressed={presenting}
          aria-label={presenting ? "Turn off presentation mode" : "Turn on presentation mode (bigger text for a projector)"}
          title={presenting ? "Presentation mode on" : "Presentation mode: bigger text for a projector"}
        >
          <Presentation className="h-4 w-4" />
        </button>

        <button
          onClick={toggleTheme}
          className={iconBtn}
          aria-label={theme === DARK_THEME ? "Switch to light theme" : "Switch to dark theme"}
          title={theme === DARK_THEME ? "Light theme" : "Dark theme"}
        >
          {theme !== DARK_THEME ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </button>

        <NotificationBell />

        <span className="mx-2 h-6 w-px bg-base-300" aria-hidden="true" />

        <div className="relative">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 hover:bg-base-300/70 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            aria-label="Account menu"
            aria-haspopup="menu"
            aria-expanded={showUserMenu}
          >
            {sessionStatus === "loading" ? (
              <span className="block w-8 h-8 rounded-full bg-base-300/60 animate-pulse" />
            ) : session?.user?.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={session.user.image} alt="" className="w-8 h-8 rounded-full" />
            ) : (
              <span className="w-8 h-8 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center">
                {initials(session?.user?.name, session?.user?.email)}
              </span>
            )}
            {session?.user && (
              <span className="hidden lg:flex flex-col items-start leading-tight text-left max-w-[10rem]">
                <span className="text-sm font-semibold text-base-content truncate max-w-full">{session.user.name || session.user.email}</span>
                {roleLabel && <span className="text-xs text-base-content/60">{roleLabel}</span>}
              </span>
            )}
            <ChevronDown className="hidden lg:block h-4 w-4 text-base-content/50" aria-hidden="true" />
          </button>

          {showUserMenu && (
            <div
              className="absolute right-0 mt-2 w-56 bg-base-100 border border-base-300 rounded-xl shadow-lg z-50 overflow-hidden"
              role="menu"
              onKeyDown={(e) => e.key === "Escape" && setShowUserMenu(false)}
            >
              <div className="px-4 py-3 border-b border-base-300">
                <div className="text-sm font-semibold text-base-content truncate">{session?.user?.name || "Your account"}</div>
                <div className="text-xs text-base-content/60 truncate">{session?.user?.email}</div>
              </div>
              <div className="py-1">
                <Link
                  href="/dashboard/settings"
                  role="menuitem"
                  onClick={() => setShowUserMenu(false)}
                  className="w-full px-4 py-2 text-left text-sm hover:bg-base-200 flex items-center gap-2"
                >
                  <Settings className="h-4 w-4" />
                  Settings
                </Link>
                <button
                  role="menuitem"
                  onClick={handleLogout}
                  className="w-full px-4 py-2 text-left text-sm hover:bg-base-200 flex items-center gap-2 text-error"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {showUserMenu && <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />}
    </header>
  );
}
