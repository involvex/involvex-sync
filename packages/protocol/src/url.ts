const ALLOWED_SCHEMES = new Set(["http:", "https:"]);

/**
 * Returns a normalized http(s) URL, or null if the string is not safe to open.
 * Rejects file:, javascript:, intent:, data:, and anything with credentials.
 */
export function parseAllowedUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 8192) return null;

  // Prefer an explicit URL; otherwise look for the first http(s) token.
  const candidate = extractUrlCandidate(trimmed);
  if (!candidate) return null;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }

  if (!ALLOWED_SCHEMES.has(url.protocol)) return null;
  if (url.username || url.password) return null;
  if (!url.hostname) return null;

  // Block localhost / link-local when opening remotely is not relevant;
  // still allow them for LAN testing (user's own machines).
  return url.toString();
}

function extractUrlCandidate(text: string): string | null {
  if (/^https?:\/\//i.test(text)) {
    // Take first line / whitespace-bounded token
    const token = text.split(/\s/)[0];
    return token ?? null;
  }

  const match = text.match(/https?:\/\/[^\s<>"']+/i);
  return match?.[0] ?? null;
}

/** True when the string looks like a shareable link. */
export function looksLikeUrl(text: string): boolean {
  return parseAllowedUrl(text) !== null;
}

/** Cap so a bad peer cannot stuff an unbounded offset onto share_url. */
export const MAX_SHARE_TIMESTAMP_SECONDS = 7 * 24 * 60 * 60;

/**
 * Finite whole seconds in `[0, MAX_SHARE_TIMESTAMP_SECONDS]`, or null.
 * Omitted / undefined is not this function's job — callers treat that as
 * "no timestamp".
 */
export function sanitizeShareTimestampSeconds(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return null;
  }
  const whole = Math.floor(value);
  if (whole > MAX_SHARE_TIMESTAMP_SECONDS) return null;
  return whole;
}

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "youtube-nocookie.com",
]);

const VIMEO_HOSTS = new Set(["vimeo.com", "player.vimeo.com"]);

function bareHostname(hostname: string): string {
  return hostname.replace(/^www\./i, "").toLowerCase();
}

/**
 * Apply an optional playback offset to an already-allowlisted URL.
 * Recognised video hosts get `t=` (YouTube) or `#t=Ns` (Vimeo); every other
 * host is returned unchanged. The result is re-checked with
 * `parseAllowedUrl`; a failed check falls back to the original URL.
 */
export function applyShareTimestamp(
  url: string,
  timestampSeconds?: number,
): string {
  const allowed = parseAllowedUrl(url);
  if (!allowed) return url;
  if (timestampSeconds === undefined) return allowed;
  const ts = sanitizeShareTimestampSeconds(timestampSeconds);
  if (ts == null) return allowed;

  let parsed: URL;
  try {
    parsed = new URL(allowed);
  } catch {
    return allowed;
  }

  const host = bareHostname(parsed.hostname);
  if (YOUTUBE_HOSTS.has(host)) {
    parsed.searchParams.set("t", String(ts));
  } else if (VIMEO_HOSTS.has(host)) {
    parsed.hash = `t=${ts}s`;
  } else {
    return allowed;
  }

  return parseAllowedUrl(parsed.toString()) ?? allowed;
}
