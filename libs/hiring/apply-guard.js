// Checks for the public apply form (app/api/hiring/apply/[jobId]): where the applicant came from,
// a per-address limit on applications, and length caps on the free-text fields.
// Relative imports only.

// Where an application came from: the job post's apply link carries ?src=<platform>
export const APPLY_SOURCES = ["linkedin", "rozee", "indeed", "direct"];
// Applications from one address per hour (all jobs together). Generous for a shared office address,
// low enough that nobody can flood the resume storage or the AI screening.
export const APPLY_RATE_LIMIT = { limit: 10, windowSec: 60 * 60 };
export const FIELD_LIMITS = { name: 120, email: 254, linkedinUrl: 300, coverNote: 4000 };

/** One of APPLY_SOURCES; anything else (missing, made up) counts as a direct application. */
export function applySource(value) {
  const source = String(value || "").trim().toLowerCase();
  return APPLY_SOURCES.includes(source) ? source : "direct";
}

/**
 * The applicant's address. Behind Cloudflare (the tunnel) the real one is in cf-connecting-ip;
 * behind another proxy it is the first entry of x-forwarded-for.
 */
export function clientAddress(headers) {
  const get = (name) => String(headers?.get?.(name) || "").trim();
  return get("cf-connecting-ip") || get("x-forwarded-for").split(",")[0].trim() || get("x-real-ip") || "unknown";
}

export function applyRateKey(address) {
  return `rl:apply:${address}`;
}

/**
 * The form's text fields, trimmed. Returns { fields } or { error } when one is longer than its cap
 * (a real person never writes a 120-character name; a script might).
 */
export function readApplyFields(formData) {
  const text = (name) => formData.get(name)?.toString().trim() || "";
  const fields = {
    name: text("name"),
    email: text("email").toLowerCase(),
    linkedinUrl: text("linkedinUrl") || null,
    coverNote: text("coverNote") || null,
    source: applySource(text("source")),
  };
  const labels = { name: "Name", email: "Email", linkedinUrl: "LinkedIn URL", coverNote: "Cover note" };
  for (const [name, max] of Object.entries(FIELD_LIMITS)) {
    if (fields[name] && fields[name].length > max) return { error: `${labels[name]} must be ${max} characters or fewer` };
  }
  return { fields };
}
