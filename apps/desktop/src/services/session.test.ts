import { describe, expect, mock, test, beforeEach } from "bun:test";
import {
  decryptFrame,
  encryptFrame,
  FILE_CHUNK_BYTES,
  generateDeviceKeys,
  hashBytes,
  hashText,
  parseFrame,
  serializeFrame,
  toBase64,
  type DeviceKeys,
  type PeerPublicKeys,
} from "@involvex/protocol";

import { SyncSession } from "./session";
import type { StoredPeer, StoredDeviceKeys } from "./identity";

/** Captured Tauri invoke calls for the send tests. */
const sent: Array<{ cmd: string; connId?: number; message: string }> = [];
/** Frames handed to the relay fallback. */
const relaySent: string[] = [];
/** When true, `ws_send_to` fails as if the socket died. */
let failSendTo = false;

// session.ts imports `invoke` from @tauri-apps/api/core, which needs a browser
// global. Mock the module so send tests can inspect what would hit the socket.
void mock.module("@tauri-apps/api/core", () => ({
  invoke: (
    cmd: string,
    args: { message?: string; connId?: number } | undefined,
  ) => {
    if (cmd === "ws_send_to") {
      if (failSendTo) {
        return Promise.reject(new Error(`connection ${args?.connId} is gone`));
      }
      if (args?.message) {
        sent.push({ cmd, connId: args.connId, message: args.message });
      }
      return Promise.resolve(null);
    }
    if (cmd === "ws_send" && args?.message) {
      sent.push({ cmd, message: args.message });
    }
    return Promise.resolve(null);
  },
}));

beforeEach(() => {
  sent.length = 0;
  relaySent.length = 0;
  failSendTo = false;
});

/** DeviceKeys already uses hex strings, so it maps 1:1 onto the stored shape. */
function stored(keys: DeviceKeys, name: string): StoredDeviceKeys {
  return {
    deviceId: keys.deviceId,
    name,
    ed25519: keys.ed25519,
    x25519: keys.x25519,
  };
}

/** A DeviceKeys as seen by the wire protocol (hex public keys). */
function peerKeys(keys: DeviceKeys): PeerPublicKeys {
  return {
    deviceId: keys.deviceId,
    ed25519PublicKey: keys.ed25519.publicKey,
    x25519PublicKey: keys.x25519.publicKey,
  };
}

function peer(keys: DeviceKeys, name: string): StoredPeer {
  return {
    deviceId: keys.deviceId,
    name,
    deviceType: "android",
    ed25519PublicKey: keys.ed25519.publicKey,
    x25519PublicKey: keys.x25519.publicKey,
  };
}

function pingPayload(ts = Date.now()) {
  return { type: "ping" as const, ts };
}

function clipPayload(text: string) {
  return { type: "clipboard_update" as const, text, hash: hashText(text) };
}

/** Map a peer onto a socket. Clears the automatic pong reply from `sent`. */
async function identifyOn(
  session: SyncSession,
  from: DeviceKeys,
  desk: DeviceKeys,
  connId: number,
): Promise<void> {
  await session.handleIncomingRaw(
    serializeFrame(
      encryptFrame(
        {
          v: 1,
          id: `id-${from.deviceId}-${connId}`,
          from: from.deviceId,
          ts: Date.now(),
          payload: pingPayload(),
        },
        from,
        peerKeys(desk),
      ),
    ),
    connId,
  );
  sent.length = 0;
  relaySent.length = 0;
}

/** Minimal capture of what the session was asked to do. */
function harness(
  extras?: Partial<{
    onDeviceStatus: (
      deviceId: string,
      status: { batteryPercent: number; charging: boolean; ts: number },
    ) => void;
    onMediaState: (
      deviceId: string,
      state: {
        title: string;
        artist: string;
        album: string;
        playback: string;
        ts: number;
      },
    ) => void;
    onPhoneQuickState: (
      deviceId: string,
      state: {
        torch: boolean;
        dnd: boolean;
        ringerMode: string;
        ts: number;
      },
    ) => void;
    onNotificationMirror: (
      note: {
        title: string;
        body: string;
        packageName?: string;
        when: number;
        notificationKey?: string;
        canReply?: boolean;
        actions?: Array<{ index: number; label: string }>;
      },
      from: string,
    ) => void;
    onNotificationDismissed: (
      dismissed: { notificationKey: string; packageName?: string },
      from: string,
    ) => void;
    onPhotoList: (
      list: { requestId: string; total: number },
      from: string,
    ) => void;
    onMessageThread: (
      list: { requestId: string; total: number },
      from: string,
    ) => void;
    onCallHistory: (
      list: { requestId: string; total: number },
      from: string,
    ) => void;
    onCallState: (state: { state: string }, from: string) => void;
    onLocationShare: (
      share: { requestId: string; lat: number },
      from: string,
    ) => void;
    onLocationStatus: (
      status: { requestId: string; error: string },
      from: string,
    ) => void;
  }>,
) {
  const logs: string[] = [];
  const clips: Array<{ text: string; from: string }> = [];
  const desk = generateDeviceKeys();
  const session = new SyncSession(stored(desk, "Desk"), {
    onShareUrl: () => {},
    onClipboard: (text, from) => {
      clips.push({ text, from });
    },
    onLog: (line) => logs.push(line),
    ...(extras?.onDeviceStatus
      ? { onDeviceStatus: extras.onDeviceStatus }
      : {}),
    ...(extras?.onMediaState ? { onMediaState: extras.onMediaState } : {}),
    ...(extras?.onPhoneQuickState
      ? { onPhoneQuickState: extras.onPhoneQuickState }
      : {}),
    ...(extras?.onNotificationMirror
      ? { onNotificationMirror: extras.onNotificationMirror }
      : {}),
    ...(extras?.onNotificationDismissed
      ? { onNotificationDismissed: extras.onNotificationDismissed }
      : {}),
    ...(extras?.onPhotoList ? { onPhotoList: extras.onPhotoList } : {}),
    ...(extras?.onMessageThread
      ? { onMessageThread: extras.onMessageThread }
      : {}),
    ...(extras?.onCallHistory ? { onCallHistory: extras.onCallHistory } : {}),
    ...(extras?.onCallState ? { onCallState: extras.onCallState } : {}),
    ...(extras?.onLocationShare
      ? { onLocationShare: extras.onLocationShare }
      : {}),
    ...(extras?.onLocationStatus
      ? { onLocationStatus: extras.onLocationStatus }
      : {}),
  });
  return { session, logs, clips, desk };
}

describe("SyncSession peer routing", () => {
  test("replies to ping with a pong on the same peer socket", async () => {
    const { session, desk, logs } = harness();
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    session.setActivePeer(a.deviceId);
    const ts = 42_000;
    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "ping-1",
            from: a.deviceId,
            ts: Date.now(),
            payload: pingPayload(ts),
          },
          a,
          peerKeys(desk),
        ),
      ),
      7,
    );
    expect(logs).toContain("recv ping");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.cmd).toBe("ws_send_to");
    expect(sent[0]?.connId).toBe(7);
    const frame = parseFrame(sent[0].message);
    const opened = decryptFrame(frame!, a, peerKeys(desk));
    expect(opened).toMatchObject({
      ok: true,
    });
    if (!opened.ok) throw new Error("expected pong");
    expect(opened.body.payload).toEqual({ type: "pong", ts });
  });

  test("records RTT from pong payload ts", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    session.setActivePeer(a.deviceId);
    const sentAt = Date.now() - 30;
    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "pong-1",
            from: a.deviceId,
            ts: Date.now(),
            payload: { type: "pong" as const, ts: sentAt },
          },
          a,
          peerKeys(desk),
        ),
      ),
      7,
    );
    const rtt = session.rttFor(a.deviceId);
    expect(typeof rtt).toBe("number");
    expect(rtt ?? 0).toBeGreaterThanOrEqual(0);
    expect(rtt ?? 0).toBeLessThan(5_000);
  });

  test("stores fresh device_status and drops stale", async () => {
    const readings: Array<{
      deviceId: string;
      batteryPercent: number;
      charging: boolean;
    }> = [];
    const { session, desk } = harness({
      onDeviceStatus: (deviceId, status) => {
        readings.push({
          deviceId,
          batteryPercent: status.batteryPercent,
          charging: status.charging,
        });
      },
    });
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "batt-1",
            from: a.deviceId,
            ts: Date.now(),
            payload: {
              type: "device_status" as const,
              batteryPercent: 64,
              charging: true,
              ts: Date.now(),
            },
          },
          a,
          peerKeys(desk),
        ),
      ),
      4,
    );
    const stored = session.deviceStatusFor(a.deviceId);
    expect(stored?.batteryPercent).toBe(64);
    expect(stored?.charging).toBe(true);
    expect(typeof stored?.ts).toBe("number");
    expect(readings).toEqual([
      { deviceId: a.deviceId, batteryPercent: 64, charging: true },
    ]);

    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "batt-stale",
            from: a.deviceId,
            ts: Date.now(),
            payload: {
              type: "device_status" as const,
              batteryPercent: 10,
              charging: false,
              ts: Date.now() - 180_000,
            },
          },
          a,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(session.deviceStatusFor(a.deviceId)?.batteryPercent).toBe(64);
    expect(readings).toHaveLength(1);
  });

  test("stores fresh media_state and drops stale", async () => {
    const readings: Array<{ deviceId: string; title: string }> = [];
    const { session, desk } = harness({
      onMediaState: (deviceId, state) => {
        readings.push({ deviceId, title: state.title });
      },
    });
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "media-1",
            from: a.deviceId,
            ts: Date.now(),
            payload: {
              type: "media_state" as const,
              title: "Track",
              artist: "Band",
              album: "LP",
              playback: "playing" as const,
              ts: Date.now(),
            },
          },
          a,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(session.mediaStateFor(a.deviceId)?.title).toBe("Track");
    expect(readings).toEqual([{ deviceId: a.deviceId, title: "Track" }]);

    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "media-stale",
            from: a.deviceId,
            ts: Date.now(),
            payload: {
              type: "media_state" as const,
              title: "Old",
              artist: "",
              album: "",
              playback: "paused" as const,
              ts: Date.now() - 180_000,
            },
          },
          a,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(session.mediaStateFor(a.deviceId)?.title).toBe("Track");
    expect(readings).toHaveLength(1);
  });

  test("stores fresh phone_quick_state and drops stale", async () => {
    const readings: Array<{ deviceId: string; torch: boolean }> = [];
    const { session, desk } = harness({
      onPhoneQuickState: (deviceId, state) => {
        readings.push({ deviceId, torch: state.torch });
      },
    });
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "quick-1",
            from: a.deviceId,
            ts: Date.now(),
            payload: {
              type: "phone_quick_state" as const,
              torch: true,
              dnd: false,
              ringerMode: "normal" as const,
              volumePercent: 40,
              ts: Date.now(),
            },
          },
          a,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(session.phoneQuickStateFor(a.deviceId)?.torch).toBe(true);
    expect(readings).toEqual([{ deviceId: a.deviceId, torch: true }]);

    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "quick-stale",
            from: a.deviceId,
            ts: Date.now(),
            payload: {
              type: "phone_quick_state" as const,
              torch: false,
              dnd: true,
              ringerMode: "silent" as const,
              ts: Date.now() - 180_000,
            },
          },
          a,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(session.phoneQuickStateFor(a.deviceId)?.torch).toBe(true);
    expect(readings).toHaveLength(1);
  });

  test("forwards notification_mirror reply metadata to the handler", async () => {
    const mirrored: Array<{
      title: string;
      notificationKey?: string;
      canReply?: boolean;
      from: string;
    }> = [];
    const { session, desk } = harness({
      onNotificationMirror: (note, from) => {
        mirrored.push({
          title: note.title,
          notificationKey: note.notificationKey,
          canReply: note.canReply,
          from,
        });
      },
    });
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "notif-1",
            from: a.deviceId,
            ts: Date.now(),
            payload: {
              type: "notification_mirror" as const,
              title: "Ada",
              body: "hello",
              packageName: "com.example.chat",
              when: 1,
              notificationKey: "k1",
              canReply: true,
            },
          },
          a,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(mirrored).toEqual([
      {
        title: "Ada",
        notificationKey: "k1",
        canReply: true,
        from: a.deviceId,
      },
    ]);
  });

  test("sends notification_reply to the originating phone", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    session.setActivePeer(a.deviceId);
    await identifyOn(session, a, desk, 9);
    await session.sendNotificationReply(
      {
        notificationKey: "k1",
        text: "on my way",
        packageName: "com.example.chat",
      },
      a.deviceId,
    );
    expect(sent).toHaveLength(1);
    const frame = parseFrame(sent[0]?.message ?? "");
    expect(frame).not.toBeNull();
    if (!frame) return;
    const opened = decryptFrame(frame, a, peerKeys(desk));
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.body.payload).toEqual({
      type: "notification_reply",
      notificationKey: "k1",
      text: "on my way",
      packageName: "com.example.chat",
    });
    expect(opened.body.to).toBe(a.deviceId);
  });

  test("forwards sanitized notification_mirror actions to the handler", async () => {
    const mirrored: Array<{
      title: string;
      actions?: Array<{ index: number; label: string }>;
    }> = [];
    const { session, desk } = harness({
      onNotificationMirror: (note) => {
        mirrored.push({ title: note.title, actions: note.actions });
      },
    });
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "notif-actions",
            from: a.deviceId,
            ts: Date.now(),
            payload: {
              type: "notification_mirror" as const,
              title: "Ada",
              body: "hello",
              when: 1,
              notificationKey: "k1",
              actions: [
                { index: 1, label: " Mark read " },
                { index: 2, label: "Mute" },
              ],
            },
          },
          a,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(mirrored).toEqual([
      {
        title: "Ada",
        actions: [
          { index: 1, label: "Mark read" },
          { index: 2, label: "Mute" },
        ],
      },
    ]);
  });

  test("forwards notification_dismissed to the handler", async () => {
    const dismissed: Array<{ notificationKey: string; from: string }> = [];
    const { session, desk } = harness({
      onNotificationDismissed: (note, from) => {
        dismissed.push({ notificationKey: note.notificationKey, from });
      },
    });
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "notif-gone",
            from: a.deviceId,
            ts: Date.now(),
            payload: {
              type: "notification_dismissed" as const,
              notificationKey: "k1",
              packageName: "com.example.chat",
            },
          },
          a,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(dismissed).toEqual([{ notificationKey: "k1", from: a.deviceId }]);
  });

  test("drops inbound notification_action and notification_dismiss", async () => {
    const { session, desk, logs } = harness();
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "notif-act",
            from: a.deviceId,
            ts: Date.now(),
            payload: {
              type: "notification_action" as const,
              notificationKey: "k1",
              actionIndex: 0,
              label: "Open",
            },
          },
          a,
          peerKeys(desk),
        ),
      ),
      4,
    );
    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "notif-dis",
            from: a.deviceId,
            ts: Date.now(),
            payload: {
              type: "notification_dismiss" as const,
              notificationKey: "k1",
            },
          },
          a,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(logs).toContain("drop: notification_action is phone-only");
    expect(logs).toContain("drop: notification_dismiss is phone-only");
  });

  test("sends notification_action and notification_dismiss to the originator", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    session.setActivePeer(a.deviceId);
    await identifyOn(session, a, desk, 9);
    await session.sendNotificationAction(
      {
        notificationKey: "k1",
        actionIndex: 1,
        label: "Mark read",
        packageName: "com.example.chat",
      },
      a.deviceId,
    );
    expect(sent).toHaveLength(1);
    const actionFrame = parseFrame(sent[0]?.message ?? "");
    expect(actionFrame).not.toBeNull();
    if (!actionFrame) return;
    const openedAction = decryptFrame(actionFrame, a, peerKeys(desk));
    expect(openedAction.ok).toBe(true);
    if (!openedAction.ok) return;
    expect(openedAction.body.payload).toEqual({
      type: "notification_action",
      notificationKey: "k1",
      actionIndex: 1,
      label: "Mark read",
      packageName: "com.example.chat",
    });
    expect(openedAction.body.to).toBe(a.deviceId);

    sent.length = 0;
    await session.sendNotificationDismiss(
      { notificationKey: "k1", packageName: "com.example.chat" },
      a.deviceId,
    );
    expect(sent).toHaveLength(1);
    const dismissFrame = parseFrame(sent[0]?.message ?? "");
    expect(dismissFrame).not.toBeNull();
    if (!dismissFrame) return;
    const openedDismiss = decryptFrame(dismissFrame, a, peerKeys(desk));
    expect(openedDismiss.ok).toBe(true);
    if (!openedDismiss.ok) return;
    expect(openedDismiss.body.payload).toEqual({
      type: "notification_dismiss",
      notificationKey: "k1",
      packageName: "com.example.chat",
    });
    expect(openedDismiss.body.to).toBe(a.deviceId);
  });

  test("seals outbound frames for the active peer only", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);
    session.setActivePeer(a.deviceId);
    // A identifies itself on connect, so the send can be socket-targeted.
    await identifyOn(session, a, desk, 3);

    await session.sendClipboard("hello");

    expect(sent).toHaveLength(1);
    expect(sent[0].cmd).toBe("ws_send_to");
    expect(sent[0].connId).toBe(3);
    const frame = parseFrame(sent[0].message);
    expect(frame?.from).toBe(desk.deviceId);

    // Opens with the active peer's keys…
    expect(decryptFrame(frame!, a, peerKeys(desk))).toMatchObject({ ok: true });
    // …and fails with the other paired device's keys.
    expect(decryptFrame(frame!, b, peerKeys(desk)).ok).toBe(false);
  });

  test("sendClipboardTo seals for the named peer without switching active", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);
    session.setActivePeer(a.deviceId);
    await identifyOn(session, a, desk, 3);
    await identifyOn(session, b, desk, 8);

    await session.sendClipboardTo(b.deviceId, "routed");

    expect(sent).toHaveLength(1);
    expect(sent[0].cmd).toBe("ws_send_to");
    expect(sent[0].connId).toBe(8);
    const frame = parseFrame(sent[0].message);
    expect(decryptFrame(frame!, b, peerKeys(desk))).toMatchObject({ ok: true });
    expect(decryptFrame(frame!, a, peerKeys(desk)).ok).toBe(false);
  });

  test("switching the active peer re-targets outbound frames", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);
    session.setActivePeer(a.deviceId);
    // Both devices identify themselves as soon as they connect.
    await identifyOn(session, a, desk, 3);
    await identifyOn(session, b, desk, 8);

    await session.sendClipboard("one");
    session.setActivePeer(b.deviceId);
    await session.sendClipboard("two");

    expect(sent).toHaveLength(2);
    expect(sent[0].cmd).toBe("ws_send_to");
    expect(sent[0].connId).toBe(3);
    expect(sent[1].cmd).toBe("ws_send_to");
    expect(sent[1].connId).toBe(8);
    const second = parseFrame(sent[1].message);
    expect(decryptFrame(second!, b, peerKeys(desk))).toMatchObject({
      ok: true,
    });
    expect(decryptFrame(second!, a, peerKeys(desk)).ok).toBe(false);
  });

  test("sends to the socket the active peer was heard on", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);
    session.setActivePeer(b.deviceId);

    // B's frames arrive on conn 9 — after A connected on conn 3, so
    // "latest wins" would have picked the wrong socket.
    const frame = encryptFrame(
      {
        v: 1,
        id: "abc",
        from: b.deviceId,
        ts: Date.now(),
        payload: clipPayload("hi"),
      },
      b,
      peerKeys(desk),
    );
    await session.handleIncomingRaw(serializeFrame(frame), 9);
    expect(session.connIdFor(b.deviceId)).toBe(9);

    await session.sendClipboard("to laptop");
    expect(sent).toHaveLength(1);
    expect(sent[0].cmd).toBe("ws_send_to");
    expect(sent[0].connId).toBe(9);
  });

  test("falls back to ws_send when the socket mapping is unknown", async () => {
    const { session } = harness();
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    session.setActivePeer(a.deviceId);

    // No inbound frame yet, so no conn id is known.
    await session.sendClipboard("hello");
    expect(sent).toHaveLength(1);
    expect(sent[0].cmd).toBe("ws_send");
  });

  test("forgetConn drops the mapping so the next send uses ws_send", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    session.setActivePeer(a.deviceId);

    const frame = encryptFrame(
      {
        v: 1,
        id: "abc",
        from: a.deviceId,
        ts: Date.now(),
        payload: clipPayload("hi"),
      },
      a,
      peerKeys(desk),
    );
    await session.handleIncomingRaw(serializeFrame(frame), 4);
    expect(session.connIdFor(a.deviceId)).toBe(4);

    session.forgetConn(4);
    expect(session.connIdFor(a.deviceId)).toBeUndefined();
    await session.sendClipboard("again");
    expect(sent.at(-1)?.cmd).toBe("ws_send");
  });

  test("a dead socket falls back to the relay instead of another device", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);
    session.setActivePeer(a.deviceId);
    session.setRelaySender((raw) => relaySent.push(raw));

    const frame = encryptFrame(
      {
        v: 1,
        id: "abc",
        from: a.deviceId,
        ts: Date.now(),
        payload: clipPayload("hi"),
      },
      a,
      peerKeys(desk),
    );
    await session.handleIncomingRaw(serializeFrame(frame), 6);

    failSendTo = true;
    await session.sendClipboard("via relay");

    expect(relaySent).toHaveLength(1);
    // The mapping is cleared so we do not keep hitting the dead socket.
    expect(session.connIdFor(a.deviceId)).toBeUndefined();
    // Crucially, the frame never went to B's socket.
    expect(sent).toEqual([]);
  });

  test("relay fallback covers share, find-phone and notes — not only clipboard", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);
    session.setActivePeer(a.deviceId);
    session.setRelaySender((raw) => relaySent.push(raw));

    // Map A to a socket, then kill it so every send must use the relay.
    await identifyOn(session, a, desk, 6);
    failSendTo = true;

    await session.sendShareUrl("https://example.com/shared");
    await session.sendFindPhone(5_000);
    await session.sendNoteUpsert({
      id: "n1",
      title: "t",
      body: "b",
      updatedAt: 1,
    });

    // share + find (active) + note sealed once per paired peer (A and B).
    expect(relaySent).toHaveLength(4);
    expect(sent).toEqual([]);
    const expectPeer = (raw: string | undefined, keys: typeof a) => {
      expect(raw).toBeDefined();
      const sealed = parseFrame(raw as string);
      expect(sealed).not.toBeNull();
      expect(decryptFrame(sealed!, keys, peerKeys(desk))).toMatchObject({
        ok: true,
      });
    };
    expectPeer(relaySent[0], a);
    expectPeer(relaySent[1], a);
    expectPeer(relaySent[2], a);
    expectPeer(relaySent[3], b);
  });

  test("never uses ws_send when another device's socket is ambiguous", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);
    // A is selected but has never been heard on a socket; B has.
    session.setActivePeer(a.deviceId);
    session.setRelaySender((raw) => relaySent.push(raw));

    const frame = encryptFrame(
      {
        v: 1,
        id: "abc",
        from: b.deviceId,
        ts: Date.now(),
        payload: clipPayload("hi"),
      },
      b,
      peerKeys(desk),
    );
    await session.handleIncomingRaw(serializeFrame(frame), 8);

    await session.sendClipboard("to phone");
    // Not B's socket, and not the ambiguous ws_send.
    expect(sent).toEqual([]);
    expect(relaySent).toHaveLength(1);
  });

  test("rejects rather than guessing an ambiguous LAN target", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);
    session.setActivePeer(a.deviceId);

    const frame = encryptFrame(
      {
        v: 1,
        id: "abc",
        from: b.deviceId,
        ts: Date.now(),
        payload: clipPayload("hi"),
      },
      b,
      peerKeys(desk),
    );
    await session.handleIncomingRaw(serializeFrame(frame), 8);

    // Bun types `toThrow` as void, so `await expect(...).rejects.toThrow`
    // trips await-thenable; assert the rejection via try/catch instead.
    let thrown: unknown;
    try {
      await session.sendClipboard("to phone");
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toContain("active device socket unknown");
  });

  test("removePeer drops the socket mapping", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    session.setActivePeer(a.deviceId);

    const frame = encryptFrame(
      {
        v: 1,
        id: "abc",
        from: a.deviceId,
        ts: Date.now(),
        payload: clipPayload("hi"),
      },
      a,
      peerKeys(desk),
    );
    await session.handleIncomingRaw(serializeFrame(frame), 2);
    expect(session.connIdFor(a.deviceId)).toBe(2);

    session.removePeer(a.deviceId);
    expect(session.connIdFor(a.deviceId)).toBeUndefined();
    expect(session.peerIds).toEqual([]);
  });

  test("pair requests remember the socket they arrived on", async () => {
    const { session } = harness();
    const a = generateDeviceKeys();
    // Pairing payloads are cleartext handshakes; the parser accepts this
    // minimal shape.
    const handshake = JSON.stringify({
      v: 1,
      kind: "involvex-sync-pair-request",
      device: {
        deviceId: a.deviceId,
        name: "Phone",
        type: "android",
        ed25519PublicKey: a.ed25519.publicKey,
        x25519PublicKey: a.x25519.publicKey,
      },
    });
    await session.handleIncomingRaw(handshake, 11);
    expect(session.connIdFor(a.deviceId)).toBe(11);
  });

  test("SAS accept waits for pair-confirm on the same socket", async () => {
    const confirms: string[] = [];
    const a = generateDeviceKeys();
    const request = {
      v: 1 as const,
      kind: "involvex-sync-pair-request" as const,
      device: {
        deviceId: a.deviceId,
        name: "Phone",
        type: "android" as const,
        ed25519PublicKey: a.ed25519.publicKey,
        x25519PublicKey: a.x25519.publicKey,
      },
    };
    const desk = generateDeviceKeys();
    const s = new SyncSession(stored(desk, "Desk"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onLog: () => {},
      onPairConfirm: (c) => {
        confirms.push(c.deviceId);
      },
    });
    await s.handleIncomingRaw(JSON.stringify(request), 22);
    sent.length = 0;
    await s.acceptPair(request, "192.168.1.2", 17391, { awaitConfirm: true });
    expect(
      sent.some((m) => m.message.includes("involvex-sync-pair-accept")),
    ).toBe(true);
    expect(sent.every((m) => m.connId === 22)).toBe(true);
    sent.length = 0;
    await s.handleIncomingRaw(
      JSON.stringify({
        v: 1,
        kind: "involvex-sync-pair-confirm",
        deviceId: a.deviceId,
      }),
      22,
    );
    expect(confirms).toEqual([a.deviceId]);
  });

  test("decrypts inbound frames from any known peer, not just the active one", async () => {
    const { session, clips, logs, desk } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);
    session.setActivePeer(a.deviceId);

    const frame = encryptFrame(
      {
        v: 1,
        id: "abc",
        from: b.deviceId,
        ts: Date.now(),
        payload: clipPayload("from laptop"),
      },
      b,
      peerKeys(desk),
    );
    await session.handleIncomingRaw(serializeFrame(frame));
    expect(clips).toEqual([{ text: "from laptop", from: b.deviceId }]);
    expect(logs.filter((l) => l.startsWith("drop:"))).toEqual([]);
  });

  test("drops frames addressed to another device", async () => {
    const { session, clips, logs, desk } = harness();
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);
    const frame = encryptFrame(
      {
        v: 1,
        id: "abc",
        from: a.deviceId,
        // Not this desktop's id.
        to: "someone-else",
        ts: Date.now(),
        payload: clipPayload("misfiled"),
      },
      a,
      peerKeys(desk),
    );
    await session.handleIncomingRaw(serializeFrame(frame));
    expect(clips).toEqual([]);
    expect(logs.some((l) => l.includes("addressed to someone-else"))).toBe(
      true,
    );
  });

  test("drops frames from an unknown sender", async () => {
    const { session, clips, logs, desk } = harness();
    const known = generateDeviceKeys();
    const stranger = generateDeviceKeys();
    session.setPeers([peer(known, "Phone")]);

    const frame = encryptFrame(
      {
        v: 1,
        id: "abc",
        from: stranger.deviceId,
        ts: Date.now(),
        payload: clipPayload("who?"),
      },
      stranger,
      peerKeys(desk),
    );
    await session.handleIncomingRaw(serializeFrame(frame));
    expect(clips).toEqual([]);
    expect(logs.some((l) => l.includes("unknown sender"))).toBe(true);
  });

  test("removing the active peer falls back to the remaining one", () => {
    const { session } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);
    expect(session.activeDeviceId).toBe(a.deviceId);

    session.removePeer(a.deviceId);
    expect(session.activeDeviceId).toBe(b.deviceId);
    expect(session.peerIds).toEqual([b.deviceId]);

    session.clearPeer();
    expect(session.peerIds).toEqual([]);
    expect(session.activeDeviceId).toBeNull();
  });

  test("re-pairing an existing device keeps its position", () => {
    const { session } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);

    // addPeer with active=false must not steal the active slot.
    session.addPeer(peer(a, "Phone renamed"), false);
    expect(session.peerIds).toEqual([a.deviceId, b.deviceId]);
    expect(session.activeDeviceId).toBe(a.deviceId);

    // …and an explicit active switch does.
    session.addPeer(peer(b, "Laptop"), true);
    expect(session.activeDeviceId).toBe(b.deviceId);
  });

  test("notes/secrets/vault fan out to every connected peer", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);
    session.setActivePeer(a.deviceId);

    for (const [keys, connId] of [
      [a, 3],
      [b, 4],
    ] as const) {
      await identifyOn(session, keys, desk, connId);
    }

    await session.sendNoteUpsert({
      id: "n1",
      title: "t",
      body: "b",
      updatedAt: 1,
    });
    expect(sent).toHaveLength(2);
    expect(sent.map((s) => s.connId).sort()).toEqual([3, 4]);

    for (const entry of sent) {
      const frame = parseFrame(entry.message);
      expect(frame).not.toBeNull();
      if (!frame) continue;
      const target = entry.connId === 3 ? a : b;
      const other = entry.connId === 3 ? b : a;
      const opened = decryptFrame(frame, target, peerKeys(desk));
      expect(opened).toMatchObject({
        ok: true,
        body: {
          to: target.deviceId,
          payload: { type: "note_upsert", id: "n1" },
        },
      });
      // Wrong peer cannot open the other's sealed copy.
      expect(decryptFrame(frame, other, peerKeys(desk)).ok).toBe(false);
    }

    sent.length = 0;
    await session.sendVaultKeyShare("a".repeat(64));
    expect(sent).toHaveLength(2);
    expect(sent.map((s) => s.connId).sort()).toEqual([3, 4]);

    sent.length = 0;
    await session.sendSecretUpsert({
      id: "s1",
      updatedAt: 2,
      ciphertext: "c",
      nonce: "n",
      meta: { label: "x", kind: "password" },
    });
    expect(sent).toHaveLength(2);

    sent.length = 0;
    await session.sendNoteDelete({ id: "n1", updatedAt: 3 });
    await session.sendSecretDelete({ id: "s1", updatedAt: 4 });
    expect(sent).toHaveLength(4);
  });

  test("onPeerOnline fires once when a paired device's socket is mapped", async () => {
    const online: string[] = [];
    const desk = generateDeviceKeys();
    const session = new SyncSession(stored(desk, "Desk"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onLog: () => {},
      onPeerOnline: (deviceId) => {
        online.push(deviceId);
      },
    });
    const a = generateDeviceKeys();
    session.setPeers([peer(a, "Phone")]);

    const ping = (id: string, connId: number) =>
      session.handleIncomingRaw(
        serializeFrame(
          encryptFrame(
            {
              v: 1,
              id,
              from: a.deviceId,
              ts: Date.now(),
              payload: pingPayload(),
            },
            a,
            peerKeys(desk),
          ),
        ),
        connId,
      );

    await ping("p1", 5);
    expect(online).toEqual([a.deviceId]);

    // Same socket again: no second fire.
    await ping("p2", 5);
    expect(online).toEqual([a.deviceId]);

    // Remap to a new conn id: fires again.
    await ping("p3", 9);
    expect(online).toEqual([a.deviceId, a.deviceId]);
  });

  test("targeted note upsert reaches only the named conn id", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);
    session.setActivePeer(a.deviceId);

    for (const [keys, connId] of [
      [a, 3],
      [b, 4],
    ] as const) {
      await identifyOn(session, keys, desk, connId);
    }

    sent.length = 0;
    await session.sendNoteUpsertTo(b.deviceId, {
      id: "n-only-b",
      title: "for b",
      body: "x",
      updatedAt: 1,
    });
    expect(sent).toHaveLength(1);
    expect(sent[0].connId).toBe(4);
    const frame = parseFrame(sent[0].message);
    expect(frame).not.toBeNull();
    if (!frame) return;
    const opened = decryptFrame(frame, b, peerKeys(desk));
    expect(opened).toMatchObject({
      ok: true,
      body: {
        to: b.deviceId,
        payload: { type: "note_upsert", id: "n-only-b" },
      },
    });
    expect(decryptFrame(frame, a, peerKeys(desk)).ok).toBe(false);
  });

  test("shared fan-out skips offline peers and still reaches live ones", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);
    session.setActivePeer(a.deviceId);
    // Only A has a live socket mapping.
    await identifyOn(session, a, desk, 9);

    await session.sendNoteUpsert({
      id: "n2",
      title: "only a",
      body: "x",
      updatedAt: 1,
    });
    expect(sent).toHaveLength(1);
    expect(sent[0].connId).toBe(9);
    const frame = parseFrame(sent[0].message);
    expect(frame).not.toBeNull();
    if (!frame) return;
    const opened = decryptFrame(frame, a, peerKeys(desk));
    expect(opened).toMatchObject({
      ok: true,
      body: { to: a.deviceId, payload: { type: "note_upsert" } },
    });
  });

  test("shared fan-out uses each peer's relay room when LAN is down", async () => {
    const { session, desk } = harness();
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    session.setPeers([peer(a, "Phone"), peer(b, "Laptop")]);
    session.setActivePeer(a.deviceId);
    const byPeer = new Map<string, string[]>();
    session.setRelaySenders(
      new Map([
        [
          a.deviceId,
          (raw) => {
            const list = byPeer.get(a.deviceId) ?? [];
            list.push(raw);
            byPeer.set(a.deviceId, list);
          },
        ],
        [
          b.deviceId,
          (raw) => {
            const list = byPeer.get(b.deviceId) ?? [];
            list.push(raw);
            byPeer.set(b.deviceId, list);
          },
        ],
      ]),
    );

    await session.sendNoteUpsert({
      id: "n3",
      title: "relay",
      body: "both",
      updatedAt: 1,
    });

    expect(sent).toEqual([]);
    const aFrames = byPeer.get(a.deviceId) ?? [];
    const bFrames = byPeer.get(b.deviceId) ?? [];
    expect(aFrames).toHaveLength(1);
    expect(bFrames).toHaveLength(1);
    for (const [peerKeysLocal, raw] of [
      [a, aFrames[0]] as const,
      [b, bFrames[0]] as const,
    ]) {
      expect(raw).toBeDefined();
      const frame = parseFrame(raw ?? "");
      expect(frame).not.toBeNull();
      if (!frame) continue;
      expect(decryptFrame(frame, peerKeysLocal, peerKeys(desk))).toMatchObject({
        ok: true,
        body: {
          to: peerKeysLocal.deviceId,
          payload: { type: "note_upsert" },
        },
      });
    }
  });

  test("caps concurrent file assemblers at 3 and drops the oldest", async () => {
    const { session, desk, logs } = harness();
    const phone = generateDeviceKeys();
    session.setPeers([peer(phone, "Phone")]);
    session.setActivePeer(phone.deviceId);

    const offer = (transferId: string) =>
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: transferId,
            from: phone.deviceId,
            ts: Date.now(),
            payload: {
              type: "file_offer" as const,
              transferId,
              name: `${transferId}.bin`,
              mimeType: "application/octet-stream",
              size: 64,
              totalChunks: 1,
            },
          },
          phone,
          peerKeys(desk),
        ),
      );

    await session.handleIncomingRaw(offer("t1"), 1);
    await session.handleIncomingRaw(offer("t2"), 1);
    await session.handleIncomingRaw(offer("t3"), 1);
    expect(session.assemblerCount()).toBe(3);

    await session.handleIncomingRaw(offer("t4"), 1);
    expect(session.assemblerCount()).toBe(3);
    expect(logs.some((l) => l.includes("drop oldest transfer t1"))).toBe(true);

    // Replacing the same transferId does not grow past the cap.
    await session.handleIncomingRaw(offer("t4"), 1);
    expect(session.assemblerCount()).toBe(3);
  });

  test("matching file_offer resumes a partial transfer instead of wiping it", async () => {
    const { session, desk, logs } = harness();
    const phone = generateDeviceKeys();
    session.setPeers([peer(phone, "Phone")]);
    session.setActivePeer(phone.deviceId);
    await identifyOn(session, phone, desk, 1);

    const bytes = new Uint8Array(FILE_CHUNK_BYTES + 40);
    for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
    const chunk0 = toBase64(bytes.subarray(0, FILE_CHUNK_BYTES));
    const offerBody = {
      v: 1 as const,
      id: "offer-resume",
      from: phone.deviceId,
      ts: Date.now(),
      payload: {
        type: "file_offer" as const,
        transferId: "resume-1",
        name: "resume.bin",
        mimeType: "application/octet-stream",
        size: bytes.byteLength,
        totalChunks: 2,
        hash: hashBytes(bytes),
      },
    };
    await session.handleIncomingRaw(
      serializeFrame(encryptFrame(offerBody, phone, peerKeys(desk))),
      1,
    );
    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "chunk-0",
            from: phone.deviceId,
            ts: Date.now(),
            payload: {
              type: "file_chunk" as const,
              transferId: "resume-1",
              index: 0,
              dataBase64: chunk0,
            },
          },
          phone,
          peerKeys(desk),
        ),
      ),
      1,
    );
    expect(session.inboundTransfers()[0]?.percent).toBe(50);

    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            ...offerBody,
            id: "offer-resume-2",
            payload: { ...offerBody.payload, offset: FILE_CHUNK_BYTES },
          },
          phone,
          peerKeys(desk),
        ),
      ),
      1,
    );
    expect(session.assemblerCount()).toBe(1);
    expect(session.inboundTransfers()[0]?.percent).toBe(50);
    expect(logs.some((l) => l.includes("file resume resume.bin"))).toBe(true);
  });

  test("LAN only for files rejects a relay-only send", async () => {
    const { session } = harness();
    const phone = generateDeviceKeys();
    const laptop = generateDeviceKeys();
    session.setPeers([peer(phone, "Phone"), peer(laptop, "Laptop")]);
    session.setActivePeer(phone.deviceId);
    session.setRelaySender((raw) => relaySent.push(raw));
    session.setFilePolicy({ lanOnly: true, relayBytesPerSec: 0 });
    let lanOnlyError = "";
    try {
      await session.sendFile({
        name: "a.bin",
        mimeType: "application/octet-stream",
        data: new Uint8Array([1, 2, 3]),
      });
    } catch (e) {
      lanOnlyError = e instanceof Error ? e.message : String(e);
    }
    expect(lanOnlyError).toMatch(/LAN only for files/);
    expect(relaySent).toEqual([]);
  });

  test("rejects oversized single-shot file_transfer before decode", async () => {
    const logs: string[] = [];
    const files: string[] = [];
    const desk = generateDeviceKeys();
    const session = new SyncSession(stored(desk, "Desk"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onFileTransfer: (file) => {
        files.push(file.name);
      },
      onLog: (line) => logs.push(line),
    });
    const phone = generateDeviceKeys();
    session.setPeers([peer(phone, "Phone")]);
    session.setActivePeer(phone.deviceId);

    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "big",
            from: phone.deviceId,
            ts: Date.now(),
            payload: {
              type: "file_transfer" as const,
              name: "huge.bin",
              mimeType: "application/octet-stream",
              size: 10 * 1024 * 1024,
              dataBase64: "AAAA",
            },
          },
          phone,
          peerKeys(desk),
        ),
      ),
      1,
    );
    expect(files).toHaveLength(0);
    expect(logs.some((l) => l.includes("drop: file_transfer size"))).toBe(true);
  });
});

describe("photo list payloads", () => {
  test("sends photo_list_request and forwards a sanitized photo_list", async () => {
    const lists: Array<{ requestId: string; total: number }> = [];
    const { session, desk } = harness({
      onPhotoList: (list) => {
        lists.push({ requestId: list.requestId, total: list.total });
      },
    });
    const phone = generateDeviceKeys();
    session.setPeers([peer(phone, "Phone")]);
    session.setActivePeer(phone.deviceId);
    await identifyOn(session, phone, desk, 4);
    await session.sendPhotoListRequest(
      { requestId: "req-1", offset: 0, limit: 20 },
      phone.deviceId,
    );
    expect(sent).toHaveLength(1);
    const outbound = parseFrame(sent[0]?.message ?? "");
    expect(outbound).not.toBeNull();
    if (!outbound) return;
    const openedOut = decryptFrame(outbound, phone, peerKeys(desk));
    expect(openedOut.ok).toBe(true);
    if (!openedOut.ok) return;
    expect(openedOut.body.payload).toMatchObject({
      type: "photo_list_request",
      requestId: "req-1",
      limit: 20,
    });

    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "list-1",
            from: phone.deviceId,
            ts: Date.now(),
            payload: {
              type: "photo_list",
              requestId: "req-1",
              albums: [{ id: "3", name: "Camera", count: 1 }],
              photos: [
                {
                  id: "9",
                  name: "IMG_9.jpg",
                  mimeType: "image/jpeg",
                  size: 12,
                  takenAt: 50,
                  albumId: "3",
                },
              ],
              total: 1,
            },
          },
          phone,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(lists).toEqual([{ requestId: "req-1", total: 1 }]);
  });
});

describe("sensor payloads", () => {
  test("sends location_request and forwards a sanitized location_share", async () => {
    const shares: Array<{ requestId: string; lat: number }> = [];
    const { session, desk } = harness({
      onLocationShare: (share) => {
        shares.push({ requestId: share.requestId, lat: share.lat });
      },
    });
    const phone = generateDeviceKeys();
    session.setPeers([peer(phone, "Phone")]);
    session.setActivePeer(phone.deviceId);
    await identifyOn(session, phone, desk, 4);
    await session.sendLocationRequest({ requestId: "loc-1" }, phone.deviceId);
    expect(sent).toHaveLength(1);
    const outbound = parseFrame(sent[0]?.message ?? "");
    expect(outbound).not.toBeNull();
    if (!outbound) return;
    const openedOut = decryptFrame(outbound, phone, peerKeys(desk));
    expect(openedOut.ok).toBe(true);
    if (!openedOut.ok) return;
    expect(openedOut.body.payload).toMatchObject({
      type: "location_request",
      requestId: "loc-1",
    });

    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "share-1",
            from: phone.deviceId,
            ts: Date.now(),
            payload: {
              type: "location_share",
              requestId: "loc-1",
              lat: 52.5,
              lon: 13.4,
              timestampMs: Date.now(),
            },
          },
          phone,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(shares).toEqual([{ requestId: "loc-1", lat: 52.5 }]);
  });

  test("forwards a fail-closed location_status", async () => {
    const errors: string[] = [];
    const { session, desk } = harness({
      onLocationStatus: (status) => {
        errors.push(status.error);
      },
    });
    const phone = generateDeviceKeys();
    session.setPeers([peer(phone, "Phone")]);
    session.setActivePeer(phone.deviceId);
    await identifyOn(session, phone, desk, 4);
    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "st-1",
            from: phone.deviceId,
            ts: Date.now(),
            payload: {
              type: "location_status",
              requestId: "loc-2",
              error: "location sharing disabled",
            },
          },
          phone,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(errors).toEqual(["location sharing disabled"]);
  });
});

describe("message payloads", () => {
  test("sends message_thread_request and forwards a sanitized message_thread", async () => {
    const lists: Array<{ requestId: string; total: number }> = [];
    const { session, desk } = harness({
      onMessageThread: (list) => {
        lists.push({ requestId: list.requestId, total: list.total });
      },
    });
    const phone = generateDeviceKeys();
    session.setPeers([peer(phone, "Phone")]);
    session.setActivePeer(phone.deviceId);
    await identifyOn(session, phone, desk, 4);
    await session.sendMessageThreadRequest(
      { requestId: "mt-1", offset: 0, limit: 8 },
      phone.deviceId,
    );
    expect(sent).toHaveLength(1);
    const outbound = parseFrame(sent[0]?.message ?? "");
    expect(outbound).not.toBeNull();
    if (!outbound) return;
    const openedOut = decryptFrame(outbound, phone, peerKeys(desk));
    expect(openedOut.ok).toBe(true);
    if (!openedOut.ok) return;
    expect(openedOut.body.payload).toMatchObject({
      type: "message_thread_request",
      requestId: "mt-1",
      limit: 8,
    });

    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "threads-1",
            from: phone.deviceId,
            ts: Date.now(),
            payload: {
              type: "message_thread",
              requestId: "mt-1",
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
            },
          },
          phone,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(lists).toEqual([{ requestId: "mt-1", total: 1 }]);
  });

  test("sends message_mms_fetch to the phone", async () => {
    const { session, desk } = harness({});
    const phone = generateDeviceKeys();
    session.setPeers([peer(phone, "Phone")]);
    session.setActivePeer(phone.deviceId);
    await identifyOn(session, phone, desk, 4);
    await session.sendMessageMmsFetch(
      { requestId: "mf-1", messageId: "44" },
      phone.deviceId,
    );
    expect(sent).toHaveLength(1);
    const outbound = parseFrame(sent[0]?.message ?? "");
    expect(outbound).not.toBeNull();
    if (!outbound) return;
    const openedOut = decryptFrame(outbound, phone, peerKeys(desk));
    expect(openedOut.ok).toBe(true);
    if (!openedOut.ok) return;
    expect(openedOut.body.payload).toMatchObject({
      type: "message_mms_fetch",
      requestId: "mf-1",
      messageId: "44",
    });
  });
});

describe("call payloads", () => {
  test("sends call_history_request and forwards a sanitized call_history", async () => {
    const lists: Array<{ requestId: string; total: number }> = [];
    const { session, desk } = harness({
      onCallHistory: (list) => {
        lists.push({ requestId: list.requestId, total: list.total });
      },
    });
    const phone = generateDeviceKeys();
    session.setPeers([peer(phone, "Phone")]);
    session.setActivePeer(phone.deviceId);
    await identifyOn(session, phone, desk, 4);
    await session.sendCallHistoryRequest(
      { requestId: "ch-1", offset: 0, limit: 12 },
      phone.deviceId,
    );
    expect(sent).toHaveLength(1);
    const outbound = parseFrame(sent[0]?.message ?? "");
    expect(outbound).not.toBeNull();
    if (!outbound) return;
    const openedOut = decryptFrame(outbound, phone, peerKeys(desk));
    expect(openedOut.ok).toBe(true);
    if (!openedOut.ok) return;
    expect(openedOut.body.payload).toMatchObject({
      type: "call_history_request",
      requestId: "ch-1",
      limit: 12,
    });

    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "calls-1",
            from: phone.deviceId,
            ts: Date.now(),
            payload: {
              type: "call_history",
              requestId: "ch-1",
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
            },
          },
          phone,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(lists).toEqual([{ requestId: "ch-1", total: 1 }]);
  });

  test("drops stale call_state and forwards a fresh one", async () => {
    const states: string[] = [];
    const { session, desk } = harness({
      onCallState: (state) => {
        states.push(state.state);
      },
    });
    const phone = generateDeviceKeys();
    session.setPeers([peer(phone, "Phone")]);
    session.setActivePeer(phone.deviceId);
    await identifyOn(session, phone, desk, 4);
    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "cs-stale",
            from: phone.deviceId,
            ts: Date.now(),
            payload: {
              type: "call_state",
              state: "ringing",
              direction: "in",
              number: "5550100",
              name: "Ada",
              ts: Date.now() - 180_000,
            },
          },
          phone,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(states).toEqual([]);
    await session.handleIncomingRaw(
      serializeFrame(
        encryptFrame(
          {
            v: 1,
            id: "cs-fresh",
            from: phone.deviceId,
            ts: Date.now(),
            payload: {
              type: "call_state",
              state: "ringing",
              direction: "in",
              number: "5550100",
              name: "Ada",
              ts: Date.now(),
            },
          },
          phone,
          peerKeys(desk),
        ),
      ),
      4,
    );
    expect(states).toEqual(["ringing"]);
  });
});

describe("wire frame envelope", () => {
  test("carries the sender id in cleartext", () => {
    const keys = generateDeviceKeys();
    const other = generateDeviceKeys();
    const frame = encryptFrame(
      {
        v: 1,
        id: "i",
        from: keys.deviceId,
        to: other.deviceId,
        ts: 1,
        payload: pingPayload(),
      },
      keys,
      peerKeys(other),
    );
    expect(frame.from).toBe(keys.deviceId);
    const parsed = parseFrame(serializeFrame(frame));
    expect(parsed?.from).toBe(keys.deviceId);
  });

  test("terminal_open requires LAN and inbound relay data is dropped", async () => {
    const { session } = harness();
    const phone = generateDeviceKeys();
    const laptop = generateDeviceKeys();
    session.setPeers([peer(phone, "Phone"), peer(laptop, "Laptop")]);
    session.setActivePeer(phone.deviceId);
    session.setRelaySender((raw) => relaySent.push(raw));
    let lanError = "";
    try {
      await session.sendTerminalOpen({
        sessionId: "abcd1234efgh5678",
        cols: 80,
        rows: 24,
      });
    } catch (e) {
      lanError = e instanceof Error ? e.message : String(e);
    }
    expect(lanError).toMatch(/Terminal requires LAN/);
    expect(relaySent).toEqual([]);

    const logs: string[] = [];
    const desk = generateDeviceKeys();
    const inbound = new SyncSession(stored(desk, "Desk"), {
      onShareUrl: () => {},
      onClipboard: () => {},
      onLog: (line) => logs.push(line),
      onTerminalData: () => {
        logs.push("got-data");
      },
    });
    inbound.setPeers([peer(phone, "Phone")]);
    inbound.setActivePeer(phone.deviceId);
    const dataFrame = encryptFrame(
      {
        v: 1,
        id: "term-data",
        from: phone.deviceId,
        ts: Date.now(),
        payload: {
          type: "terminal_data" as const,
          sessionId: "abcd1234efgh5678",
          data: toBase64(new TextEncoder().encode("hi")),
        },
      },
      phone,
      peerKeys(desk),
    );
    await inbound.handleIncomingRaw(serializeFrame(dataFrame));
    expect(logs.some((l) => l.includes("terminal requires LAN"))).toBe(true);
    expect(logs.includes("got-data")).toBe(false);

    await inbound.handleIncomingRaw(serializeFrame(dataFrame), 3);
    expect(logs.includes("got-data")).toBe(true);
  });
});
