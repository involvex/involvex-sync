/** Loopback only. A non-loopback override is ignored so the CLI cannot be
 * pointed at a remote control API. */
export function resolveControlUrl(raw: string | undefined): string {
  const fallback = "http://127.0.0.1:17392";
  const value = raw?.trim();
  if (!value) return fallback;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:") return fallback;
    if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
      return fallback;
    }
    return `${url.protocol}//${url.host}`;
  } catch {
    return fallback;
  }
}
