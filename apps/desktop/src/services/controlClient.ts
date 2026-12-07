/** Loopback control API (same host/port as `isync`). */
export const CONTROL_BASE = "http://127.0.0.1:17392";

export async function postControl(
  path: string,
  body: string,
): Promise<{ ok: boolean; status: number; text: string }> {
  try {
    const res = await fetch(`${CONTROL_BASE}${path}`, {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body,
    });
    const text = await res.text();
    return { ok: res.status < 400, status: res.status, text };
  } catch (e) {
    return { ok: false, status: 0, text: String(e) };
  }
}
