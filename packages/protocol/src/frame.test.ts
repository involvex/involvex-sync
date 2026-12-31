import { describe, expect, test } from "bun:test";
import { generateDeviceKeys } from "./crypto";
import {
  clipboardHistoryDeleteBody,
  clipboardHistoryUpsertBody,
  decryptFrame,
  deviceStatusBody,
  encryptFrame,
  mediaControlBody,
  mediaStateBody,
  phoneControlBody,
  phoneQuickStateBody,
  speakTextBody,
  notificationActionBody,
  notificationDismissBody,
  notificationDismissedBody,
  notificationMirrorBody,
  notificationReplyBody,
  fileOfferBody,
  fileTransferBody,
  photoFetchBody,
  photoListBody,
  photoListRequestBody,
  photoStatusBody,
  parseFrame,
  serializeFrame,
  shareUrlBody,
} from "./frame";
import {
  DEVICE_STATUS_MAX_AGE_MS,
  MAX_CLIPBOARD_HISTORY_TEXT_CHARS,
  MAX_SPEAK_TEXT_CHARS,
  MAX_NOTIFICATION_ACTION_LABEL_CHARS,
  MAX_NOTIFICATION_ACTIONS,
  MAX_NOTIFICATION_KEY_CHARS,
  MAX_NOTIFICATION_REPLY_CHARS,
  clampBatteryPercent,
  isFreshDeviceStatus,
  isFreshMediaState,
  isFreshPhoneQuickState,
  isMediaControlAction,
  isNotificationActionIndex,
  isPhoneControlAction,
  parseControlPercent,
  sanitizeMediaState,
  sanitizeNotificationActions,
  sanitizePhoneQuickState,
  MAX_MEDIA_FIELD_CHARS,
} from "./types";
import { ChunkAssembler } from "./transfer";
import {
  buildPairAccept,
  buildPairConfirm,
  buildPairReject,
  buildPairRequest,
  buildPairingPayload,
  pairingQrText,
  pairingSas,
  parsePairHandshake,
  parsePairingQr,
} from "./pairing";

describe("frame encrypt/decrypt", () => {
  test("phone → desktop share_url roundtrip", () => {
    const phone = generateDeviceKeys();
    const desktop = generateDeviceKeys();

    const body = shareUrlBody(phone.deviceId, "https://github.com/involvex");
    expect(body).not.toBeNull();
    if (!body) return;

    const peerDesktop = {
      deviceId: desktop.deviceId,
      ed25519PublicKey: desktop.ed25519.publicKey,
      x25519PublicKey: desktop.x25519.publicKey,
    };
    const peerPhone = {
      deviceId: phone.deviceId,
      ed25519PublicKey: phone.ed25519.publicKey,
      x25519PublicKey: phone.x25519.publicKey,
    };

    const frame = encryptFrame(body, phone, peerDesktop);
    const wire = serializeFrame(frame);
    const parsed = parseFrame(wire);
    expect(parsed).not.toBeNull();
    if (!parsed) return;

    const result = decryptFrame(parsed, desktop, peerPhone);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.body.payload.type).toBe("share_url");
    if (result.body.payload.type === "share_url") {
      expect(result.body.payload.url).toBe("https://github.com/involvex");
    }
  });

  test("rejects bad signature", () => {
    const phone = generateDeviceKeys();
    const desktop = generateDeviceKeys();
    const body = shareUrlBody(phone.deviceId, "https://example.com");
    if (!body) throw new Error("body");
    const frame = encryptFrame(body, phone, {
      deviceId: desktop.deviceId,
      ed25519PublicKey: desktop.ed25519.publicKey,
      x25519PublicKey: desktop.x25519.publicKey,
    });
    frame.signature = "00".repeat(64);
    const result = decryptFrame(frame, desktop, {
      deviceId: phone.deviceId,
      ed25519PublicKey: phone.ed25519.publicKey,
      x25519PublicKey: phone.x25519.publicKey,
    });
    expect(result.ok).toBe(false);
  });

  test("rejects unsafe url in shareUrlBody", () => {
    const phone = generateDeviceKeys();
    expect(shareUrlBody(phone.deviceId, "javascript:alert(1)")).toBeNull();
  });

  test("share_url timestampSeconds roundtrips; omit stays omit", () => {
    const phone = generateDeviceKeys();
    const desktop = generateDeviceKeys();
    const withTs = shareUrlBody(
      phone.deviceId,
      "https://youtu.be/dQw4w9wgGcQ",
      desktop.deviceId,
      90,
    );
    expect(withTs).not.toBeNull();
    if (!withTs) return;
    expect(withTs.payload.type).toBe("share_url");
    if (withTs.payload.type === "share_url") {
      expect(withTs.payload.timestampSeconds).toBe(90);
    }

    const frame = encryptFrame(withTs, phone, {
      deviceId: desktop.deviceId,
      ed25519PublicKey: desktop.ed25519.publicKey,
      x25519PublicKey: desktop.x25519.publicKey,
    });
    const opened = decryptFrame(frame, desktop, {
      deviceId: phone.deviceId,
      ed25519PublicKey: phone.ed25519.publicKey,
      x25519PublicKey: phone.x25519.publicKey,
    });
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.body.payload.type).toBe("share_url");
    if (opened.body.payload.type === "share_url") {
      expect(opened.body.payload.url).toBe("https://youtu.be/dQw4w9wgGcQ");
      expect(opened.body.payload.timestampSeconds).toBe(90);
    }

    const bare = shareUrlBody(phone.deviceId, "https://example.com");
    expect(bare).not.toBeNull();
    if (!bare || bare.payload.type !== "share_url") return;
    expect(bare.payload.timestampSeconds).toBeUndefined();
  });

  test("shareUrlBody rejects negative and NaN timestamps", () => {
    const phone = generateDeviceKeys();
    expect(
      shareUrlBody(phone.deviceId, "https://example.com", undefined, -1),
    ).toBeNull();
    expect(
      shareUrlBody(
        phone.deviceId,
        "https://example.com",
        undefined,
        Number.NaN,
      ),
    ).toBeNull();
  });

  test("file_transfer relativePath roundtrips; omit stays omit", () => {
    const phone = generateDeviceKeys();
    const desktop = generateDeviceKeys();
    const peerDesktop = {
      deviceId: desktop.deviceId,
      ed25519PublicKey: desktop.ed25519.publicKey,
      x25519PublicKey: desktop.x25519.publicKey,
    };
    const peerPhone = {
      deviceId: phone.deviceId,
      ed25519PublicKey: phone.ed25519.publicKey,
      x25519PublicKey: phone.x25519.publicKey,
    };

    const withPath = fileTransferBody(phone.deviceId, {
      name: "a.pdf",
      mimeType: "application/pdf",
      dataBase64: "QQ==",
      size: 1,
      relativePath: "notes/2026/a.pdf",
    });
    const frame = encryptFrame(withPath, phone, peerDesktop);
    const opened = decryptFrame(
      parseFrame(serializeFrame(frame))!,
      desktop,
      peerPhone,
    );
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.body.payload.type).toBe("file_transfer");
    if (opened.body.payload.type === "file_transfer") {
      expect(opened.body.payload.relativePath).toBe("notes/2026/a.pdf");
      expect(opened.body.payload.name).toBe("a.pdf");
    }

    const bare = fileTransferBody(phone.deviceId, {
      name: "b.pdf",
      mimeType: "application/pdf",
      dataBase64: "Qg==",
      size: 1,
    });
    expect(
      bare.payload.type === "file_transfer" &&
        bare.payload.relativePath === undefined,
    ).toBe(true);

    const offer = fileOfferBody(phone.deviceId, {
      transferId: "t1",
      name: "a.pdf",
      mimeType: "application/pdf",
      size: 1,
      totalChunks: 1,
      relativePath: "../evil.pdf",
      offset: 0,
    });
    expect(
      offer.payload.type === "file_offer" &&
        offer.payload.relativePath === undefined &&
        offer.payload.offset === undefined,
    ).toBe(true);

    const asm = new ChunkAssembler({
      transferId: "t1",
      name: "a.pdf",
      mimeType: "application/pdf",
      size: 1,
      totalChunks: 1,
      relativePath: "notes/a.pdf",
    });
    expect(asm.relativePath).toBe("notes/a.pdf");
  });
});

describe("pairing qr", () => {
  test("roundtrip", () => {
    const keys = generateDeviceKeys();
    const payload = buildPairingPayload(
      keys,
      "Pixel",
      "android",
      "192.168.1.10",
      17391,
    );
    const text = pairingQrText(payload);
    const parsed = parsePairingQr(text);
    expect(parsed?.device.deviceId).toBe(keys.deviceId);
    expect(parsed?.host).toBe("192.168.1.10");
  });
});

describe("pair handshake", () => {
  test("request / accept / reject / confirm parse", () => {
    const keys = generateDeviceKeys();
    const req = buildPairRequest(keys, "Pixel", "android");
    expect(parsePairHandshake(JSON.stringify(req))?.kind).toBe(
      "involvex-sync-pair-request",
    );
    const acc = buildPairAccept(keys, "PC", "windows", "192.168.1.2", 17391);
    const parsedAcc = parsePairHandshake(JSON.stringify(acc));
    expect(parsedAcc?.kind).toBe("involvex-sync-pair-accept");
    if (parsedAcc?.kind === "involvex-sync-pair-accept") {
      expect(parsedAcc.host).toBe("192.168.1.2");
    }
    const rej = buildPairReject(keys.deviceId, "nope");
    expect(parsePairHandshake(JSON.stringify(rej))?.kind).toBe(
      "involvex-sync-pair-reject",
    );
    const conf = buildPairConfirm(keys.deviceId);
    expect(parsePairHandshake(JSON.stringify(conf))?.kind).toBe(
      "involvex-sync-pair-confirm",
    );
  });
});

describe("pairing SAS", () => {
  test("is order-independent and six digits", () => {
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    const sas = pairingSas(a.ed25519.publicKey, b.ed25519.publicKey);
    expect(sas).toMatch(/^\d{6}$/);
    expect(pairingSas(b.ed25519.publicKey, a.ed25519.publicKey)).toBe(sas);
  });

  test("changes when either key changes", () => {
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    const c = generateDeviceKeys();
    const base = pairingSas(a.ed25519.publicKey, b.ed25519.publicKey);
    expect(pairingSas(a.ed25519.publicKey, c.ed25519.publicKey)).not.toBe(base);
  });
});

describe("clipboard history payloads", () => {
  test("upsert trims text and rejects empty", () => {
    const long = "x".repeat(MAX_CLIPBOARD_HISTORY_TEXT_CHARS + 50);
    const body = clipboardHistoryUpsertBody("a", {
      id: "h1",
      text: long,
      updatedAt: 1,
    });
    expect(body?.payload.type).toBe("clipboard_history_upsert");
    if (body?.payload.type === "clipboard_history_upsert") {
      expect(body.payload.text.length).toBe(MAX_CLIPBOARD_HISTORY_TEXT_CHARS);
      expect(Object.keys(body.payload).sort()).toEqual([
        "id",
        "text",
        "type",
        "updatedAt",
      ]);
    }
    expect(
      clipboardHistoryUpsertBody("a", { id: "h1", text: "  ", updatedAt: 1 }),
    ).toBeNull();
  });

  test("upsert payload stays id/text/updatedAt only even if caller passes extras", () => {
    const body = clipboardHistoryUpsertBody("a", {
      id: "h1",
      text: "hello",
      updatedAt: 1,
      // @ts-expect-error local-only fields must not enter the wire builder
      pinned: true,
    });
    expect(body?.payload.type).toBe("clipboard_history_upsert");
    if (body?.payload.type === "clipboard_history_upsert") {
      expect(body.payload).toEqual({
        type: "clipboard_history_upsert",
        id: "h1",
        text: "hello",
        updatedAt: 1,
      });
      expect("pinned" in body.payload).toBe(false);
    }
  });

  test("delete requires id", () => {
    expect(
      clipboardHistoryDeleteBody("a", { id: "h1", updatedAt: 2 }),
    ).not.toBeNull();
    expect(
      clipboardHistoryDeleteBody("a", { id: "", updatedAt: 2 }),
    ).toBeNull();
  });

  test("unknown peer decrypt still fails closed", () => {
    const phone = generateDeviceKeys();
    const desktop = generateDeviceKeys();
    const stranger = generateDeviceKeys();
    const body = clipboardHistoryUpsertBody(phone.deviceId, {
      id: "h1",
      text: "hello",
      updatedAt: 1,
    });
    if (!body) throw new Error("body");
    const frame = encryptFrame(body, phone, {
      deviceId: desktop.deviceId,
      ed25519PublicKey: desktop.ed25519.publicKey,
      x25519PublicKey: desktop.x25519.publicKey,
    });
    const result = decryptFrame(frame, desktop, {
      deviceId: stranger.deviceId,
      ed25519PublicKey: stranger.ed25519.publicKey,
      x25519PublicKey: stranger.x25519.publicKey,
    });
    expect(result.ok).toBe(false);
  });
});

describe("notification payloads", () => {
  test("notificationMirrorBody keeps title/body caps and optional reply metadata", () => {
    const plain = notificationMirrorBody("phone", {
      title: "Ada",
      body: "hello",
      packageName: "com.example.chat",
      when: 42,
    });
    expect(plain.payload).toEqual({
      type: "notification_mirror",
      title: "Ada",
      body: "hello",
      packageName: "com.example.chat",
      when: 42,
    });

    const replyable = notificationMirrorBody("phone", {
      title: "Ada",
      body: "hello",
      packageName: "com.example.chat",
      when: 42,
      notificationKey: "  0|com.example.chat|1|null|10  ",
      canReply: true,
    });
    expect(replyable.payload).toEqual({
      type: "notification_mirror",
      title: "Ada",
      body: "hello",
      packageName: "com.example.chat",
      when: 42,
      notificationKey: "0|com.example.chat|1|null|10",
      canReply: true,
    });

    const missingKey = notificationMirrorBody("phone", {
      title: "Ada",
      body: "hello",
      canReply: true,
    });
    expect(missingKey.payload).not.toHaveProperty("canReply");
    expect(missingKey.payload).not.toHaveProperty("notificationKey");

    const withActions = notificationMirrorBody("phone", {
      title: "Ada",
      body: "hello",
      notificationKey: "k1",
      actions: [
        { index: 1, label: "  Mark read  " },
        { index: 0, label: "" },
        { index: 2, label: "Mute" },
        { index: 1, label: "Duplicate" },
        { index: 3, label: "Archive" },
      ],
    });
    expect(withActions.payload).toMatchObject({
      type: "notification_mirror",
      notificationKey: "k1",
      actions: [
        { index: 1, label: "Mark read" },
        { index: 2, label: "Mute" },
        { index: 3, label: "Archive" },
      ],
    });

    const actionsWithoutKey = notificationMirrorBody("phone", {
      title: "Ada",
      body: "hello",
      actions: [{ index: 0, label: "Open" }],
    });
    expect(actionsWithoutKey.payload).not.toHaveProperty("actions");
  });

  test("notificationReplyBody trims, caps, and rejects empty", () => {
    const body = notificationReplyBody("desktop", {
      notificationKey: "  key-1  ",
      text: "  on my way  ",
      packageName: "com.example.chat",
    });
    expect(body?.payload).toEqual({
      type: "notification_reply",
      notificationKey: "key-1",
      text: "on my way",
      packageName: "com.example.chat",
    });
    expect(
      notificationReplyBody("desktop", {
        notificationKey: "key-1",
        text: "  ",
      }),
    ).toBeNull();
    expect(
      notificationReplyBody("desktop", { notificationKey: "  ", text: "hi" }),
    ).toBeNull();
    const longKey = "k".repeat(MAX_NOTIFICATION_KEY_CHARS + 8);
    const longText = "a".repeat(MAX_NOTIFICATION_REPLY_CHARS + 20);
    const capped = notificationReplyBody("desktop", {
      notificationKey: longKey,
      text: longText,
    });
    expect(capped?.payload).toEqual({
      type: "notification_reply",
      notificationKey: "k".repeat(MAX_NOTIFICATION_KEY_CHARS),
      text: "a".repeat(MAX_NOTIFICATION_REPLY_CHARS),
    });
  });

  test("sanitizeNotificationActions caps count, labels, and unique indices", () => {
    expect(sanitizeNotificationActions(null)).toEqual([]);
    expect(isNotificationActionIndex(0)).toBe(true);
    expect(isNotificationActionIndex(32)).toBe(false);
    expect(isNotificationActionIndex(1.5)).toBe(false);
    const cleaned = sanitizeNotificationActions([
      { index: 0, label: " Open " },
      { index: -1, label: "Bad" },
      { index: 1, label: "L".repeat(MAX_NOTIFICATION_ACTION_LABEL_CHARS + 8) },
      { index: 0, label: "Again" },
      { index: 2, label: "Mute" },
      { index: 3, label: "Extra" },
    ]);
    expect(cleaned).toHaveLength(MAX_NOTIFICATION_ACTIONS);
    expect(cleaned[0]).toEqual({ index: 0, label: "Open" });
    expect(cleaned[1]?.label).toHaveLength(MAX_NOTIFICATION_ACTION_LABEL_CHARS);
    expect(cleaned[2]).toEqual({ index: 2, label: "Mute" });
  });

  test("notificationActionBody trims, caps, and rejects empty", () => {
    const body = notificationActionBody("desktop", {
      notificationKey: "  key-1  ",
      actionIndex: 1,
      label: "  Mark read  ",
      packageName: "com.example.chat",
    });
    expect(body?.payload).toEqual({
      type: "notification_action",
      notificationKey: "key-1",
      actionIndex: 1,
      label: "Mark read",
      packageName: "com.example.chat",
    });
    expect(
      notificationActionBody("desktop", {
        notificationKey: "key-1",
        actionIndex: 0,
        label: "  ",
      }),
    ).toBeNull();
    expect(
      notificationActionBody("desktop", {
        notificationKey: "  ",
        actionIndex: 0,
        label: "Open",
      }),
    ).toBeNull();
    expect(
      notificationActionBody("desktop", {
        notificationKey: "key-1",
        actionIndex: 40,
        label: "Open",
      }),
    ).toBeNull();
    const longLabel = notificationActionBody("desktop", {
      notificationKey: "key-1",
      actionIndex: 0,
      label: "A".repeat(MAX_NOTIFICATION_ACTION_LABEL_CHARS + 12),
    });
    expect(longLabel?.payload).toEqual({
      type: "notification_action",
      notificationKey: "key-1",
      actionIndex: 0,
      label: "A".repeat(MAX_NOTIFICATION_ACTION_LABEL_CHARS),
    });
  });

  test("notificationDismissBody and notificationDismissedBody require a key", () => {
    expect(
      notificationDismissBody("desktop", {
        notificationKey: "  k1  ",
        packageName: "com.example.chat",
      })?.payload,
    ).toEqual({
      type: "notification_dismiss",
      notificationKey: "k1",
      packageName: "com.example.chat",
    });
    expect(
      notificationDismissBody("desktop", { notificationKey: "  " }),
    ).toBeNull();
    expect(
      notificationDismissedBody("phone", {
        notificationKey: "k1",
        packageName: "com.example.chat",
      })?.payload,
    ).toEqual({
      type: "notification_dismissed",
      notificationKey: "k1",
      packageName: "com.example.chat",
    });
    expect(
      notificationDismissedBody("phone", { notificationKey: "" }),
    ).toBeNull();
  });
});

describe("speak_text payloads", () => {
  test("speakTextBody trims, caps, and rejects empty", () => {
    const body = speakTextBody("desktop", "  hello phone  ");
    expect(body?.payload).toEqual({ type: "speak_text", text: "hello phone" });
    expect(speakTextBody("desktop", "   ")).toBeNull();
    expect(speakTextBody("desktop", "")).toBeNull();
    const long = "a".repeat(MAX_SPEAK_TEXT_CHARS + 20);
    const capped = speakTextBody("desktop", long);
    expect(capped?.payload).toEqual({
      type: "speak_text",
      text: "a".repeat(MAX_SPEAK_TEXT_CHARS),
    });
  });
});

describe("device_status payloads", () => {
  test("clampBatteryPercent rounds and rejects unknown", () => {
    expect(clampBatteryPercent(72.4)).toBe(72);
    expect(clampBatteryPercent(72.6)).toBe(73);
    expect(clampBatteryPercent(0)).toBe(0);
    expect(clampBatteryPercent(100)).toBe(100);
    expect(clampBatteryPercent(150)).toBe(100);
    expect(clampBatteryPercent(-1)).toBeNull();
    expect(clampBatteryPercent(Number.NaN)).toBeNull();
  });

  test("isFreshDeviceStatus respects max age", () => {
    const now = 1_000_000;
    expect(isFreshDeviceStatus(now, now)).toBe(true);
    expect(isFreshDeviceStatus(now - DEVICE_STATUS_MAX_AGE_MS, now)).toBe(true);
    expect(isFreshDeviceStatus(now - DEVICE_STATUS_MAX_AGE_MS - 1, now)).toBe(
      false,
    );
    expect(isFreshDeviceStatus(now + 30_000, now)).toBe(true);
    expect(isFreshDeviceStatus(now + 120_000, now)).toBe(false);
    expect(isFreshDeviceStatus(Number.NaN, now)).toBe(false);
  });

  test("deviceStatusBody clamps percent and rejects bad ts", () => {
    const body = deviceStatusBody("phone", {
      batteryPercent: 76.2,
      charging: true,
      ts: 123,
    });
    expect(body?.payload).toEqual({
      type: "device_status",
      batteryPercent: 76,
      charging: true,
      ts: 123,
    });
    expect(
      deviceStatusBody("phone", {
        batteryPercent: -1,
        charging: false,
        ts: 1,
      }),
    ).toBeNull();
    expect(
      deviceStatusBody("phone", {
        batteryPercent: 50,
        charging: false,
        ts: Number.NaN,
      }),
    ).toBeNull();
  });
});

describe("media payloads", () => {
  test("sanitizeMediaState clips fields and rejects bad ts", () => {
    const clean = sanitizeMediaState({
      title: `  ${"t".repeat(MAX_MEDIA_FIELD_CHARS + 8)}  `,
      artist: " Artist ",
      album: 12,
      playback: "playing",
      packageName: " com.spotify.music ",
      volumePercent: 41.6,
      ts: 99,
    });
    expect(clean).toEqual({
      title: "t".repeat(MAX_MEDIA_FIELD_CHARS),
      artist: "Artist",
      album: "",
      playback: "playing",
      packageName: "com.spotify.music",
      volumePercent: 42,
      ts: 99,
    });
    expect(
      sanitizeMediaState({ playback: "playing", ts: Number.NaN }),
    ).toBeNull();
    expect(sanitizeMediaState({ playback: "nope", ts: 1 })?.playback).toBe(
      "none",
    );
  });

  test("mediaStateBody and mediaControlBody roundtrip", () => {
    const phone = generateDeviceKeys();
    const desktop = generateDeviceKeys();
    const body = mediaStateBody(phone.deviceId, {
      title: "Song",
      artist: "Band",
      album: "LP",
      playback: "paused",
      volumePercent: 10,
      ts: 5,
    });
    expect(body?.payload).toEqual({
      type: "media_state",
      title: "Song",
      artist: "Band",
      album: "LP",
      playback: "paused",
      volumePercent: 10,
      ts: 5,
    });
    if (!body) return;
    const frame = encryptFrame(body, phone, {
      deviceId: desktop.deviceId,
      ed25519PublicKey: desktop.ed25519.publicKey,
      x25519PublicKey: desktop.x25519.publicKey,
    });
    const opened = decryptFrame(frame, desktop, {
      deviceId: phone.deviceId,
      ed25519PublicKey: phone.ed25519.publicKey,
      x25519PublicKey: phone.x25519.publicKey,
    });
    expect(opened.ok).toBe(true);
    if (opened.ok) expect(opened.body.payload).toEqual(body.payload);

    expect(mediaControlBody("desktop", "play_pause")?.payload).toEqual({
      type: "media_control",
      action: "play_pause",
    });
    expect(mediaControlBody("desktop", "seek")).toBeNull();
    expect(isMediaControlAction("next")).toBe(true);
    expect(isFreshMediaState(1_000, 1_000)).toBe(true);
  });

  test("phoneControlBody and phoneQuickStateBody roundtrip", () => {
    const phone = generateDeviceKeys();
    const desktop = generateDeviceKeys();
    const body = phoneQuickStateBody(phone.deviceId, {
      torch: true,
      dnd: false,
      ringerMode: "vibrate",
      volumePercent: 40,
      brightnessPercent: 70,
      dndAvailable: true,
      brightnessAvailable: false,
      ts: 9,
    });
    expect(body?.payload).toEqual({
      type: "phone_quick_state",
      torch: true,
      dnd: false,
      ringerMode: "vibrate",
      volumePercent: 40,
      brightnessPercent: 70,
      dndAvailable: true,
      brightnessAvailable: false,
      ts: 9,
    });
    if (!body) return;
    const frame = encryptFrame(body, phone, {
      deviceId: desktop.deviceId,
      ed25519PublicKey: desktop.ed25519.publicKey,
      x25519PublicKey: desktop.x25519.publicKey,
    });
    const opened = decryptFrame(frame, desktop, {
      deviceId: phone.deviceId,
      ed25519PublicKey: phone.ed25519.publicKey,
      x25519PublicKey: phone.x25519.publicKey,
    });
    expect(opened.ok).toBe(true);
    if (opened.ok) expect(opened.body.payload).toEqual(body.payload);

    expect(phoneControlBody("desktop", "torch_toggle")?.payload).toEqual({
      type: "phone_control",
      action: "torch_toggle",
    });
    expect(phoneControlBody("desktop", "volume_set", 33)?.payload).toEqual({
      type: "phone_control",
      action: "volume_set",
      percent: 33,
    });
    expect(phoneControlBody("desktop", "seek")).toBeNull();
    expect(phoneControlBody("desktop", "volume_set")).toBeNull();
    expect(phoneControlBody("desktop", "brightness_set", 101)).toBeNull();
    expect(phoneControlBody("desktop", "brightness_set", -1)).toBeNull();
    expect(isPhoneControlAction("dnd_on")).toBe(true);
    expect(parseControlPercent(50.4)).toBe(50);
    expect(sanitizePhoneQuickState({ torch: true, ts: 1 })).toBeNull();
    expect(
      sanitizePhoneQuickState({
        torch: false,
        dnd: true,
        ringerMode: "silent",
        ts: 1,
        volumePercent: -4,
      })?.volumePercent,
    ).toBeUndefined();
    expect(isFreshPhoneQuickState(1_000, 1_000)).toBe(true);
  });
});

describe("photo payloads", () => {
  test("list request sanitizes caps and rejects an empty id", () => {
    const body = photoListRequestBody("desktop", {
      requestId: "  req1  ",
      albumId: "12",
      offset: 2.8,
      limit: 99,
      sinceMs: 50,
    });
    expect(body?.payload).toEqual({
      type: "photo_list_request",
      requestId: "req1",
      albumId: "12",
      offset: 2,
      limit: 20,
      sinceMs: 50,
    });
    expect(photoListRequestBody("desktop", { requestId: "  " })).toBeNull();
    expect(
      photoListRequestBody("desktop", { requestId: "req", albumId: "cam" })
        ?.payload,
    ).toEqual({
      type: "photo_list_request",
      requestId: "req",
      offset: 0,
      limit: 20,
    });
  });

  test("list drops bad rows and caps the page", () => {
    const photos = Array.from({ length: 22 }, (_, i) => ({
      id: String(i + 1),
      name: `IMG_${i}.jpg`,
      mimeType: "image/jpeg",
      size: 10,
      takenAt: 1000 + i,
      albumId: "3",
    }));
    const body = photoListBody("phone", {
      requestId: "req1",
      albums: [
        { id: "3", name: "Camera", count: 22 },
        { id: "nope", name: "Bad", count: 1 },
      ],
      photos: [
        ...photos,
        {
          id: "x",
          name: "bad",
          mimeType: "image/jpeg",
          size: 1,
          takenAt: 1,
          albumId: "3",
        },
      ],
      total: 22,
      partial: true,
    });
    expect(body?.payload.type).toBe("photo_list");
    if (body?.payload.type !== "photo_list") return;
    expect(body.payload.albums).toEqual([
      { id: "3", name: "Camera", count: 22 },
    ]);
    expect(body.payload.photos).toHaveLength(20);
    expect(body.payload.partial).toBe(true);
    expect(body.payload.photos[0]?.id).toBe("1");
  });

  test("fetch and status validate kind and flags", () => {
    expect(
      photoFetchBody("desktop", {
        requestId: "r",
        photoId: "44",
        kind: "thumb",
      })?.payload,
    ).toEqual({
      type: "photo_fetch",
      requestId: "r",
      photoId: "44",
      kind: "thumb",
    });
    expect(
      photoFetchBody("desktop", {
        requestId: "r",
        photoId: "44",
        kind: "preview" as "thumb",
      }),
    ).toBeNull();
    expect(
      photoStatusBody("phone", {
        enabled: true,
        backupEnabled: true,
        denied: false,
        partial: true,
        newestTakenAt: 9,
        ts: 10,
      })?.payload,
    ).toEqual({
      type: "photo_status",
      enabled: true,
      backupEnabled: true,
      denied: false,
      partial: true,
      newestTakenAt: 9,
      ts: 10,
    });
    expect(photoStatusBody("phone", { enabled: true })).toBeNull();
  });

  test("file offer keeps a photo purpose", () => {
    const body = fileOfferBody("phone", {
      transferId: "t1",
      name: "44.jpg",
      mimeType: "image/jpeg",
      size: 12,
      totalChunks: 1,
      purpose: "photo_thumb",
    });
    expect(body.payload).toMatchObject({
      type: "file_offer",
      purpose: "photo_thumb",
    });
  });
});
