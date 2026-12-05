"use client";

import { useEffect } from "react";

const CHANGES = ["POST", "PUT", "PATCH", "DELETE"];
const SOON_MS = 400;
const LATER_MS = 8000; // work that carries on after the request (research, writing) has usually moved by then

function requestInfo(input, init) {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url || "";
  const method = String(init?.method || (typeof input === "object" && input?.method) || "GET").toUpperCase();
  let path = url;
  try {
    path = new URL(url, window.location.origin).pathname;
  } catch {
    // keep the raw url
  }
  return { method, path };
}

/**
 * Keeps a page's summary in step with the work done on it. Every step tab saves its own changes
 * (research, writing, approving, sending, answering); rather than wire each one to the header, this
 * notices any change saved to the app's API while the page is open and calls `onChange` soon after,
 * then once more a little later. Reads (GET) and sign-in requests are ignored.
 */
export default function useRefreshAfterChanges(onChange) {
  useEffect(() => {
    if (typeof window === "undefined" || !onChange) return undefined;
    const original = window.fetch;
    let soon = null;
    let later = null;

    const watched = async (input, init) => {
      const res = await original(input, init);
      const { method, path } = requestInfo(input, init);
      if (res.ok && CHANGES.includes(method) && path.startsWith("/api/") && !path.startsWith("/api/auth")) {
        // several saves in a row: read once soon after the last, and once more later
        clearTimeout(soon);
        clearTimeout(later);
        soon = setTimeout(onChange, SOON_MS);
        later = setTimeout(onChange, LATER_MS);
      }
      return res;
    };

    window.fetch = watched;
    return () => {
      clearTimeout(soon);
      clearTimeout(later);
      if (window.fetch === watched) window.fetch = original;
    };
  }, [onChange]);
}
