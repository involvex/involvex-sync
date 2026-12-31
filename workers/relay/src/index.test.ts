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
  PairRoom,
} from "./index";
import worker from "./index";
import {
  bumpRelayCounter,
  emptyRelayCounters,
  readRelayCounters,
} from "./counters";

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

describe("relay counters", () => {
  test("reads missing or malformed storage as zeros", () => {
    expect(readRelayCounters(undefined)).toEqual(emptyRelayCounters());
    expect(
      readRelayCounters({ forwardedLive: -1, queuedOffline: "x" }),
    ).toEqual(emptyRelayCounters());
  });

  test("bumps one field without mutating the input", () => {
    const start = emptyRelayCounters();
    const next = bumpRelayCounter(start, "helloFailures");
    expect(start.helloFailures).toBe(0);
    expect(next.helloFailures).toBe(1);
  });
});

type Store = Map<string, unknown>;

class FakeSocket {
  sent: string[] = [];
  closed = false;
  private attachment: unknown = null;
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
  }
  serializeAttachment(value: unknown) {
    this.attachment = value;
  }
  deserializeAttachment() {
    return this.attachment;
  }
}

function installWebSocketPair() {
  const g = globalThis as typeof globalThis & {
    WebSocketPair?: new () => { 0: FakeSocket; 1: FakeSocket };
  };
  if (g.WebSocketPair) return;
  g.WebSocketPair = class {
    0: FakeSocket;
    1: FakeSocket;
    constructor() {
      this[0] = new FakeSocket();
      this[1] = new FakeSocket();
    }
  };
}

function mockRoomState() {
  const store: Store = new Map();
  const sockets: FakeSocket[] = [];
  return {
    store,
    sockets,
    state: {
      storage: {
        get<T>(key: string): Promise<T | undefined> {
          return Promise.resolve(store.get(key) as T | undefined);
        },
        put(key: string, value: unknown) {
          store.set(key, value);
          return Promise.resolve();
        },
        setAlarm(_when: number) {
          return Promise.resolve();
        },
      },
      getWebSockets() {
        return sockets;
      },
      acceptWebSocket(ws: FakeSocket) {
        sockets.push(ws);
      },
      blockConcurrencyWhile(fn: () => Promise<unknown>) {
        return fn();
      },
    },
  };
}

async function admit(
  room: PairRoom,
  sockets: FakeSocket[],
  pair: string,
  self: string,
  helloJson: string,
) {
  const before = sockets.length;
  await room.fetch(
    new Request(
      `https://relay/ws?deviceId=${encodeURIComponent(pair)}&self=${encodeURIComponent(self)}`,
    ),
  );
  const server = sockets[before];
  if (!server) throw new Error("server socket was not accepted");
  await room.webSocketMessage(server as unknown as WebSocket, helloJson);
  return server;
}

describe("PairRoom diagnostics", () => {
  test("counts forward, queue, oversize reject, and hello failure", async () => {
    installWebSocketPair();
    const mock = mockRoomState();
    const room = new PairRoom(
      mock.state as unknown as DurableObjectState,
      {} as never,
    );

    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    const pair = `${a.deviceId}:${b.deviceId}`;
    const helloA = JSON.stringify(buildRelayHello(a, b.deviceId));
    const helloB = JSON.stringify(buildRelayHello(b, a.deviceId));

    const sockA = await admit(room, mock.sockets, pair, a.deviceId, helloA);
    expect(sockA.sent.some((line) => line.includes('"ok":"hello"'))).toBe(true);

    // Peer is absent: a small frame enters the offline mailbox.
    await room.webSocketMessage(
      sockA as unknown as WebSocket,
      JSON.stringify({ from: a.deviceId, n: 1 }),
    );

    const sockB = await admit(room, mock.sockets, pair, b.deviceId, helloB);
    await room.webSocketMessage(
      sockA as unknown as WebSocket,
      JSON.stringify({ from: a.deviceId, n: 2 }),
    );
    expect(sockB.sent.some((line) => line.includes('"n":2'))).toBe(true);

    await room.webSocketMessage(
      sockA as unknown as WebSocket,
      JSON.stringify({
        from: a.deviceId,
        pad: "x".repeat(RELAY_LIVE_MAX_CHARS),
      }),
    );

    const pendingBefore = mock.sockets.length;
    await room.fetch(
      new Request(
        `https://relay/ws?deviceId=${encodeURIComponent(pair)}&self=${encodeURIComponent(a.deviceId)}`,
      ),
    );
    const pending = mock.sockets[pendingBefore];
    if (!pending) throw new Error("pending socket missing");
    await room.webSocketMessage(pending as unknown as WebSocket, "not-a-hello");

    // Offline + larger than the queue cap, smaller than the live cap.
    room.webSocketClose(sockB as unknown as WebSocket);
    const queuedOversize = JSON.stringify({
      from: a.deviceId,
      pad: "y".repeat(RELAY_QUEUE_MAX_CHARS),
    });
    expect(queuedOversize.length).toBeGreaterThan(RELAY_QUEUE_MAX_CHARS);
    expect(queuedOversize.length).toBeLessThanOrEqual(RELAY_LIVE_MAX_CHARS);
    await room.webSocketMessage(sockA as unknown as WebSocket, queuedOversize);

    const health = await room.fetch(new Request("https://relay/health"));
    const body = await health.json<{
      diagnostic: boolean;
      counters: {
        forwardedLive: number;
        queuedOffline: number;
        rejectedOversize: number;
        helloFailures: number;
      };
    }>();
    expect(body.diagnostic).toBe(true);
    expect(body.counters.forwardedLive).toBe(1);
    expect(body.counters.queuedOffline).toBe(1);
    expect(body.counters.rejectedOversize).toBe(2);
    expect(body.counters.helloFailures).toBe(1);
  });

  test("counters survive a storage round-trip the way hibernation would", async () => {
    const mock = mockRoomState();
    mock.store.set("counters", {
      forwardedLive: 4,
      queuedOffline: 2,
      rejectedOversize: 1,
      helloFailures: 3,
    });
    const room = new PairRoom(
      mock.state as unknown as DurableObjectState,
      {} as never,
    );
    const health = await room.fetch(new Request("https://relay/health"));
    const body = await health.json<{
      counters: { forwardedLive: number; helloFailures: number };
    }>();
    expect(body.counters.forwardedLive).toBe(4);
    expect(body.counters.helloFailures).toBe(3);
  });
});

describe("worker /health", () => {
  const staticHealth = {
    ok: true,
    service: "involvex-sync-relay",
    note: "ciphertext mailbox only",
    liveMaxChars: RELAY_LIVE_MAX_CHARS,
    queueMaxChars: RELAY_QUEUE_MAX_CHARS,
  };

  test("bare /health keeps the static caps shape", async () => {
    const res = await worker.fetch(
      new Request("https://involvex-sync.involvex.workers.dev/health"),
      { PAIR_ROOM: {} as DurableObjectNamespace },
    );
    expect(await res.json()).toEqual(staticHealth);
  });

  test("/health?deviceId forwards to the pair room", async () => {
    let seen = "";
    const env = {
      PAIR_ROOM: {
        idFromName(name: string) {
          seen = name;
          return { name };
        },
        get() {
          return {
            fetch: () =>
              Promise.resolve(
                Response.json({
                  ok: true,
                  diagnostic: true,
                  counters: emptyRelayCounters(),
                }),
              ),
          };
        },
      },
    };
    const res = await worker.fetch(
      new Request(
        "https://involvex-sync.involvex.workers.dev/health?deviceId=b:a",
      ),
      env as never,
    );
    expect(seen).toBe("a:b");
    const body = await res.json<{ diagnostic: boolean }>();
    expect(body.diagnostic).toBe(true);
  });
});
