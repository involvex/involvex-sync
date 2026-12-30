/** Wire protocol version. Bump when frame shape breaks. */
export const PROTOCOL_VERSION = 1 as const;

/** Default LAN listen port for the desktop app. */
export const DEFAULT_PORT = 17391 as const;

export type DeviceType = "android" | "windows" | "unknown";

export type DeviceIdentity = {
  deviceId: string;
  name: string;
  type: DeviceType;
  /** Hex-encoded Ed25519 public key */
  ed25519PublicKey: string;
  /** Hex-encoded X25519 public key */
  x25519PublicKey: string;
};

export type MessageType =
  | "share_url"
  | "clipboard_update"
  | "ping"
  | "pong"
  | "pair_ack"
  | "termux_open_url"
  | "termux_clipboard_set"
  | "file_transfer"
  | "file_offer"
  | "file_chunk"
  | "file_ack"
  | "file_done"
  | "file_abort"
  | "notification_mirror"
  | "notification_reply"
  | "notification_action"
  | "notification_dismiss"
  | "notification_dismissed"
  | "keyboard_text"
  | "keyboard_key"
  | "keyboard_status"
  | "find_phone"
  | "speak_text"
  | "remote_command"
  | "remote_command_result"
  | "adb_screencap_request"
  | "screen_stream"
  | "note_upsert"
  | "note_delete"
  | "secret_upsert"
  | "secret_delete"
  | "vault_key_share"
  | "clipboard_history_upsert"
  | "clipboard_history_delete"
  | "device_status"
  | "media_state"
  | "media_control"
  | "phone_control"
  | "phone_quick_state";

/** Max decoded file size for legacy single-shot base64 transfer (2 MiB). */
export const MAX_FILE_TRANSFER_BYTES = 2 * 1024 * 1024;

/** Soft cap for chunked transfers (100 MiB). */
export const MAX_CHUNKED_FILE_BYTES = 100 * 1024 * 1024;

/** Preferred max size for clipboard images after compress (Phone Link–like). */
export const PREFERRED_CLIPBOARD_IMAGE_BYTES = 1 * 1024 * 1024;

/** Hard cap for clipboard images after compress. */
export const MAX_CLIPBOARD_IMAGE_BYTES = 2 * 1024 * 1024;

/** Decoded chunk size for file_chunk payloads (~64 KiB). */
export const FILE_CHUNK_BYTES = 64 * 1024;

/** Send a `file_ack` after this many newly received chunks. */
export const FILE_ACK_EVERY_CHUNKS = 8;

/** How long a dropped chunked transfer may wait to resume. */
export const FILE_TRANSFER_RESUME_TTL_MS = 10 * 60_000;

/** Max hex chars for a chunk bitmap (`ceil(chunks/8)*2`; 100 MiB ≈ 400). */
export const MAX_FILE_ACK_BITMAP_CHARS = 512;

/** Why a file_* payload was sent. Default / omit = normal file save. */
export type FileTransferPurpose = "file" | "clipboard";

/** Max characters per keyboard_text frame. */
export const MAX_KEYBOARD_TEXT_CHARS = 2000;

export type KeyboardKeyId =
  | "enter"
  | "backspace"
  | "tab"
  | "escape"
  | "arrow_left"
  | "arrow_right"
  | "arrow_up"
  | "arrow_down"
  | "delete";

export const KEYBOARD_KEY_IDS: readonly KeyboardKeyId[] = [
  "enter",
  "backspace",
  "tab",
  "escape",
  "arrow_left",
  "arrow_right",
  "arrow_up",
  "arrow_down",
  "delete",
] as const;

export type ShareUrlPayload = {
  type: "share_url";
  url: string;
};

export type ClipboardUpdatePayload = {
  type: "clipboard_update";
  text: string;
  /** sha256 hex of text for loop detection */
  hash: string;
};

export type PingPayload = {
  type: "ping";
  ts: number;
};

export type PongPayload = {
  type: "pong";
  ts: number;
};

export type PairAckPayload = {
  type: "pair_ack";
  deviceId: string;
};

export type TermuxOpenUrlPayload = {
  type: "termux_open_url";
  url: string;
};

export type TermuxClipboardSetPayload = {
  type: "termux_clipboard_set";
  text: string;
};

export type FileTransferPayload = {
  type: "file_transfer";
  name: string;
  mimeType: string;
  /** Base64 file bytes (≤ MAX_FILE_TRANSFER_BYTES). */
  dataBase64: string;
  size: number;
  /** Omit or `"file"` = save to disk. `"clipboard"` = apply as image clipboard. */
  purpose?: FileTransferPurpose;
  /** sha256 hex of decoded bytes (required when purpose is clipboard). */
  hash?: string;
  /**
   * Optional relative path under the receiver save folder (`notes/2026/a.pdf`).
   * `name` stays the basename. Older peers omit this and save in the root.
   */
  relativePath?: string;
};

export type FileOfferPayload = {
  type: "file_offer";
  transferId: string;
  name: string;
  mimeType: string;
  size: number;
  totalChunks: number;
  /** Omit or `"file"` = save to disk. `"clipboard"` = apply as image clipboard. */
  purpose?: FileTransferPurpose;
  /** sha256 hex of full decoded file (for clipboard loop detection). */
  hash?: string;
  /**
   * Optional relative path under the receiver save folder (`notes/2026/a.pdf`).
   * `name` stays the basename. Older peers omit this and save in the root.
   */
  relativePath?: string;
  /**
   * Resume token: next contiguous byte the sender believes the receiver has.
   * Older peers omit this and start at 0. Receivers trust their own bitmap.
   */
  offset?: number;
};

export type FileChunkPayload = {
  type: "file_chunk";
  transferId: string;
  index: number;
  /** Base64 of this chunk only. */
  dataBase64: string;
  /**
   * Byte offset of this chunk (`index * FILE_CHUNK_BYTES`). Optional;
   * older peers omit it and receivers use `index` alone.
   */
  offset?: number;
};

/**
 * Receiver → sender: which chunks landed. Used to resume a dropped transfer
 * without restarting at chunk 0. Older peers ignore this payload.
 */
export type FileAckPayload = {
  type: "file_ack";
  transferId: string;
  /** Next contiguous byte offset the receiver holds from the start. */
  offset: number;
  /** Hex bitmap of received chunks (bit i = chunk i). Optional. */
  bitmap?: string;
};

export type FileDonePayload = {
  type: "file_done";
  transferId: string;
  /** sha256 hex of full decoded file. */
  sha256: string;
};

export type FileAbortPayload = {
  type: "file_abort";
  transferId: string;
  reason?: string;
};

/** Max characters in an Android StatusBarNotification key on the wire. */
export const MAX_NOTIFICATION_KEY_CHARS = 256;

/** Max characters for one `notification_reply` text. */
export const MAX_NOTIFICATION_REPLY_CHARS = 500;

/** Max non-reply action buttons mirrored with a notification. */
export const MAX_NOTIFICATION_ACTIONS = 3;

/** Max characters for one mirrored notification action label. */
export const MAX_NOTIFICATION_ACTION_LABEL_CHARS = 40;

/**
 * One Android `Notification.Action` the desktop may invoke.
 * `index` is the position in the original `Notification.actions` array.
 */
export type NotificationActionRef = {
  index: number;
  label: string;
};

/** Mirrored Android notification (title/body; optional reply metadata). */
export type NotificationMirrorPayload = {
  type: "notification_mirror";
  title: string;
  body: string;
  packageName?: string;
  when: number;
  /**
   * StatusBarNotification key used to deliver a later reply.
   * Older phones omit this field.
   */
  notificationKey?: string;
  /** True when the notification exposes a RemoteInput reply action. */
  canReply?: boolean;
  /**
   * Non-reply action buttons. Emitted only with `notificationKey`.
   * Older phones omit this field.
   */
  actions?: NotificationActionRef[];
};

/**
 * PC → phone: deliver `text` as a RemoteInput reply on the notification
 * identified by `notificationKey`. Honoured only when Mirror to PC is on.
 */
export type NotificationReplyPayload = {
  type: "notification_reply";
  notificationKey: string;
  text: string;
  packageName?: string;
};

/**
 * PC → phone: fire the mirrored action at `actionIndex`. `label` lets the
 * phone refuse if the posted action changed. Honoured only when Mirror to
 * PC is on.
 */
export type NotificationActionPayload = {
  type: "notification_action";
  notificationKey: string;
  actionIndex: number;
  label: string;
  packageName?: string;
};

/**
 * PC → phone: cancel the still-posted notification identified by
 * `notificationKey`. Honoured only when Mirror to PC is on.
 */
export type NotificationDismissPayload = {
  type: "notification_dismiss";
  notificationKey: string;
  packageName?: string;
};

/**
 * Phone → desktop: the notification identified by `notificationKey` was
 * removed on the phone (swipe, app cancel, or a prior PC dismiss).
 */
export type NotificationDismissedPayload = {
  type: "notification_dismissed";
  notificationKey: string;
  packageName?: string;
};

export type KeyboardTextPayload = {
  type: "keyboard_text";
  text: string;
};

export type KeyboardKeyPayload = {
  type: "keyboard_key";
  key: KeyboardKeyId;
};

/** Which phone path can inject PC keystrokes right now. */
export type KeyboardReceiverMode = "ime" | "a11y" | "none";

export type KeyboardStatusPayload = {
  type: "keyboard_status";
  /** True when the phone will accept keyboard_text / keyboard_key. */
  active: boolean;
  /** Optional; older phones omit this. Prefer over inferring from active alone. */
  mode?: KeyboardReceiverMode;
};

export type FindPhonePayload = {
  type: "find_phone";
  /** How long the phone should ring, ms. */
  durationMs: number;
};

/** Max characters the phone will speak for one `speak_text` frame. */
export const MAX_SPEAK_TEXT_CHARS = 500;

/**
 * PC → phone: read `text` aloud with the device TTS engine.
 * Honoured only when the phone has remote commands enabled.
 */
export type SpeakTextPayload = {
  type: "speak_text";
  text: string;
};

/** Max characters for a remote shell command string. */
export const MAX_REMOTE_COMMAND_CHARS = 2000;

/** Max captured stdout/stderr returned in remote_command_result. */
export const MAX_REMOTE_OUTPUT_CHARS = 32_000;

export type RemoteShell = "pwsh" | "termux" | "adb";

export type RemoteCommandPayload = {
  type: "remote_command";
  requestId: string;
  shell: RemoteShell;
  command: string;
  /** Soft timeout hint for the executor (ms). */
  timeoutMs?: number;
};

export type RemoteCommandResultPayload = {
  type: "remote_command_result";
  requestId: string;
  ok: boolean;
  exitCode?: number;
  stdout: string;
  stderr: string;
};

/**
 * Phone → PC: request a local `adb screencap` on the desktop.
 * Desktop replies with a clipboard-purpose file transfer (image), or ignores
 * when `allowRemoteAdbScreencap` is off / no device. Never crosses the relay
 * as video — still image only (≤2 MiB after compress).
 */
export type AdbScreencapRequestPayload = {
  type: "adb_screencap_request";
  requestId: string;
};

/**
 * Phone → PC: LAN HTTP screen-stream status (URLs only — no frames).
 * Desktop may open a token URL in the system browser while on the same LAN.
 * Frames never travel on the encrypted relay / WebSocket path.
 */
export type ScreenStreamPayload = {
  type: "screen_stream";
  listening: boolean;
  port: number;
  urls: string[];
  /** Opaque access token for `?token=` links; omit when not listening. */
  accessToken?: string;
};

/** Soft caps for synced notes / secrets. */
export const MAX_NOTES = 100;
export const MAX_SECRETS = 100;
export const MAX_NOTE_TITLE_CHARS = 200;
export const MAX_NOTE_BODY_CHARS = 8_000;
export const MAX_SECRET_LABEL_CHARS = 120;
export const MAX_SECRET_VALUE_CHARS = 8_000;

/** Soft caps for shared text clipboard history (images stay local). */
export const MAX_CLIPBOARD_HISTORY = 50;
export const MAX_CLIPBOARD_HISTORY_TEXT_CHARS = 2000;

export type NoteUpsertPayload = {
  type: "note_upsert";
  id: string;
  title: string;
  body: string;
  updatedAt: number;
};

export type NoteDeletePayload = {
  type: "note_delete";
  id: string;
  updatedAt: number;
};

export type SecretKind = "api_key" | "password" | "token" | "text";

export type SecretUpsertPayload = {
  type: "secret_upsert";
  id: string;
  updatedAt: number;
  /** Hex ciphertext under the vault key. */
  ciphertext: string;
  /** Hex nonce for vault AEAD. */
  nonce: string;
  meta: {
    label: string;
    kind: SecretKind;
  };
};

export type SecretDeletePayload = {
  type: "secret_delete";
  id: string;
  updatedAt: number;
};

/** One-time vault key bootstrap to the paired peer (transport-sealed). */
export type VaultKeySharePayload = {
  type: "vault_key_share";
  /** Hex-encoded 32-byte vault key. */
  keyHex: string;
};

/**
 * Shared text clipboard history row. Does not write the OS clipboard —
 * History UI Copy / resend does that. Images are never sent on this path.
 */
export type ClipboardHistoryUpsertPayload = {
  type: "clipboard_history_upsert";
  id: string;
  text: string;
  updatedAt: number;
};

export type ClipboardHistoryDeletePayload = {
  type: "clipboard_history_delete";
  id: string;
  updatedAt: number;
};

/** Soft floor between outbound `device_status` frames per peer. */
export const DEVICE_STATUS_MIN_INTERVAL_MS = 60_000;

/** Drop queued/stale `device_status` older than this on receive. */
export const DEVICE_STATUS_MAX_AGE_MS = 120_000;

/**
 * Phone → desktop battery telemetry. Text-only, relay-queue friendly.
 * Optional SSID is intentionally omitted (needs location permission).
 */
export type DeviceStatusPayload = {
  type: "device_status";
  /** Integer 0–100. */
  batteryPercent: number;
  charging: boolean;
  /** Sender wall clock (ms); receiver drops stale samples. */
  ts: number;
};

/**
 * Clamp a battery reading to an integer percent 0–100.
 * Returns null when the value is missing or not finite (e.g. expo `-1`).
 */
export function clampBatteryPercent(value: number): number | null {
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** True when `ts` is finite and within {@link DEVICE_STATUS_MAX_AGE_MS} of `now`. */
export function isFreshDeviceStatus(
  ts: number,
  now: number = Date.now(),
): boolean {
  if (!Number.isFinite(ts)) return false;
  const age = now - ts;
  // Allow a little clock skew ahead of the receiver.
  return age <= DEVICE_STATUS_MAX_AGE_MS && age >= -60_000;
}

/** Max characters for media title / artist / album on the wire. */
export const MAX_MEDIA_FIELD_CHARS = 200;

/** Max characters for a media-session package name. */
export const MAX_MEDIA_PACKAGE_CHARS = 128;

/** Soft floor between outbound `media_state` frames per peer. */
export const MEDIA_STATE_MIN_INTERVAL_MS = 1_000;

/** Drop queued/stale `media_state` older than this on receive. */
export const MEDIA_STATE_MAX_AGE_MS = 120_000;

export const MEDIA_PLAYBACK_STATES = [
  "playing",
  "paused",
  "stopped",
  "none",
] as const;

export type MediaPlaybackState = (typeof MEDIA_PLAYBACK_STATES)[number];

export const MEDIA_CONTROL_ACTIONS = [
  "play",
  "pause",
  "play_pause",
  "next",
  "prev",
  "volume_up",
  "volume_down",
] as const;

export type MediaControlAction = (typeof MEDIA_CONTROL_ACTIONS)[number];

/**
 * Phone → desktop now-playing metadata. Text-only, relay-queue friendly.
 * Artwork bytes are omitted so frames stay under the offline mailbox cap.
 */
export type MediaStatePayload = {
  type: "media_state";
  title: string;
  artist: string;
  album: string;
  playback: MediaPlaybackState;
  packageName?: string;
  /** Media stream volume 0–100 when known. */
  volumePercent?: number;
  /** Sender wall clock (ms); receiver drops stale samples. */
  ts: number;
};

/** PC → phone: transport / volume command for the active media session. */
export type MediaControlPayload = {
  type: "media_control";
  action: MediaControlAction;
};

/** PC → phone quick-control actions (torch / DND / ringer / volume / brightness). */
export const PHONE_CONTROL_ACTIONS = [
  "torch_on",
  "torch_off",
  "torch_toggle",
  "dnd_on",
  "dnd_off",
  "ringer_silent",
  "ringer_vibrate",
  "ringer_normal",
  "volume_up",
  "volume_down",
  "volume_set",
  "brightness_set",
] as const;

export type PhoneControlAction = (typeof PHONE_CONTROL_ACTIONS)[number];

export const PHONE_RINGER_MODES = ["silent", "vibrate", "normal"] as const;

export type PhoneRingerMode = (typeof PHONE_RINGER_MODES)[number];

/** Drop queued/stale `phone_quick_state` older than this on receive. */
export const PHONE_QUICK_STATE_MAX_AGE_MS = 120_000;

/**
 * PC → phone: apply one quick control. `percent` (0–100) is required for
 * `volume_set` and `brightness_set` and ignored for discrete actions.
 */
export type PhoneControlPayload = {
  type: "phone_control";
  action: PhoneControlAction;
  percent?: number;
};

/**
 * Phone → desktop snapshot of torch / DND / ringer / volume / brightness.
 * Optional readings are omitted when the phone cannot obtain them — never guessed.
 */
export type PhoneQuickStatePayload = {
  type: "phone_quick_state";
  torch: boolean;
  dnd: boolean;
  ringerMode: PhoneRingerMode;
  volumePercent?: number;
  brightnessPercent?: number;
  dndAvailable?: boolean;
  brightnessAvailable?: boolean;
  ts: number;
};

export function isPhoneControlAction(
  value: unknown,
): value is PhoneControlAction {
  return (
    typeof value === "string" &&
    (PHONE_CONTROL_ACTIONS as readonly string[]).includes(value)
  );
}

export function isPhoneRingerMode(value: unknown): value is PhoneRingerMode {
  return (
    typeof value === "string" &&
    (PHONE_RINGER_MODES as readonly string[]).includes(value)
  );
}

export function phoneControlNeedsPercent(action: PhoneControlAction): boolean {
  return action === "volume_set" || action === "brightness_set";
}

/**
 * Clamp a 0–100 percent. Returns null when missing, non-finite, or outside 0–100.
 */
export function parseControlPercent(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  if (rounded < 0 || rounded > 100) return null;
  return rounded;
}

/** True when `ts` is finite and within {@link PHONE_QUICK_STATE_MAX_AGE_MS} of `now`. */
export function isFreshPhoneQuickState(
  ts: number,
  now: number = Date.now(),
): boolean {
  if (!Number.isFinite(ts)) return false;
  const age = now - ts;
  return age <= PHONE_QUICK_STATE_MAX_AGE_MS && age >= -60_000;
}

export type PhoneQuickStateFields = {
  torch: boolean;
  dnd: boolean;
  ringerMode: PhoneRingerMode;
  volumePercent?: number;
  brightnessPercent?: number;
  dndAvailable?: boolean;
  brightnessAvailable?: boolean;
  ts: number;
};

/**
 * Normalize inbound/outbound phone quick-control snapshot.
 * Returns null when `ts` is unusable or torch/dnd/ringerMode are missing.
 */
export function sanitizePhoneQuickState(input: {
  torch?: unknown;
  dnd?: unknown;
  ringerMode?: unknown;
  volumePercent?: unknown;
  brightnessPercent?: unknown;
  dndAvailable?: unknown;
  brightnessAvailable?: unknown;
  ts?: unknown;
}): PhoneQuickStateFields | null {
  if (typeof input.ts !== "number" || !Number.isFinite(input.ts)) return null;
  if (typeof input.torch !== "boolean") return null;
  if (typeof input.dnd !== "boolean") return null;
  if (!isPhoneRingerMode(input.ringerMode)) return null;
  const volumePercent = clampVolumePercent(input.volumePercent);
  const brightnessPercent = clampVolumePercent(input.brightnessPercent);
  return {
    torch: input.torch,
    dnd: input.dnd,
    ringerMode: input.ringerMode,
    ts: input.ts,
    ...(volumePercent != null ? { volumePercent } : {}),
    ...(brightnessPercent != null ? { brightnessPercent } : {}),
    ...(typeof input.dndAvailable === "boolean"
      ? { dndAvailable: input.dndAvailable }
      : {}),
    ...(typeof input.brightnessAvailable === "boolean"
      ? { brightnessAvailable: input.brightnessAvailable }
      : {}),
  };
}

export function isMediaPlaybackState(
  value: unknown,
): value is MediaPlaybackState {
  return (
    typeof value === "string" &&
    (MEDIA_PLAYBACK_STATES as readonly string[]).includes(value)
  );
}

export function isMediaControlAction(
  value: unknown,
): value is MediaControlAction {
  return (
    typeof value === "string" &&
    (MEDIA_CONTROL_ACTIONS as readonly string[]).includes(value)
  );
}

export function clipMediaField(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

/** True when `index` is a non-negative integer under a sane action-list bound. */
export function isNotificationActionIndex(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 31
  );
}

/**
 * Keep up to {@link MAX_NOTIFICATION_ACTIONS} unique action refs with a
 * trimmed, capped label. Drops blanks, duplicate indices, and bad indices.
 */
export function sanitizeNotificationActions(
  actions: unknown,
): NotificationActionRef[] {
  if (!Array.isArray(actions)) return [];
  const out: NotificationActionRef[] = [];
  const seen = new Set<number>();
  for (const item of actions) {
    if (out.length >= MAX_NOTIFICATION_ACTIONS) break;
    if (!item || typeof item !== "object") continue;
    const index = (item as { index?: unknown }).index;
    const label = (item as { label?: unknown }).label;
    if (!isNotificationActionIndex(index) || typeof label !== "string")
      continue;
    const trimmed = label.trim().slice(0, MAX_NOTIFICATION_ACTION_LABEL_CHARS);
    if (!trimmed || seen.has(index)) continue;
    seen.add(index);
    out.push({ index, label: trimmed });
  }
  return out;
}

/** Clamp a media volume reading to an integer percent 0–100. */
export function clampVolumePercent(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** True when `ts` is finite and within {@link MEDIA_STATE_MAX_AGE_MS} of `now`. */
export function isFreshMediaState(
  ts: number,
  now: number = Date.now(),
): boolean {
  if (!Number.isFinite(ts)) return false;
  const age = now - ts;
  return age <= MEDIA_STATE_MAX_AGE_MS && age >= -60_000;
}

export type MediaStateFields = {
  title: string;
  artist: string;
  album: string;
  playback: MediaPlaybackState;
  packageName?: string;
  volumePercent?: number;
  ts: number;
};

/** Normalize inbound/outbound media metadata. Returns null when `ts` is unusable. */
export function sanitizeMediaState(input: {
  title?: unknown;
  artist?: unknown;
  album?: unknown;
  playback?: unknown;
  packageName?: unknown;
  volumePercent?: unknown;
  ts?: unknown;
}): MediaStateFields | null {
  if (typeof input.ts !== "number" || !Number.isFinite(input.ts)) return null;
  const playback = isMediaPlaybackState(input.playback)
    ? input.playback
    : "none";
  const packageName = clipMediaField(
    input.packageName,
    MAX_MEDIA_PACKAGE_CHARS,
  );
  const volumePercent = clampVolumePercent(input.volumePercent);
  return {
    title: clipMediaField(input.title, MAX_MEDIA_FIELD_CHARS),
    artist: clipMediaField(input.artist, MAX_MEDIA_FIELD_CHARS),
    album: clipMediaField(input.album, MAX_MEDIA_FIELD_CHARS),
    playback,
    ts: input.ts,
    ...(packageName ? { packageName } : {}),
    ...(volumePercent != null ? { volumePercent } : {}),
  };
}

export type MessagePayload =
  | ShareUrlPayload
  | ClipboardUpdatePayload
  | PingPayload
  | PongPayload
  | PairAckPayload
  | TermuxOpenUrlPayload
  | TermuxClipboardSetPayload
  | FileTransferPayload
  | FileOfferPayload
  | FileChunkPayload
  | FileAckPayload
  | FileDonePayload
  | FileAbortPayload
  | NotificationMirrorPayload
  | NotificationReplyPayload
  | NotificationActionPayload
  | NotificationDismissPayload
  | NotificationDismissedPayload
  | KeyboardTextPayload
  | KeyboardKeyPayload
  | KeyboardStatusPayload
  | FindPhonePayload
  | SpeakTextPayload
  | RemoteCommandPayload
  | RemoteCommandResultPayload
  | AdbScreencapRequestPayload
  | ScreenStreamPayload
  | NoteUpsertPayload
  | NoteDeletePayload
  | SecretUpsertPayload
  | SecretDeletePayload
  | VaultKeySharePayload
  | ClipboardHistoryUpsertPayload
  | ClipboardHistoryDeletePayload
  | DeviceStatusPayload
  | MediaStatePayload
  | MediaControlPayload
  | PhoneControlPayload
  | PhoneQuickStatePayload;

/** Cleartext body sealed inside the encrypted frame. */
export type MessageBody = {
  v: typeof PROTOCOL_VERSION;
  id: string;
  /** Sender device id */
  from: string;
  /** Optional target device id */
  to?: string;
  ts: number;
  payload: MessagePayload;
};

/**
 * Signed outer envelope. Ciphertext is opaque to the relay.
 * signature covers: version || from || nonce || ciphertext
 */
export type WireFrame = {
  v: typeof PROTOCOL_VERSION;
  from: string;
  /** Hex nonce for the sealed box */
  nonce: string;
  /** Hex ciphertext (includes Poly1305 tag) */
  ciphertext: string;
  /** Hex Ed25519 signature */
  signature: string;
};

export type KeyPairHex = {
  publicKey: string;
  privateKey: string;
};

export type DeviceKeys = {
  deviceId: string;
  ed25519: KeyPairHex;
  x25519: KeyPairHex;
};
