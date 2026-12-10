// How a candidate's source reads in the UI: "Apply form", "LinkedIn", "Rozee.pk", "Indeed" (never the raw key)
const SOURCES = { apply_form: "Apply form", direct: "Apply form", linkedin: "LinkedIn", rozee: "Rozee.pk", indeed: "Indeed", manual: "Added by hand", email: "Email", talent_pool: "Talent pool" };

export function sourceLabel(source) {
  const key = source || "linkedin";
  return SOURCES[key] || String(key).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}
