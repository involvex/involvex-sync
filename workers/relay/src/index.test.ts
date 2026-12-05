import { describe, expect, test } from "bun:test";
import {
  RELAY_LIVE_MAX_CHARS,
  RELAY_QUEUE_MAX_CHARS,
  buildRelayHello,
  encryptFrame,
  fileChunkBody,
  generateDeviceKeys,
  serializeFrame,
  toBase64,
  FILE_CHUNK_BYTES,
} from "@involvex/protocol";
import {
  decideRestoredSocket,
  guessSelfId,
  normalizePairId,
  resolveDeviceId,
  sanitizeId,
} from "./index";

const room = (...ids: string[]) =>
  new Map<string, WebSocket>(ids.map((id) => [id, {} as WebSocket]));

describe("sanitizeId", () => {
  test("accepts plain device ids", () => {
    expect(sanitizeId("abc123")).toBe("abc123");
    expect(sanitizeId("  abc123  ")).toBe("abc123");
  });

  test("rejects colons so a socket cannot claim the other pair half", () => {
    expect(sanitizeId("a:b")).toBe("");
    expect(sanitizeId("")).toBe("");
    expect(sanitizeId("   ")).toBe("");
    expect(sanitizeId("x".repeat(201))).toBe("");
  });
});

describe("normalizePairId", () => {
  test("a:b and b:a map to the same room", () => {
    expect(normalizePairId("a:b")).toBe("a:b");
    expect(normalizePairId("b:a")).toBe("a:b");
  });

  test("passes single ids and malformed values through", () => {
    expect(normalizePairId("solo")).toBe("solo");
    expect(normalizePairId("a:b:c")).toBe("a:b:c");
  });
});

describe("resolveDeviceId", () => {
  test("accepts self when it is one of the two pair halves", () => {
    expect(resolveDeviceId("a:b", "b", room())).toBe("b");
    expect(resolveDeviceId("a:b", "a", room("a"))).toBe("a");
    expect(resolveDeviceId("b:a", "a", room())).toBe("a");
  });

  test("rejects a self outside the pair so a third session cannot join", () => {
    // The whole point of the check: `c` must never become a room member.
    expect(resolveDeviceId("a:b", "c", room())).toBe("a");
    expect(resolveDeviceId("a:b", "c", room("a"))).toBe("b");
    expect(resolveDeviceId("a:b", "c", room("a", "b"))).toBe("a");
  });

  test("falls back to the guess when self is missing or unusable", () => {
    expect(resolveDeviceId("a:b", null, room())).toBe("a");
    expect(resolveDeviceId("a:b", "a:b", room())).toBe("a"); // colon → rejected
    expect(resolveDeviceId("a:b", "", room())).toBe("a");
  });

  test("single-id rooms require an exact self match", () => {
    expect(resolveDeviceId("solo", "solo", room())).toBe("solo");
    expect(resolveDeviceId("solo", "other", room())).toBe("solo");
    expect(resolveDeviceId("solo", null, room())).toBe("solo");
  });
});

describe("decideRestoredSocket", () => {
  test("admits only when admitted is true", () => {
    expect(
      decideRestoredSocket({
        deviceId: "phone",
        roomId: "a:b",
        admitted: true,
        connectedAt: 1,
      }),
    ).toEqual({ kind: "admit", deviceId: "phone" });
  });

  test("pending attachments stay pending so hello is still required", () => {
    expect(
      decideRestoredSocket({
        deviceId: "phone",
        roomId: "a:b",
        admitted: false,
        connectedAt: 42,
      }),
    ).toEqual({
      kind: "pending",
      deviceId: "phone",
      roomId: "a:b",
      connectedAt: 42,
    });
  });

  test("missing or invalid attachments close the socket", () => {
    expect(decideRestoredSocket(null)).toEqual({ kind: "close" });
    expect(decideRestoredSocket(undefined)).toEqual({ kind: "close" });
    expect(decideRestoredSocket({})).toEqual({ kind: "close" });
    expect(
      decideRestoredSocket({
        deviceId: "a:b",
        roomId: "a:b",
        admitted: true,
        connectedAt: 1,
      }),
    ).toEqual({ kind: "close" });
    expect(
      decideRestoredSocket({
        deviceId: "phone",
        roomId: "",
        admitted: true,
        connectedAt: 1,
      }),
    ).toEqual({ kind: "close" });
  });
});

describe("guessSelfId (legacy fallback)", () => {
  test("first connector takes the free half", () => {
    expect(guessSelfId("a:b", room())).toBe("a");
    expect(guessSelfId("a:b", room("a"))).toBe("b");
  });

  test("reconnect while the peer is absent takes the wrong slot", () => {
    // This is exactly the mislabel the `self=` parameter fixes: A reconnects
    // while B is not in the room, so A is registered as B.
    expect(guessSelfId("a:b", room("a"))).toBe("b");
  });

  test("when both halves are present the first wins", () => {
    expect(guessSelfId("a:b", room("a", "b"))).toBe("a");
  });

  test("single-id pairs are returned unchanged", () => {
    expect(guessSelfId("solo", room())).toBe("solo");
    expect(guessSelfId("", room())).toBe("");
  });
});

describe("relay frame sizing", () => {
  test("a sealed max chunk is under the live cap and over the queue cap", () => {
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    // Zero-filled bytes are enough here — the test only cares about sealed size,
    // and randomizing 64 KiB can be slow enough to hit Bun's 5s per-test cap.
    const chunk = new Uint8Array(FILE_CHUNK_BYTES);
    const raw = serializeFrame(
      encryptFrame(
        fileChunkBody(
          a.deviceId,
          {
            transferId: "t1",
            index: 0,
            dataBase64: toBase64(chunk),
          },
          b.deviceId,
        ),
        a,
        {
          deviceId: b.deviceId,
          ed25519PublicKey: b.ed25519.publicKey,
          x25519PublicKey: b.x25519.publicKey,
        },
      ),
    );
    expect(raw.length).toBeLessThanOrEqual(RELAY_LIVE_MAX_CHARS);
    expect(raw.length).toBeGreaterThan(RELAY_QUEUE_MAX_CHARS);
  });

  test("relay hello verifies for the pair room", () => {
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    const hello = buildRelayHello(a, b.deviceId);
    expect(hello.roomId).toBe(normalizePairId(`${a.deviceId}:${b.deviceId}`));
    expect(hello.deviceId).toBe(a.deviceId);
  });
});
