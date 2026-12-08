"use client";

import { useState } from "react";
import Sidebar from "./Sidebar";
import TopBar from "./TopBar";
import { useSidebar } from "./SidebarContext";
import { PageCrumbsContext } from "./PageCrumbs";

// Sidebar + top bar + scrolling content area used by every dashboard page
export default function DashboardShell({ title, activeSection, crumb: crumbProp = null, children }) {
  const { collapsed, toggle } = useSidebar();
  const [crumb, setCrumb] = useState(null); // the open record's name, set by the page (usePageCrumb)

  return (
    <PageCrumbsContext.Provider value={setCrumb}>
      <div className="h-screen bg-base-100 flex overflow-hidden">
        <Sidebar collapsed={collapsed} onToggle={toggle} activeSection={activeSection} />
        <div
          className={`flex-1 min-w-0 transition-[margin] duration-200 ${
            collapsed ? "ml-16" : "ml-16 md:ml-64"
          } flex flex-col h-full overflow-hidden`}
        >
          <TopBar title={title} activeSection={activeSection} crumb={crumbProp || crumb} />
          <main className="flex-1 overflow-auto bg-base-100">{children}</main>
        </div>
      </div>
    </PageCrumbsContext.Provider>
  );
}
