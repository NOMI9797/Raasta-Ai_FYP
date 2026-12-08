import {
  Home,
  Briefcase,
  Users,
  Target,
  Plug,
  Shield,
  Settings,
  BarChart3,
  Gavel,
  Video,
  BookOpen,
  MessagesSquare,
  CalendarCheck,
  Hand,
  Activity,
} from "lucide-react";

/**
 * The dashboard's navigation, in three flat sections so every screen is one click away.
 * Hiring and Sales each start with their pipeline (Jobs, Campaigns): a job or a campaign holds its steps as tabs.
 * The pages after it cover every job or campaign at once.
 * `activeKeys` lists the activeSection values that light an item up (pages pass activeSection to the shell).
 */
export const NAV_SECTIONS = [
  {
    key: "overview",
    items: [{ key: "home", label: "Home", href: "/dashboard/home", icon: Home }],
  },
  {
    key: "hiring",
    label: "Hiring",
    requireMode: "recruiter",
    items: [
      { key: "recruiter-jobs", label: "Jobs", href: "/dashboard/recruiter/jobs", icon: Briefcase },
      { key: "recruiter-candidates", label: "Candidates", href: "/dashboard/recruiter/candidates", icon: Users },
      { key: "recruiter-interviews", label: "Interviews", href: "/dashboard/recruiter/interviews", icon: Video },
      { key: "recruiter-decisions", label: "Decisions", href: "/dashboard/recruiter/decisions", icon: Gavel },
    ],
  },
  {
    key: "sales",
    label: "Sales",
    requireMode: "sales",
    items: [
      { key: "sales-campaigns", label: "Campaigns", href: "/dashboard/sales/campaigns", icon: Target },
      { key: "sales-inbox", label: "Inbox", href: "/dashboard/sales/conversations", icon: MessagesSquare },
      { key: "sales-meetings", label: "Meetings", href: "/dashboard/sales/meetings", icon: CalendarCheck },
      { key: "sales-approvals", label: "Approvals", href: "/dashboard/sales/approvals", icon: Hand },
      { key: "sales-knowledge", label: "Knowledge base", href: "/dashboard/sales/knowledge", icon: BookOpen },
    ],
  },
  {
    key: "workspace",
    label: "Workspace",
    items: [
      { key: "platforms", label: "Connected accounts", href: "/dashboard/platforms", icon: Plug },
      { key: "analytics", label: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
      // One entry for both setup guides: hiring users land on the programs page, sales-only users on the sales checklist.
      // The two pages link to each other.
      {
        key: "setup",
        label: "Setup guide",
        href: "/dashboard/recruiter/setup",
        salesHref: "/dashboard/sales/setup",
        icon: Activity,
        activeKeys: ["recruiter-setup", "sales-setup"],
        matchPaths: ["/dashboard/recruiter/setup", "/dashboard/sales/setup"],
      },
      { key: "settings", label: "Settings", href: "/dashboard/settings", icon: Settings },
      { key: "admin", label: "Admin", href: "/dashboard/admin", icon: Shield, requireRole: "admin" },
    ],
  },
];

export function isItemActive(item, pathname, activeSection) {
  if (activeSection && (activeSection === item.key || item.activeKeys?.includes(activeSection))) return true;
  const paths = item.matchPaths || [item.href];
  return paths.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

/** The sections and items this person can see (admins see everything). */
export function visibleSections({ role, modes, isAdmin }) {
  const hasHiring = isAdmin || modes.includes("recruiter");
  return NAV_SECTIONS.filter((s) => !s.requireMode || isAdmin || modes.includes(s.requireMode))
    .map((s) => ({
      ...s,
      items: s.items
        .filter((i) => !i.requireRole || i.requireRole === role)
        .map((i) => (i.salesHref && !hasHiring ? { ...i, href: i.salesHref } : i)),
    }))
    .filter((s) => s.items.length > 0);
}

/** Where a screen sits, for the top bar: ["Hiring", "Jobs"]. */
export function breadcrumbFor(pathname, activeSection) {
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      if (isItemActive(item, pathname || "", activeSection)) {
        return { section: section.label || null, item };
      }
    }
  }
  return { section: null, item: null };
}
