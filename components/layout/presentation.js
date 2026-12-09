// Presentation mode for projectors: bigger text and stronger contrast (app/globals.css).
// Stored in localStorage like the theme; app/layout.js applies it before the first paint.
const STORAGE_KEY = "presentation";
const EVENT = "raasta:presentation";

export function getPresentation() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

export function setPresentation(on) {
  try {
    localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    // storage blocked: still apply for this page view
  }
  document.documentElement.setAttribute("data-present", on ? "on" : "off");
  window.dispatchEvent(new CustomEvent(EVENT, { detail: on }));
}

export function onPresentationChange(callback) {
  const handler = (e) => callback(e.detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}

// Runs inline in <head> so the page never flashes at the small size
export const PRESENTATION_BOOT_SCRIPT =
  'try{document.documentElement.setAttribute("data-present",localStorage.getItem("presentation")==="on"?"on":"off")}catch(e){}';
