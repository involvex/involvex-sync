import {
  parseAllowedUrl,
  sanitizeShareTimestampSeconds,
} from "@involvex/protocol";

export type ShareControlRequest = {
  url: string;
  timestampSeconds?: number;
};

/**
 * Loopback `/v1/share` body: a plain URL, or JSON
 * `{ url, timestampSeconds? }` from `isync share --at`.
 */
export function parseShareControlPayload(
  raw: string,
): ShareControlRequest | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as {
        url?: unknown;
        timestampSeconds?: unknown;
      };
      if (typeof parsed.url !== "string") return null;
      const url = parseAllowedUrl(parsed.url);
      if (!url) return null;
      if (parsed.timestampSeconds === undefined) return { url };
      const ts = sanitizeShareTimestampSeconds(parsed.timestampSeconds);
      if (ts == null) return null;
      return { url, timestampSeconds: ts };
    } catch {
      return null;
    }
  }

  const url = parseAllowedUrl(trimmed);
  return url ? { url } : null;
}
