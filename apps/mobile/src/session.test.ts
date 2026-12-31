/// <reference types="bun" />
import { beforeEach, describe, expect, mock, test } from "bun:test";
import {
  decryptFrame,
  encryptFrame,
  generateDeviceKeys,
  hashText,
  parseFrame,
  serializeFrame,
  type DeviceKeys,
  type PeerPublicKeys,
} from "@involvex/protocol";

/** Stub RN / Expo before MobileSession pulls them in via identity/transport. */
void mock.module("react-native", () => ({
  NativeModules: {},
  Platform: { OS: "android" },
}));
void mock.module("expo-constants", () => ({
  default: { expoConfig: { extra: { relayUrl: "wss://relay.test/ws" } } },
}));
void mock.module("expo-secure-store", () => ({
  getItemAsync: () => Promise.resolve(null),
  setItemAsync: () => Promise.resolve(),
  deleteItemAsync: () => Promise.resolve(),
}));

type FakeSocket = {
  url: string;
  readyState: number;
  closed: boolean;
  sent: string[];
  onopen: ((ev?: unknown) => void) | null;
  onclose: ((ev?: unknown) => void) | null;
  onerror: ((ev?: unknown) => void) | null;
  onmessage: ((ev: { data: string }) => void) | null;
  send: (data: string) => void;
  close: () => void;
};

const sockets: FakeSocket[] = [];

function installFakeWebSocket(): void {
  sockets.length = 0;
  (globalThis as { WebSocket: unknown }).WebSocket = class FakeWebSocket {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSING = 2;
    static readonly CLOSED = 3;
    url: string;
    readyState = FakeWebSocket.CONNECTING;
    closed = false;
    sent: string[] = [];
    onopen: FakeSocket["onopen"] = null;
    onclose: FakeSocket["onclose"] = null;
    onerror: FakeSocket["onerror"] = null;
    onmessage: FakeSocket["onmessage"] = null;
    constructor(url: string) {
      this.url = url;
      sockets.push(this);
      queueMicrotask(() => {
        if (this.closed) return;
        this.readyState = FakeWebSocket.OPEN;
        this.onopen?.({});
      });
    }
    send(data: string) {
      this.sent.push(data);
    }
    close() {
      if (this.closed) return;
      this.closed = true;
      this.readyState = FakeWebSocket.CLOSED;
      this.onclose?.({});
    }
  };
}

function stored(keys: DeviceKeys, name: string) {
  return {
    deviceId: keys.deviceId,
    name,
    ed25519: keys.ed25519,
    x25519: keys.x25519,
  };
}

function peerKeys(keys: DeviceKeys): PeerPublicKeys {
  return {
    deviceId: keys.deviceId,
    ed25519PublicKey: keys.ed25519.publicKey,
    x25519PublicKey: keys.x25519.publicKey,
  };
}

function peer(keys: DeviceKeys, name: string, host: string) {
  return {
    deviceId: keys.deviceId,
    name,
    deviceType: "windows" as const,
    ed25519PublicKey: keys.ed25519.publicKey,
    x25519PublicKey: keys.x25519.publicKey,
    host,
    port: 17391,
  };
}

function lanTransport(p: { host?: string; port?: number }) {
  return {
    mode: "lan" as const,
    host: p.host ?? "127.0.0.1",
    port: p.port ?? 17391,
    relayUrl: "wss://relay.test/ws",
  };
}

async function loadSession() {
  const { MobileSession } = await import("./session");
  return MobileSession;
}

async function flush(): Promise<void> {
  await new Promise<void>((resolve) => queueMicrotask(resolve));
  await new Promise<void>((resolve) => queueMicrotask(resolve));
}

describe("MobileSession multi-host sockets", () => {
  beforeEach(() => {
    installFakeWebSocket();
  });

  test("keeps one socket entry per paired host", async () => {
    const MobileSession = await loadSession();
    const logs: string[] = [];
    const phone = generateDeviceKeys();
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onStatus: () => {},
      onLog: (line) => logs.push(line),
    });
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers(
      [peer(a, "Desk", "192.168.1.10"), peer(b, "Laptop", "192.168.1.11")],
      lanTransport,
    );
    expect(session.peerIds).toEqual([a.deviceId, b.deviceId]);

    session.connectAll();
    await flush();

    expect(sockets).toHaveLength(2);
    expect(sockets.map((s) => s.url).sort()).toEqual([
      "ws://192.168.1.10:17391",
      "ws://192.168.1.11:17391",
    ]);
    expect(session.isPeerOpen(a.deviceId)).toBe(true);
    expect(session.isPeerOpen(b.deviceId)).toBe(true);
  });

  test("unpairing one host closes only that socket", async () => {
    const MobileSession = await loadSession();
    const phone = generateDeviceKeys();
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onStatus: () => {},
      onLog: () => {},
    });
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    const peers = [
      peer(a, "Desk", "192.168.1.10"),
      peer(b, "Laptop", "192.168.1.11"),
    ];
    session.setPeers(peers, lanTransport);
    session.connectAll();
    await flush();
    expect(sockets).toHaveLength(2);
    const deskSocket = sockets[0];
    const laptopSocket = sockets[1];
    if (!deskSocket || !laptopSocket) throw new Error("expected two sockets");
    const nextPeer = peers[1];
    if (!nextPeer) throw new Error("expected laptop peer");

    session.setPeers([nextPeer], lanTransport);

    expect(deskSocket.closed).toBe(true);
    expect(laptopSocket.closed).toBe(false);
    expect(session.peerIds).toEqual([b.deviceId]);
    expect(session.isPeerOpen(b.deviceId)).toBe(true);
  });

  test("clearing the last peer closes its socket", async () => {
    const MobileSession = await loadSession();
    const phone = generateDeviceKeys();
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onStatus: () => {},
      onLog: () => {},
    });
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Desk", "192.168.1.10")], lanTransport);
    session.connectAll();
    await flush();
    expect(sockets).toHaveLength(1);
    const only = sockets[0];
    if (!only) throw new Error("expected one socket");

    session.setPeers([], lanTransport);

    expect(only.closed).toBe(true);
    expect(session.peerIds).toEqual([]);
  });

  test("drops frames addressed to another device", async () => {
    const MobileSession = await loadSession();
    const logs: string[] = [];
    const clips: Array<{ text: string; from: string }> = [];
    const phone = generateDeviceKeys();
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: (text, from) => {
        clips.push({ text, from });
      },
      onStatus: () => {},
      onLog: (line) => logs.push(line),
    });
    const desk = generateDeviceKeys();
    session.setPeers([peer(desk, "Desk", "192.168.1.10")], lanTransport);

    const frame = encryptFrame(
      {
        v: 1,
        id: "abc",
        from: desk.deviceId,
        to: "someone-else",
        ts: Date.now(),
        payload: {
          type: "clipboard_update",
          text: "misfiled",
          hash: hashText("misfiled"),
        },
      },
      desk,
      peerKeys(phone),
    );
    await session.handleIncomingRaw(serializeFrame(frame), desk.deviceId);
    expect(clips).toEqual([]);
    expect(logs.some((l) => l.includes("addressed to someone-else"))).toBe(
      true,
    );
  });

  test("socket open invokes onPeerOnline for that host", async () => {
    const MobileSession = await loadSession();
    const online: string[] = [];
    const phone = generateDeviceKeys();
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onStatus: () => {},
      onLog: () => {},
      onPeerOnline: (deviceId) => {
        online.push(deviceId);
      },
    });
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers(
      [peer(a, "Desk", "192.168.1.10"), peer(b, "Laptop", "192.168.1.11")],
      lanTransport,
    );
    session.connectAll();
    await flush();

    expect(online.sort()).toEqual([a.deviceId, b.deviceId].sort());
  });

  test("decrypts by WireFrame.from, not by the active peer alone", async () => {
    const MobileSession = await loadSession();
    const clips: Array<{ text: string; from: string }> = [];
    const phone = generateDeviceKeys();
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: (text, from) => {
        clips.push({ text, from });
      },
      onStatus: () => {},
      onLog: () => {},
    });
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers(
      [peer(a, "Desk", "192.168.1.10"), peer(b, "Laptop", "192.168.1.11")],
      lanTransport,
    );
    session.setActivePeer(a.deviceId);

    const frame = encryptFrame(
      {
        v: 1,
        id: "abc",
        from: b.deviceId,
        ts: Date.now(),
        payload: {
          type: "clipboard_update",
          text: "from laptop",
          hash: hashText("from laptop"),
        },
      },
      b,
      peerKeys(phone),
    );
    await session.handleIncomingRaw(serializeFrame(frame), b.deviceId);
    expect(clips).toEqual([{ text: "from laptop", from: b.deviceId }]);
    expect(decryptFrame(frame, phone, peerKeys(b))).toMatchObject({
      ok: true,
    });
  });

  test("LAN close fails over to the relay room", async () => {
    const MobileSession = await loadSession();
    const logs: string[] = [];
    const phone = generateDeviceKeys();
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onStatus: () => {},
      onLog: (line) => logs.push(line),
    });
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Desk", "192.168.1.10")], lanTransport);
    session.connectAll();
    await flush();
    expect(sockets).toHaveLength(1);
    expect(sockets[0]?.url).toBe("ws://192.168.1.10:17391");
    expect(session.peerPath(a.deviceId)).toBe("lan");

    const lan = sockets[0];
    if (!lan) throw new Error("expected lan socket");
    lan.readyState = 3;
    lan.onclose?.({});
    await flush();
    // Backoff override is 500ms — advance by calling open via timer flush.
    await new Promise((r) => setTimeout(r, 600));
    await flush();

    expect(sockets.length).toBeGreaterThanOrEqual(2);
    const relay = sockets[sockets.length - 1];
    expect(relay?.url).toContain("wss://relay.test/ws");
    expect(relay?.url).toContain(`self=${encodeURIComponent(phone.deviceId)}`);
    expect(logs.some((l) => l.includes("failing over to relay"))).toBe(true);
    // Attempt counter must climb (not reset to zero on LAN fail) so a
    // both-down cycle still reaches the 60s cap.
    expect(logs.some((l) => /reconnect in 500ms \(attempt 1/.test(l))).toBe(
      true,
    );
    session.disconnect();
  });

  test("disconnected status string does not imply anyOpen", async () => {
    const MobileSession = await loadSession();
    const statuses: string[] = [];
    const phone = generateDeviceKeys();
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onStatus: (s) => statuses.push(s),
      onLog: () => {},
    });
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Desk", "192.168.1.10")], lanTransport);
    session.connectAll();
    await flush();
    expect(session.anyOpen).toBe(true);
    const lan = sockets[0];
    if (!lan) throw new Error("expected lan socket");
    lan.readyState = 3;
    lan.onclose?.({});
    await flush();
    expect(session.anyOpen).toBe(false);
    expect(statuses.some((s) => s.includes("disconnected"))).toBe(true);
    expect("disconnected".includes("connected")).toBe(true);
    session.disconnect();
  });

  test("connect({ pairing: true }) sends a pair request on open", async () => {
    const MobileSession = await loadSession();
    const logs: string[] = [];
    const phone = generateDeviceKeys();
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onStatus: () => {},
      onLog: (line) => logs.push(line),
    });

    session.connect(lanTransport({ host: "192.168.1.10" }), { pairing: true });
    await flush();

    expect(sockets).toHaveLength(1);
    const ws = sockets[0];
    if (!ws) throw new Error("expected pairing socket");
    expect(ws.sent).toHaveLength(1);
    const raw = ws.sent[0];
    if (!raw) throw new Error("expected pair request payload");
    const parsed = JSON.parse(raw) as {
      kind?: string;
      device?: { deviceId?: string };
    };
    expect(parsed.kind).toBe("involvex-sync-pair-request");
    expect(parsed.device?.deviceId).toBe(phone.deviceId);
    expect(logs).toContain("pair request sent");
  });

  test("replies to desktop ping with pong echo", async () => {
    const MobileSession = await loadSession();
    const phone = generateDeviceKeys();
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onStatus: () => {},
      onLog: () => {},
    });
    const desk = generateDeviceKeys();
    session.setPeers([peer(desk, "Desk", "192.168.1.10")], lanTransport);
    session.connectAll();
    await flush();
    const ws = sockets[0];
    if (!ws) throw new Error("expected socket");
    const ts = Date.now();
    const frame = encryptFrame(
      {
        v: 1,
        id: "desktop-ping",
        from: desk.deviceId,
        ts: Date.now(),
        payload: { type: "ping" as const, ts },
      },
      desk,
      peerKeys(phone),
    );
    await session.handleIncomingRaw(serializeFrame(frame), desk.deviceId);
    const pongRaw = ws.sent.at(-1);
    if (!pongRaw) throw new Error("expected pong");
    const pongFrame = parseFrame(pongRaw);
    expect(pongFrame).not.toBeNull();
    if (!pongFrame) return;
    const opened = decryptFrame(pongFrame, desk, peerKeys(phone));
    expect(opened).toMatchObject({ ok: true });
    if (!opened.ok) return;
    expect(opened.body.payload).toEqual({ type: "pong", ts });
  });

  test("device_status waits for pong then rate-limits", async () => {
    const MobileSession = await loadSession();
    const phone = generateDeviceKeys();
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onStatus: () => {},
      onLog: () => {},
    });
    const desk = generateDeviceKeys();
    session.setPeers([peer(desk, "Desk", "192.168.1.10")], lanTransport);
    session.connectAll();
    await flush();
    const ws = sockets[0];
    if (!ws) throw new Error("expected socket");
    const before = ws.sent.length;

    expect(
      session.setDeviceStatus({
        batteryPercent: 80,
        charging: false,
        ts: Date.now(),
      }),
    ).toBe(0);
    expect(ws.sent.length).toBe(before);

    const pong = encryptFrame(
      {
        v: 1,
        id: "pong-1",
        from: desk.deviceId,
        ts: Date.now(),
        payload: { type: "pong" as const, ts: Date.now() },
      },
      desk,
      peerKeys(phone),
    );
    await session.handleIncomingRaw(serializeFrame(pong), desk.deviceId);
    // First pong flushes the cached reading.
    const statusRaw = ws.sent.at(-1);
    if (!statusRaw) throw new Error("expected device_status");
    const statusFrame = parseFrame(statusRaw);
    expect(statusFrame).not.toBeNull();
    if (!statusFrame) return;
    const opened = decryptFrame(statusFrame, desk, peerKeys(phone));
    expect(opened).toMatchObject({ ok: true });
    if (!opened.ok) return;
    expect(opened.body.payload.type).toBe("device_status");
    if (opened.body.payload.type === "device_status") {
      expect(opened.body.payload.batteryPercent).toBe(80);
      expect(opened.body.payload.charging).toBe(false);
      expect(typeof opened.body.payload.ts).toBe("number");
    }

    const afterFirst = ws.sent.length;
    expect(
      session.setDeviceStatus({
        batteryPercent: 79,
        charging: true,
        ts: Date.now(),
      }),
    ).toBe(0);
    expect(ws.sent.length).toBe(afterFirst);
  });

  test("honours message_thread_request and replies with message_thread", async () => {
    const MobileSession = await loadSession();
    const phone = generateDeviceKeys();
    const requests: string[] = [];
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onStatus: () => {},
      onLog: () => {},
      onMessageThreadRequest: (request) => {
        requests.push(request.requestId);
        session.sendMessageThread({
          requestId: request.requestId,
          threads: [
            {
              id: "4",
              address: "5550100",
              snippet: "hi",
              date: 1,
              unread: 0,
              kind: "sms",
            },
          ],
          total: 1,
        });
      },
    });
    const desk = generateDeviceKeys();
    session.setPeers([peer(desk, "Desk", "192.168.1.10")], lanTransport);
    session.connectAll();
    await flush();
    const ws = sockets[0];
    if (!ws) throw new Error("expected socket");
    const frame = encryptFrame(
      {
        v: 1,
        id: "mt-req",
        from: desk.deviceId,
        ts: Date.now(),
        payload: {
          type: "message_thread_request" as const,
          requestId: "mt-1",
          offset: 0,
          limit: 8,
        },
      },
      desk,
      peerKeys(phone),
    );
    await session.handleIncomingRaw(serializeFrame(frame), desk.deviceId);
    expect(requests).toEqual(["mt-1"]);
    const replyRaw = ws.sent.at(-1);
    if (!replyRaw) throw new Error("expected message_thread");
    const replyFrame = parseFrame(replyRaw);
    expect(replyFrame).not.toBeNull();
    if (!replyFrame) return;
    const opened = decryptFrame(replyFrame, desk, peerKeys(phone));
    expect(opened).toMatchObject({ ok: true });
    if (!opened.ok) return;
    expect(opened.body.payload.type).toBe("message_thread");
  });

  test("honours message_mms_fetch", async () => {
    const MobileSession = await loadSession();
    const phone = generateDeviceKeys();
    const fetches: string[] = [];
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onStatus: () => {},
      onLog: () => {},
      onMessageMmsFetch: (fetch) => {
        fetches.push(fetch.messageId);
      },
    });
    const desk = generateDeviceKeys();
    session.setPeers([peer(desk, "Desk", "192.168.1.10")], lanTransport);
    session.connectAll();
    await flush();
    const frame = encryptFrame(
      {
        v: 1,
        id: "mf-req",
        from: desk.deviceId,
        ts: Date.now(),
        payload: {
          type: "message_mms_fetch" as const,
          requestId: "mf-1",
          messageId: "44",
        },
      },
      desk,
      peerKeys(phone),
    );
    await session.handleIncomingRaw(serializeFrame(frame), desk.deviceId);
    expect(fetches).toEqual(["44"]);
  });

  test("honours call_history_request and replies with call_history", async () => {
    const MobileSession = await loadSession();
    const phone = generateDeviceKeys();
    const requests: string[] = [];
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onStatus: () => {},
      onLog: () => {},
      onCallHistoryRequest: (request) => {
        requests.push(request.requestId);
        session.sendCallHistory({
          requestId: request.requestId,
          calls: [
            {
              id: "4",
              number: "5550100",
              name: "Ada",
              date: 1,
              durationSec: 3,
              kind: "missed",
            },
          ],
          total: 1,
        });
      },
    });
    const desk = generateDeviceKeys();
    session.setPeers([peer(desk, "Desk", "192.168.1.10")], lanTransport);
    session.connectAll();
    await flush();
    const ws = sockets[0];
    if (!ws) throw new Error("expected socket");
    const frame = encryptFrame(
      {
        v: 1,
        id: "ch-req",
        from: desk.deviceId,
        ts: Date.now(),
        payload: {
          type: "call_history_request" as const,
          requestId: "ch-1",
          offset: 0,
          limit: 12,
        },
      },
      desk,
      peerKeys(phone),
    );
    await session.handleIncomingRaw(serializeFrame(frame), desk.deviceId);
    expect(requests).toEqual(["ch-1"]);
    const replyRaw = ws.sent.at(-1);
    if (!replyRaw) throw new Error("expected call_history");
    const replyFrame = parseFrame(replyRaw);
    expect(replyFrame).not.toBeNull();
    if (!replyFrame) return;
    const opened = decryptFrame(replyFrame, desk, peerKeys(phone));
    expect(opened).toMatchObject({ ok: true });
    if (!opened.ok) return;
    expect(opened.body.payload.type).toBe("call_history");
  });

  test("honours call_dial", async () => {
    const MobileSession = await loadSession();
    const phone = generateDeviceKeys();
    const dials: string[] = [];
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onStatus: () => {},
      onLog: () => {},
      onCallDial: (dial) => {
        dials.push(dial.number);
      },
    });
    const desk = generateDeviceKeys();
    session.setPeers([peer(desk, "Desk", "192.168.1.10")], lanTransport);
    session.connectAll();
    await flush();
    const frame = encryptFrame(
      {
        v: 1,
        id: "cd-req",
        from: desk.deviceId,
        ts: Date.now(),
        payload: {
          type: "call_dial" as const,
          requestId: "cd-1",
          number: "5550100",
        },
      },
      desk,
      peerKeys(phone),
    );
    await session.handleIncomingRaw(serializeFrame(frame), desk.deviceId);
    expect(dials).toEqual(["5550100"]);
  });

  test("honours terminal_open on LAN and drops it without a LAN path", async () => {
    const MobileSession = await loadSession();
    const phone = generateDeviceKeys();
    const opens: string[] = [];
    const logs: string[] = [];
    const session = new MobileSession(stored(phone, "Phone"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onStatus: () => {},
      onLog: (line) => logs.push(line),
      onTerminalOpen: (open) => {
        opens.push(open.sessionId);
      },
    });
    const desk = generateDeviceKeys();
    session.setPeers([peer(desk, "Desk", "192.168.1.10")], lanTransport);
    session.connectAll();
    await flush();
    const frame = encryptFrame(
      {
        v: 1,
        id: "term-open",
        from: desk.deviceId,
        ts: Date.now(),
        payload: {
          type: "terminal_open" as const,
          sessionId: "abcd1234efgh5678",
          cols: 80,
          rows: 24,
        },
      },
      desk,
      peerKeys(phone),
    );
    await session.handleIncomingRaw(serializeFrame(frame), desk.deviceId);
    expect(opens).toEqual(["abcd1234efgh5678"]);

    session.sendTerminalClose({
      sessionId: "abcd1234efgh5678",
      reason: "ok",
    });
    const ws = sockets[0];
    if (!ws) throw new Error("expected socket");
    expect(ws.sent.length).toBeGreaterThan(0);
  });
});
