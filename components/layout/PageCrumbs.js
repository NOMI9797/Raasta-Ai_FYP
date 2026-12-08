"use client";

import { createContext, useContext, useEffect } from "react";

// Lets a page deeper than its nav item (one job, one campaign, one interview) put its own name
// in the top bar breadcrumb: "Hiring › Jobs › Senior React Developer". One breadcrumb, in one place.
export const PageCrumbsContext = createContext(null);

/** Call from inside a dashboard page with the record's name; cleared when the page unmounts. */
export function usePageCrumb(label) {
  const set = useContext(PageCrumbsContext);
  useEffect(() => {
    if (!set) return undefined;
    set(label || null);
    return () => set(null);
  }, [set, label]);
}
