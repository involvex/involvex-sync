import { describe, expect, test } from "bun:test";
import {
  MAX_TERMINAL_DATA_BYTES,
  decryptFrame,
  encryptFrame,
  fromBase64,
  generateDeviceKeys,
  parseFrame,
  serializeFrame,
  terminalCloseBody,
  terminalDataBody,
  terminalOpenBody,
  terminalResizeBody,
  toBase64,
} from "./index";

function roundtrip(
  body: NonNullable<ReturnType<typeof terminalOpenBody>>,
  a: ReturnType<typeof generateDeviceKeys>,
  b: ReturnType<typeof generateDeviceKeys>,
) {
  const frame = encryptFrame(body, a, {
    deviceId: b.deviceId,
    ed25519PublicKey: b.ed25519.publicKey,
    x25519PublicKey: b.x25519.publicKey,
  });
  const parsed = parseFrame(serializeFrame(frame));
  expect(parsed).not.toBeNull();
  const opened = decryptFrame(parsed!, b, {
    deviceId: a.deviceId,
    ed25519PublicKey: a.ed25519.publicKey,
    x25519PublicKey: a.x25519.publicKey,
  });
  expect(opened.ok).toBe(true);
  if (!opened.ok) return null;
  return opened.body.payload;
}

describe("terminal_*", () => {
  test("roundtrip open, data, resize, close", () => {
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    const sessionId = "abcd1234efgh5678";
    const open = terminalOpenBody(
      a.deviceId,
      { sessionId, cols: 80, rows: 24 },
      b.deviceId,
    );
    expect(open).not.toBeNull();
    expect(roundtrip(open!, a, b)?.type).toBe("terminal_open");

    const payload = toBase64(new TextEncoder().encode("echo hi\n"));
    const data = terminalDataBody(
      a.deviceId,
      { sessionId, data: payload },
      b.deviceId,
    );
    expect(data).not.toBeNull();
    const opened = roundtrip(data!, a, b);
    expect(opened?.type).toBe("terminal_data");
    if (opened?.type === "terminal_data") {
      expect(new TextDecoder().decode(fromBase64(opened.data))).toBe(
        "echo hi\n",
      );
    }

    const resize = terminalResizeBody(
      a.deviceId,
      { sessionId, cols: 120, rows: 40 },
      b.deviceId,
    );
    expect(resize?.payload).toEqual({
      type: "terminal_resize",
      sessionId,
      cols: 120,
      rows: 40,
    });

    const close = terminalCloseBody(
      b.deviceId,
      { sessionId, reason: "shell exited" },
      a.deviceId,
    );
    expect(close?.payload).toEqual({
      type: "terminal_close",
      sessionId,
      reason: "shell exited",
    });
  });

  test("rejects short session id, bad dims, oversized data", () => {
    expect(
      terminalOpenBody("pc", { sessionId: "short", cols: 80, rows: 24 }),
    ).toBeNull();
    expect(
      terminalOpenBody("pc", {
        sessionId: "abcd1234",
        cols: 0,
        rows: 24,
      }),
    ).toBeNull();
    expect(
      terminalOpenBody("pc", {
        sessionId: "abcd1234",
        cols: 1001,
        rows: 24,
      }),
    ).toBeNull();
    expect(
      terminalOpenBody("pc", {
        sessionId: "abcd1234",
        cols: 1.5,
        rows: 24,
      }),
    ).toBeNull();
    expect(
      terminalResizeBody("pc", {
        sessionId: "abcd1234",
        cols: 80,
        rows: 0,
      }),
    ).toBeNull();
    const over = toBase64(new Uint8Array(MAX_TERMINAL_DATA_BYTES + 1));
    expect(
      terminalDataBody("pc", { sessionId: "abcd1234", data: over }),
    ).toBeNull();
    expect(terminalCloseBody("pc", { sessionId: "" })).toBeNull();
  });
});
