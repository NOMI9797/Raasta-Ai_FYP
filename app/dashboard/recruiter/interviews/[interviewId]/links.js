// Recording links on the interview page are signed and last 15 minutes (docs/ai-hiring/21 §8).

export const LINKS_FRESH_MS = 10 * 60 * 1000;

// A refresh signs new recording links, which would restart a video someone is watching.
// Keep the links we already have until they are about to expire.
// Used as the cache's structuralSharing, so it runs on every refresh (docs/ai-hiring/21 §8).
export function keepRecordingLinks(previous, next) {
  if (!next?.recording) return next;
  const recording = { ...next.recording, linksAt: Date.now() };
  const prev = previous?.recording;
  if (prev && !next.recording.deleted && prev.linksAt && Date.now() - prev.linksAt < LINKS_FRESH_MS) {
    if (prev.audioUrl && recording.audioUrl) recording.audioUrl = prev.audioUrl;
    if (prev.videoUrl && recording.videoUrl) recording.videoUrl = prev.videoUrl;
    recording.linksAt = prev.linksAt;
  }
  return { ...next, recording };
}

// Cached links older than LINKS_FRESH_MS may have expired: hide them while new ones are fetched.
export function withoutOldLinks(detail, fetching) {
  const rec = detail?.recording;
  if (!rec || !fetching || !rec.linksAt || Date.now() - rec.linksAt < LINKS_FRESH_MS || !(rec.audioUrl || rec.videoUrl)) return detail;
  return { ...detail, recording: { ...rec, audioUrl: null, videoUrl: null, refreshingLinks: true } };
}
