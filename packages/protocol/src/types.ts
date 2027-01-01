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
  | "folder_sync_status"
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
  | "phone_quick_state"
  | "photo_list_request"
  | "photo_list"
  | "photo_fetch"
  | "photo_status"
  | "message_status"
  | "message_thread_request"
  | "message_thread"
  | "message_list_request"
  | "message_incoming"
  | "message_send"
  | "message_send_result"
  | "message_mms_fetch"
  | "call_status"
  | "call_state"
  | "call_history_request"
  | "call_history"
  | "call_dial"
  | "call_dial_result"
  | "terminal_open"
  | "terminal_data"
  | "terminal_resize"
  | "terminal_close"
  | "location_request"
  | "location_share"
  | "location_status"
  | "camera_capture"
  | "camera_status";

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
export type FileTransferPurpose =
  | "file"
  | "clipboard"
  | "photo"
  | "photo_thumb"
  | "photo_backup"
  | "mms"
  | "camera";

export const FILE_TRANSFER_PURPOSES: readonly FileTransferPurpose[] = [
  "file",
  "clipboard",
  "photo",
  "photo_thumb",
  "photo_backup",
  "mms",
  "camera",
] as const;

export function isFileTransferPurpose(
  value: unknown,
): value is FileTransferPurpose {
  return (
    typeof value === "string" &&
    (FILE_TRANSFER_PURPOSES as readonly string[]).includes(value)
  );
}

/** Unknown or omitted purpose stays a normal file save (older peers). */
export function normalizeFileTransferPurpose(
  value: unknown,
): FileTransferPurpose {
  return isFileTransferPurpose(value) ? value : "file";
}

/** Clipboard images may use the relay; other purposes follow the file policy. */
export function filePurposeUsesLanOnly(purpose: FileTransferPurpose): boolean {
  return purpose !== "clipboard";
}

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
  /**
   * Optional playback offset in whole seconds. Older peers ignore it.
   * Receivers apply it only for recognised video hosts, then re-check the
   * URL allowlist before opening.
   */
  timestampSeconds?: number;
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
  /**
   * Folder-sync sends only: `"two-way"` when the sender has two-way opt-in
   * on. Omit = legacy one-way (older peers and default sends).
   */
  folderSyncMode?: FolderSyncMode;
  /**
   * Folder-sync sends in two-way mode: sha256 hex of the last-synced
   * baseline content for this path, when the sender ledger knows it.
   * Receivers use it (with their own ledger) to detect both-sided changes.
   */
  syncBaseHash?: string;
  /** Folder-sync sends in two-way mode: sender file mtime, epoch ms. */
  mtimeMs?: number;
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
  /** Folder-sync sends only: `"two-way"` when the sender opted in (see above). */
  folderSyncMode?: FolderSyncMode;
  /** Folder-sync two-way sends: sha256 hex of the sender's last-synced baseline. */
  syncBaseHash?: string;
  /** Folder-sync two-way sends: sender file mtime, epoch ms. */
  mtimeMs?: number;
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

/**
 * Folder-sync direction negotiated per send. `"one-way"` is the legacy
 * behaviour (and the wire default when the field is omitted); `"two-way"`
 * is only declared by a sender whose user explicitly opted in, and a
 * receiver only honours it when its own user has opted in too.
 */
export type FolderSyncMode = "one-way" | "two-way";

/** Unknown or omitted mode stays legacy one-way (older peers). */
export function normalizeFolderSyncMode(
  value: unknown,
): FolderSyncMode | undefined {
  if (value === "two-way") return "two-way";
  if (value === "one-way") return "one-way";
  return undefined;
}

/** sha256 hex (64 chars, lowercased) or undefined when unusable. */
export function sanitizeFolderSyncHash(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const clean = value.trim().toLowerCase();
  return /^[0-9a-f]{64}$/.test(clean) ? clean : undefined;
}

/** Drop queued/stale `folder_sync_status` older than this on receive. */
export const FOLDER_SYNC_STATUS_MAX_AGE_MS = 120_000;

/**
 * Bidirectional opt-in snapshot for folder sync. Text-sized and
 * relay-safe; carries no file bytes. `enabled` mirrors the local watch
 * toggle, `twoWayEnabled` the local two-way opt-in (default off).
 * Effective two-way sync requires both peers to report `twoWayEnabled`.
 */
export type FolderSyncStatusPayload = {
  type: "folder_sync_status";
  enabled: boolean;
  twoWayEnabled: boolean;
  ts: number;
};

export function sanitizeFolderSyncStatus(input: {
  enabled?: unknown;
  twoWayEnabled?: unknown;
  ts?: unknown;
}): FolderSyncStatusPayload | null {
  if (typeof input.ts !== "number" || !Number.isFinite(input.ts)) return null;
  if (typeof input.enabled !== "boolean") return null;
  return {
    type: "folder_sync_status",
    enabled: input.enabled,
    twoWayEnabled: input.twoWayEnabled === true,
    ts: input.ts,
  };
}

/** True when `ts` is finite and within {@link FOLDER_SYNC_STATUS_MAX_AGE_MS} of `now`. */
export function isFreshFolderSyncStatus(
  ts: number,
  now: number = Date.now(),
): boolean {
  if (!Number.isFinite(ts)) return false;
  const age = now - ts;
  return age <= FOLDER_SYNC_STATUS_MAX_AGE_MS && age >= -60_000;
}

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

/** Max decoded terminal_data bytes per frame. */
export const MAX_TERMINAL_DATA_BYTES = 8192;

/** Min / max terminal dimensions (cols or rows). */
export const MIN_TERMINAL_DIM = 1;
export const MAX_TERMINAL_DIM = 1000;

/** Session id length bounds for terminal_* payloads. */
export const MIN_TERMINAL_SESSION_ID_CHARS = 8;
export const MAX_TERMINAL_SESSION_ID_CHARS = 64;

/** Max characters for terminal_close.reason. */
export const MAX_TERMINAL_CLOSE_REASON_CHARS = 200;

/** PC → phone: start an interactive Termux PTY. LAN only. */
export type TerminalOpenPayload = {
  type: "terminal_open";
  sessionId: string;
  cols: number;
  rows: number;
};

/** Either direction: PTY stdin (PC → phone) or stdout (phone → PC). LAN only. */
export type TerminalDataPayload = {
  type: "terminal_data";
  sessionId: string;
  /** Base64 of raw PTY bytes. */
  data: string;
};

/** PC → phone: update the PTY window size. LAN only. */
export type TerminalResizePayload = {
  type: "terminal_resize";
  sessionId: string;
  cols: number;
  rows: number;
};

/** Either direction: end the PTY. LAN only. */
export type TerminalClosePayload = {
  type: "terminal_close";
  sessionId: string;
  reason?: string;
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

/** Photos per `photo_list` page. Keeps the frame under the relay live cap. */
export const MAX_PHOTO_LIST_PAGE = 20;

/** Albums returned with a photo list. */
export const MAX_PHOTO_ALBUMS = 24;

export const MAX_PHOTO_ID_CHARS = 32;
export const MAX_PHOTO_NAME_CHARS = 120;
export const MAX_PHOTO_ALBUM_NAME_CHARS = 64;
export const MAX_PHOTO_MIME_CHARS = 64;
export const MAX_PHOTO_REQUEST_ID_CHARS = 32;

/** Decoded thumbnail cap. Full photos use the chunked file cap. */
export const MAX_PHOTO_THUMB_BYTES = 256 * 1024;

export const PHOTO_FETCH_KINDS = ["thumb", "full", "backup"] as const;
export type PhotoFetchKind = (typeof PHOTO_FETCH_KINDS)[number];

export type PhotoAlbumRef = {
  id: string;
  name: string;
  count: number;
};

export type PhotoItemRef = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  takenAt: number;
  albumId: string;
  width?: number;
  height?: number;
};

/** PC → phone. Metadata only; bytes travel later on `file_*`. */
export type PhotoListRequestPayload = {
  type: "photo_list_request";
  requestId: string;
  albumId?: string;
  offset?: number;
  limit?: number;
  /** When set, only items with takenAt >= sinceMs. */
  sinceMs?: number;
};

/** Phone → PC. `denied` means MediaStore access is missing. */
export type PhotoListPayload = {
  type: "photo_list";
  requestId: string;
  albums: PhotoAlbumRef[];
  photos: PhotoItemRef[];
  total: number;
  denied?: boolean;
  partial?: boolean;
  error?: string;
};

/** PC → phone. Phone answers with a purpose-tagged `file_*` transfer. */
export type PhotoFetchPayload = {
  type: "photo_fetch";
  requestId: string;
  photoId: string;
  kind: PhotoFetchKind;
};

/** Phone → PC opt-in snapshot. Text-sized, relay-safe. */
export type PhotoStatusPayload = {
  type: "photo_status";
  enabled: boolean;
  backupEnabled: boolean;
  denied: boolean;
  partial: boolean;
  newestTakenAt?: number;
  ts: number;
};

export function isPhotoFetchKind(value: unknown): value is PhotoFetchKind {
  return (
    typeof value === "string" &&
    (PHOTO_FETCH_KINDS as readonly string[]).includes(value)
  );
}

export function clipPhotoField(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

export function sanitizePhotoId(value: unknown): string {
  const id = clipPhotoField(value, MAX_PHOTO_ID_CHARS);
  return /^[0-9]+$/.test(id) ? id : "";
}

export function sanitizePhotoAlbum(input: unknown): PhotoAlbumRef | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as { id?: unknown; name?: unknown; count?: unknown };
  const id = sanitizePhotoId(raw.id);
  const name = clipPhotoField(raw.name, MAX_PHOTO_ALBUM_NAME_CHARS);
  if (!id || !name) return null;
  const count =
    typeof raw.count === "number" && Number.isFinite(raw.count)
      ? Math.max(0, Math.floor(raw.count))
      : 0;
  return { id, name, count };
}

export function sanitizePhotoItem(input: unknown): PhotoItemRef | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as {
    id?: unknown;
    name?: unknown;
    mimeType?: unknown;
    size?: unknown;
    takenAt?: unknown;
    albumId?: unknown;
    width?: unknown;
    height?: unknown;
  };
  const id = sanitizePhotoId(raw.id);
  const name = clipPhotoField(raw.name, MAX_PHOTO_NAME_CHARS);
  const albumId = sanitizePhotoId(raw.albumId);
  if (!id || !name || !albumId) return null;
  const size =
    typeof raw.size === "number" && Number.isFinite(raw.size) && raw.size >= 0
      ? Math.floor(raw.size)
      : 0;
  const takenAt =
    typeof raw.takenAt === "number" && Number.isFinite(raw.takenAt)
      ? Math.max(0, Math.floor(raw.takenAt))
      : 0;
  const mimeType =
    clipPhotoField(raw.mimeType, MAX_PHOTO_MIME_CHARS) || "image/jpeg";
  const width =
    typeof raw.width === "number" && Number.isFinite(raw.width) && raw.width > 0
      ? Math.floor(raw.width)
      : undefined;
  const height =
    typeof raw.height === "number" &&
    Number.isFinite(raw.height) &&
    raw.height > 0
      ? Math.floor(raw.height)
      : undefined;
  return {
    id,
    name,
    mimeType,
    size,
    takenAt,
    albumId,
    ...(width != null ? { width } : {}),
    ...(height != null ? { height } : {}),
  };
}

export function sanitizePhotoListRequest(input: {
  requestId?: unknown;
  albumId?: unknown;
  offset?: unknown;
  limit?: unknown;
  sinceMs?: unknown;
}): PhotoListRequestPayload | null {
  const requestId = clipPhotoField(input.requestId, MAX_PHOTO_REQUEST_ID_CHARS);
  if (!requestId) return null;
  const albumId = sanitizePhotoId(input.albumId);
  const offset =
    typeof input.offset === "number" && Number.isFinite(input.offset)
      ? Math.max(0, Math.floor(input.offset))
      : 0;
  const limitRaw =
    typeof input.limit === "number" && Number.isFinite(input.limit)
      ? Math.floor(input.limit)
      : MAX_PHOTO_LIST_PAGE;
  const limit = Math.min(MAX_PHOTO_LIST_PAGE, Math.max(1, limitRaw));
  const sinceMs =
    typeof input.sinceMs === "number" &&
    Number.isFinite(input.sinceMs) &&
    input.sinceMs > 0
      ? Math.floor(input.sinceMs)
      : undefined;
  return {
    type: "photo_list_request",
    requestId,
    offset,
    limit,
    ...(albumId ? { albumId } : {}),
    ...(sinceMs != null ? { sinceMs } : {}),
  };
}

export function sanitizePhotoList(input: {
  requestId?: unknown;
  albums?: unknown;
  photos?: unknown;
  total?: unknown;
  denied?: unknown;
  partial?: unknown;
  error?: unknown;
}): PhotoListPayload | null {
  const requestId = clipPhotoField(input.requestId, MAX_PHOTO_REQUEST_ID_CHARS);
  if (!requestId) return null;
  const albums: PhotoAlbumRef[] = [];
  if (Array.isArray(input.albums)) {
    for (const row of input.albums) {
      const album = sanitizePhotoAlbum(row);
      if (!album) continue;
      albums.push(album);
      if (albums.length >= MAX_PHOTO_ALBUMS) break;
    }
  }
  const photos: PhotoItemRef[] = [];
  if (Array.isArray(input.photos)) {
    for (const row of input.photos) {
      const photo = sanitizePhotoItem(row);
      if (!photo) continue;
      photos.push(photo);
      if (photos.length >= MAX_PHOTO_LIST_PAGE) break;
    }
  }
  const total =
    typeof input.total === "number" && Number.isFinite(input.total)
      ? Math.max(0, Math.floor(input.total))
      : photos.length;
  const error = clipPhotoField(input.error, 160);
  return {
    type: "photo_list",
    requestId,
    albums,
    photos,
    total,
    ...(input.denied === true ? { denied: true } : {}),
    ...(input.partial === true ? { partial: true } : {}),
    ...(error ? { error } : {}),
  };
}

export function sanitizePhotoFetch(input: {
  requestId?: unknown;
  photoId?: unknown;
  kind?: unknown;
}): PhotoFetchPayload | null {
  const requestId = clipPhotoField(input.requestId, MAX_PHOTO_REQUEST_ID_CHARS);
  const photoId = sanitizePhotoId(input.photoId);
  if (!requestId || !photoId || !isPhotoFetchKind(input.kind)) return null;
  return {
    type: "photo_fetch",
    requestId,
    photoId,
    kind: input.kind,
  };
}

export function sanitizePhotoStatus(input: {
  enabled?: unknown;
  backupEnabled?: unknown;
  denied?: unknown;
  partial?: unknown;
  newestTakenAt?: unknown;
  ts?: unknown;
}): PhotoStatusPayload | null {
  if (typeof input.ts !== "number" || !Number.isFinite(input.ts)) return null;
  if (typeof input.enabled !== "boolean") return null;
  const newestTakenAt =
    typeof input.newestTakenAt === "number" &&
    Number.isFinite(input.newestTakenAt) &&
    input.newestTakenAt > 0
      ? Math.floor(input.newestTakenAt)
      : undefined;
  return {
    type: "photo_status",
    enabled: input.enabled,
    backupEnabled: input.backupEnabled === true,
    denied: input.denied === true,
    partial: input.partial === true,
    ts: input.ts,
    ...(newestTakenAt != null ? { newestTakenAt } : {}),
  };
}

/** Sensor request ids match the photo-request cap. */
export const MAX_SENSOR_REQUEST_ID_CHARS = 32;

/** Phone consent / location fetch must finish inside this window. */
export const SENSOR_REQUEST_TIMEOUT_MS = 45_000;

export const MAX_SENSOR_ERROR_CHARS = 160;

/** PC → phone. One-shot foreground location; never continuous tracking. */
export type LocationRequestPayload = {
  type: "location_request";
  requestId: string;
};

/** Phone → PC. Coordinates for one location_request. Text-sized, relay-safe. */
export type LocationSharePayload = {
  type: "location_share";
  requestId: string;
  lat: number;
  lon: number;
  accuracyM?: number;
  timestampMs: number;
};

/** Phone → PC. Fail-closed reply when location cannot be shared. */
export type LocationStatusPayload = {
  type: "location_status";
  requestId: string;
  error: string;
};

/** PC → phone. Still capture after an on-device consent prompt. */
export type CameraCapturePayload = {
  type: "camera_capture";
  requestId: string;
};

/** Phone → PC. Capture progress / fail-closed status. Bytes use file_* . */
export type CameraStatusPayload = {
  type: "camera_status";
  requestId: string;
  ok?: boolean;
  error?: string;
  name?: string;
};

export function clipSensorField(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

export function sanitizeSensorRequestId(value: unknown): string {
  return clipSensorField(value, MAX_SENSOR_REQUEST_ID_CHARS);
}

function finiteCoord(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return value;
}

export function sanitizeLocationRequest(input: {
  requestId?: unknown;
}): LocationRequestPayload | null {
  const requestId = sanitizeSensorRequestId(input.requestId);
  if (!requestId) return null;
  return { type: "location_request", requestId };
}

export function sanitizeLocationShare(input: {
  requestId?: unknown;
  lat?: unknown;
  lon?: unknown;
  accuracyM?: unknown;
  timestampMs?: unknown;
}): LocationSharePayload | null {
  const requestId = sanitizeSensorRequestId(input.requestId);
  const lat = finiteCoord(input.lat, -90, 90);
  const lon = finiteCoord(input.lon, -180, 180);
  if (!requestId || lat == null || lon == null) return null;
  if (
    typeof input.timestampMs !== "number" ||
    !Number.isFinite(input.timestampMs) ||
    input.timestampMs <= 0
  ) {
    return null;
  }
  const accuracyM =
    typeof input.accuracyM === "number" &&
    Number.isFinite(input.accuracyM) &&
    input.accuracyM >= 0
      ? input.accuracyM
      : undefined;
  return {
    type: "location_share",
    requestId,
    lat,
    lon,
    timestampMs: Math.floor(input.timestampMs),
    ...(accuracyM != null ? { accuracyM } : {}),
  };
}

export function sanitizeLocationStatus(input: {
  requestId?: unknown;
  error?: unknown;
}): LocationStatusPayload | null {
  const requestId = sanitizeSensorRequestId(input.requestId);
  const error = clipSensorField(input.error, MAX_SENSOR_ERROR_CHARS);
  if (!requestId || !error) return null;
  return { type: "location_status", requestId, error };
}

export function sanitizeCameraCapture(input: {
  requestId?: unknown;
}): CameraCapturePayload | null {
  const requestId = sanitizeSensorRequestId(input.requestId);
  if (!requestId) return null;
  return { type: "camera_capture", requestId };
}

export function sanitizeCameraStatus(input: {
  requestId?: unknown;
  ok?: unknown;
  error?: unknown;
  name?: unknown;
}): CameraStatusPayload | null {
  const requestId = sanitizeSensorRequestId(input.requestId);
  if (!requestId) return null;
  const error = clipSensorField(input.error, MAX_SENSOR_ERROR_CHARS);
  const name = clipSensorField(input.name, 120);
  const ok = input.ok === true;
  if (!ok && !error) return null;
  return {
    type: "camera_status",
    requestId,
    ...(ok ? { ok: true } : {}),
    ...(error ? { error } : {}),
    ...(name ? { name } : {}),
  };
}

/** OpenStreetMap URL for a shared fix. Callers still run parseAllowedUrl. */
export function locationMapUrl(lat: number, lon: number): string {
  const cleanLat = finiteCoord(lat, -90, 90);
  const cleanLon = finiteCoord(lon, -180, 180);
  if (cleanLat == null || cleanLon == null) return "";
  return `https://www.openstreetmap.org/?mlat=${cleanLat}&mlon=${cleanLon}#map=16/${cleanLat}/${cleanLon}`;
}

/** `YYYY/MM/safe-name` under the PC backup folder. Never walks upward. */
export function photoBackupRelativePath(takenAt: number, name: string): string {
  const date = takenAt > 0 ? new Date(takenAt) : null;
  const year =
    date && Number.isFinite(date.getTime())
      ? String(date.getFullYear())
      : "unknown";
  const month =
    date && Number.isFinite(date.getTime())
      ? String(date.getMonth() + 1).padStart(2, "0")
      : "unknown";
  const base = clipPhotoField(name, MAX_PHOTO_NAME_CHARS)
    .replace(/[\\/]+/g, "_")
    .replace(/^\.+/, "")
    .slice(0, MAX_PHOTO_NAME_CHARS);
  const safe = base || "photo.jpg";
  return `${year}/${month}/${safe}`;
}

/** Threads per `message_thread` page. Keeps the frame under the relay queue cap. */
export const MAX_MESSAGE_THREAD_PAGE = 8;

/** Messages per `message_incoming` page. */
export const MAX_MESSAGE_LIST_PAGE = 12;

export const MAX_MESSAGE_ID_CHARS = 24;
export const MAX_MESSAGE_THREAD_ID_CHARS = 24;
export const MAX_MESSAGE_ADDRESS_CHARS = 32;
export const MAX_MESSAGE_BODY_CHARS = 500;
export const MAX_MESSAGE_SNIPPET_CHARS = 120;
export const MAX_MESSAGE_REQUEST_ID_CHARS = 32;
export const MAX_MESSAGE_ERROR_CHARS = 160;

export const MESSAGE_KINDS = ["sms", "mms"] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

export const MESSAGE_DIRECTIONS = ["in", "out"] as const;
export type MessageDirection = (typeof MESSAGE_DIRECTIONS)[number];

export type MessageThreadRef = {
  id: string;
  address: string;
  snippet: string;
  date: number;
  unread: number;
  kind: MessageKind;
};

export type MessageItemRef = {
  id: string;
  threadId: string;
  address: string;
  body: string;
  date: number;
  direction: MessageDirection;
  kind: MessageKind;
  /** MMS part count. Bytes travel later on existing `file_*` frames. */
  attachmentCount?: number;
};

/** Phone → PC opt-in snapshot. Text-sized, relay-safe. */
export type MessageStatusPayload = {
  type: "message_status";
  enabled: boolean;
  /** READ_SMS missing. Inbox then uses mirrored chat notifications only. */
  denied: boolean;
  canSend: boolean;
  ts: number;
};

/** PC → phone. */
export type MessageThreadRequestPayload = {
  type: "message_thread_request";
  requestId: string;
  offset?: number;
  limit?: number;
};

/** Phone → PC. One page of SMS/MMS threads. No message bodies beyond the snippet. */
export type MessageThreadPayload = {
  type: "message_thread";
  requestId: string;
  threads: MessageThreadRef[];
  total: number;
  denied?: boolean;
  error?: string;
};

/** PC → phone. */
export type MessageListRequestPayload = {
  type: "message_list_request";
  requestId: string;
  threadId: string;
  offset?: number;
  limit?: number;
};

/**
 * Phone → PC. Live inbound SMS (`requestId` omitted, one item) or one page
 * answering `message_list_request`.
 */
export type MessageIncomingPayload = {
  type: "message_incoming";
  requestId?: string;
  threadId?: string;
  messages: MessageItemRef[];
  total?: number;
  denied?: boolean;
  error?: string;
};

/** PC → phone. SMS send. Chat replies stay on `notification_reply`. */
export type MessageSendPayload = {
  type: "message_send";
  requestId: string;
  address: string;
  body: string;
  threadId?: string;
};

/** Phone → PC. */
export type MessageSendResultPayload = {
  type: "message_send_result";
  requestId: string;
  ok: boolean;
  error?: string;
};

/** Max MMS parts the phone will export for one `message_mms_fetch`. */
export const MAX_MMS_ATTACHMENTS = 8;

/** PC → phone. Phone answers with purpose-tagged `file_*` transfers. */
export type MessageMmsFetchPayload = {
  type: "message_mms_fetch";
  requestId: string;
  messageId: string;
};

export function isMessageKind(value: unknown): value is MessageKind {
  return (
    typeof value === "string" &&
    (MESSAGE_KINDS as readonly string[]).includes(value)
  );
}

export function isMessageDirection(value: unknown): value is MessageDirection {
  return (
    typeof value === "string" &&
    (MESSAGE_DIRECTIONS as readonly string[]).includes(value)
  );
}

export function clipMessageField(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

/** SMS/MMS row ids and thread ids are decimal digits. */
export function sanitizeMessageId(value: unknown): string {
  const id = clipMessageField(value, MAX_MESSAGE_ID_CHARS);
  return /^[0-9]+$/.test(id) ? id : "";
}

export function sanitizeMessageThreadId(value: unknown): string {
  const id = clipMessageField(value, MAX_MESSAGE_THREAD_ID_CHARS);
  return /^[0-9]+$/.test(id) ? id : "";
}

/**
 * SMS addresses: phone numbers and alphanumeric sender ids.
 * URLs and path-like strings are rejected.
 */
export function sanitizeMessageAddress(value: unknown): string {
  const raw = clipMessageField(value, MAX_MESSAGE_ADDRESS_CHARS);
  if (!raw) return "";
  if (/[:/\\?#]/.test(raw)) return "";
  if (!/^[+0-9A-Za-z][0-9A-Za-z +()._-]{0,31}$/.test(raw)) return "";
  return raw;
}

/** `message_send` may only target a dialable number, never a sender id. */
export function isDialableMessageAddress(value: unknown): boolean {
  const address = sanitizeMessageAddress(value);
  if (!address) return false;
  const compact = address.replace(/[\s().-]/g, "");
  return /^\+?[0-9]{3,20}$/.test(compact);
}

export function sanitizeMessageThreadRef(
  input: unknown,
): MessageThreadRef | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as {
    id?: unknown;
    address?: unknown;
    snippet?: unknown;
    date?: unknown;
    unread?: unknown;
    kind?: unknown;
  };
  const id = sanitizeMessageThreadId(raw.id);
  const address = sanitizeMessageAddress(raw.address);
  if (!id || !address) return null;
  const date =
    typeof raw.date === "number" && Number.isFinite(raw.date)
      ? Math.max(0, Math.floor(raw.date))
      : 0;
  const unread =
    typeof raw.unread === "number" && Number.isFinite(raw.unread)
      ? Math.max(0, Math.floor(raw.unread))
      : 0;
  return {
    id,
    address,
    snippet: clipMessageField(raw.snippet, MAX_MESSAGE_SNIPPET_CHARS),
    date,
    unread,
    kind: isMessageKind(raw.kind) ? raw.kind : "sms",
  };
}

export function sanitizeMessageItem(input: unknown): MessageItemRef | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as {
    id?: unknown;
    threadId?: unknown;
    address?: unknown;
    body?: unknown;
    date?: unknown;
    direction?: unknown;
    kind?: unknown;
    attachmentCount?: unknown;
  };
  const id = sanitizeMessageId(raw.id);
  const threadId = sanitizeMessageThreadId(raw.threadId);
  const address = sanitizeMessageAddress(raw.address);
  if (!id || !threadId || !address) return null;
  const date =
    typeof raw.date === "number" && Number.isFinite(raw.date)
      ? Math.max(0, Math.floor(raw.date))
      : 0;
  const attachmentCount =
    typeof raw.attachmentCount === "number" &&
    Number.isFinite(raw.attachmentCount) &&
    raw.attachmentCount > 0
      ? Math.min(16, Math.floor(raw.attachmentCount))
      : undefined;
  return {
    id,
    threadId,
    address,
    body: clipMessageField(raw.body, MAX_MESSAGE_BODY_CHARS),
    date,
    direction: isMessageDirection(raw.direction) ? raw.direction : "in",
    kind: isMessageKind(raw.kind) ? raw.kind : "sms",
    ...(attachmentCount != null ? { attachmentCount } : {}),
  };
}

function sanitizeMessagePage(
  offset: unknown,
  limit: unknown,
  max: number,
): { offset: number; limit: number } {
  const cleanOffset =
    typeof offset === "number" && Number.isFinite(offset)
      ? Math.max(0, Math.floor(offset))
      : 0;
  const limitRaw =
    typeof limit === "number" && Number.isFinite(limit)
      ? Math.floor(limit)
      : max;
  return {
    offset: cleanOffset,
    limit: Math.min(max, Math.max(1, limitRaw)),
  };
}

export function sanitizeMessageStatus(input: {
  enabled?: unknown;
  denied?: unknown;
  canSend?: unknown;
  ts?: unknown;
}): MessageStatusPayload | null {
  if (typeof input.ts !== "number" || !Number.isFinite(input.ts)) return null;
  if (typeof input.enabled !== "boolean") return null;
  return {
    type: "message_status",
    enabled: input.enabled,
    denied: input.denied === true,
    canSend: input.canSend === true,
    ts: input.ts,
  };
}

export function sanitizeMessageThreadRequest(input: {
  requestId?: unknown;
  offset?: unknown;
  limit?: unknown;
}): MessageThreadRequestPayload | null {
  const requestId = clipMessageField(
    input.requestId,
    MAX_MESSAGE_REQUEST_ID_CHARS,
  );
  if (!requestId) return null;
  const page = sanitizeMessagePage(
    input.offset,
    input.limit,
    MAX_MESSAGE_THREAD_PAGE,
  );
  return {
    type: "message_thread_request",
    requestId,
    offset: page.offset,
    limit: page.limit,
  };
}

export function sanitizeMessageThread(input: {
  requestId?: unknown;
  threads?: unknown;
  total?: unknown;
  denied?: unknown;
  error?: unknown;
}): MessageThreadPayload | null {
  const requestId = clipMessageField(
    input.requestId,
    MAX_MESSAGE_REQUEST_ID_CHARS,
  );
  if (!requestId) return null;
  const threads: MessageThreadRef[] = [];
  if (Array.isArray(input.threads)) {
    for (const row of input.threads) {
      const thread = sanitizeMessageThreadRef(row);
      if (!thread) continue;
      threads.push(thread);
      if (threads.length >= MAX_MESSAGE_THREAD_PAGE) break;
    }
  }
  const total =
    typeof input.total === "number" && Number.isFinite(input.total)
      ? Math.max(0, Math.floor(input.total))
      : threads.length;
  const error = clipMessageField(input.error, MAX_MESSAGE_ERROR_CHARS);
  return {
    type: "message_thread",
    requestId,
    threads,
    total,
    ...(input.denied === true ? { denied: true } : {}),
    ...(error ? { error } : {}),
  };
}

export function sanitizeMessageListRequest(input: {
  requestId?: unknown;
  threadId?: unknown;
  offset?: unknown;
  limit?: unknown;
}): MessageListRequestPayload | null {
  const requestId = clipMessageField(
    input.requestId,
    MAX_MESSAGE_REQUEST_ID_CHARS,
  );
  const threadId = sanitizeMessageThreadId(input.threadId);
  if (!requestId || !threadId) return null;
  const page = sanitizeMessagePage(
    input.offset,
    input.limit,
    MAX_MESSAGE_LIST_PAGE,
  );
  return {
    type: "message_list_request",
    requestId,
    threadId,
    offset: page.offset,
    limit: page.limit,
  };
}

export function sanitizeMessageIncoming(input: {
  requestId?: unknown;
  threadId?: unknown;
  messages?: unknown;
  total?: unknown;
  denied?: unknown;
  error?: unknown;
}): MessageIncomingPayload | null {
  const requestId = clipMessageField(
    input.requestId,
    MAX_MESSAGE_REQUEST_ID_CHARS,
  );
  const threadId = sanitizeMessageThreadId(input.threadId);
  const messages: MessageItemRef[] = [];
  if (Array.isArray(input.messages)) {
    for (const row of input.messages) {
      const item = sanitizeMessageItem(row);
      if (!item) continue;
      messages.push(item);
      if (messages.length >= MAX_MESSAGE_LIST_PAGE) break;
    }
  }
  if (!requestId && messages.length === 0) return null;
  const total =
    typeof input.total === "number" && Number.isFinite(input.total)
      ? Math.max(0, Math.floor(input.total))
      : messages.length;
  const error = clipMessageField(input.error, MAX_MESSAGE_ERROR_CHARS);
  return {
    type: "message_incoming",
    messages,
    ...(requestId ? { requestId, total } : {}),
    ...(threadId ? { threadId } : {}),
    ...(input.denied === true ? { denied: true } : {}),
    ...(error ? { error } : {}),
  };
}

export function sanitizeMessageSend(input: {
  requestId?: unknown;
  address?: unknown;
  body?: unknown;
  threadId?: unknown;
}): MessageSendPayload | null {
  const requestId = clipMessageField(
    input.requestId,
    MAX_MESSAGE_REQUEST_ID_CHARS,
  );
  const address = sanitizeMessageAddress(input.address);
  const body = clipMessageField(input.body, MAX_MESSAGE_BODY_CHARS);
  const threadId = sanitizeMessageThreadId(input.threadId);
  if (!requestId || !address || !body || !isDialableMessageAddress(address)) {
    return null;
  }
  return {
    type: "message_send",
    requestId,
    address,
    body,
    ...(threadId ? { threadId } : {}),
  };
}

export function sanitizeMessageMmsFetch(input: {
  requestId?: unknown;
  messageId?: unknown;
}): MessageMmsFetchPayload | null {
  const requestId = clipMessageField(
    input.requestId,
    MAX_MESSAGE_REQUEST_ID_CHARS,
  );
  const messageId = sanitizeMessageId(input.messageId);
  if (!requestId || !messageId) return null;
  return { type: "message_mms_fetch", requestId, messageId };
}

/** `mms/<messageId>/<safe-name>` under the PC incoming folder. Never walks upward. */
export function mmsAttachmentRelativePath(
  messageId: string,
  name: string,
): string {
  const id = sanitizeMessageId(messageId) || "unknown";
  const base = clipMessageField(name, 80)
    .replace(/[\\/]+/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 80);
  const safe = base || "attachment.bin";
  return `mms/${id}/${safe}`;
}

export function sanitizeMessageSendResult(input: {
  requestId?: unknown;
  ok?: unknown;
  error?: unknown;
}): MessageSendResultPayload | null {
  const requestId = clipMessageField(
    input.requestId,
    MAX_MESSAGE_REQUEST_ID_CHARS,
  );
  if (!requestId || typeof input.ok !== "boolean") return null;
  const error = clipMessageField(input.error, MAX_MESSAGE_ERROR_CHARS);
  return {
    type: "message_send_result",
    requestId,
    ok: input.ok,
    ...(error ? { error } : {}),
  };
}

/** Calls per `call_history` page. Keeps the frame under the relay queue cap. */
export const MAX_CALL_HISTORY_PAGE = 12;

export const MAX_CALL_ID_CHARS = 24;
export const MAX_CALL_NAME_CHARS = 64;
export const MAX_CALL_NUMBER_CHARS = 32;
export const MAX_CALL_REQUEST_ID_CHARS = 32;
export const MAX_CALL_ERROR_CHARS = 160;

/** Drop queued/stale `call_state` older than this on receive. */
export const CALL_STATE_MAX_AGE_MS = 120_000;

export const CALL_LIVE_STATES = ["idle", "ringing", "offhook"] as const;
export type CallLiveState = (typeof CALL_LIVE_STATES)[number];

export const CALL_DIRECTIONS = ["in", "out"] as const;
export type CallDirection = (typeof CALL_DIRECTIONS)[number];

export const CALL_LOG_KINDS = [
  "incoming",
  "outgoing",
  "missed",
  "rejected",
  "blocked",
  "voicemail",
] as const;
export type CallLogKind = (typeof CALL_LOG_KINDS)[number];

export type CallLogRef = {
  id: string;
  number: string;
  name: string;
  date: number;
  durationSec: number;
  kind: CallLogKind;
};

/** Phone → PC opt-in snapshot. Text-sized, relay-safe. */
export type CallStatusPayload = {
  type: "call_status";
  enabled: boolean;
  /** READ_CALL_LOG missing. History stays empty; ringing mirror still works. */
  denied: boolean;
  canDial: boolean;
  ts: number;
};

/**
 * Phone → PC live call. LAN-first; text may fall back to the relay.
 * No audio. Receivers drop samples older than {@link CALL_STATE_MAX_AGE_MS}.
 */
export type CallStatePayload = {
  type: "call_state";
  state: CallLiveState;
  direction: CallDirection;
  number: string;
  name: string;
  ts: number;
};

/** PC → phone. */
export type CallHistoryRequestPayload = {
  type: "call_history_request";
  requestId: string;
  offset?: number;
  limit?: number;
};

/** Phone → PC. One page of CallLog rows. */
export type CallHistoryPayload = {
  type: "call_history";
  requestId: string;
  calls: CallLogRef[];
  total: number;
  denied?: boolean;
  error?: string;
};

/** PC → phone. Starts a cellular call via `ACTION_CALL`. */
export type CallDialPayload = {
  type: "call_dial";
  requestId: string;
  number: string;
};

/** Phone → PC. */
export type CallDialResultPayload = {
  type: "call_dial_result";
  requestId: string;
  ok: boolean;
  error?: string;
};

export function isCallLiveState(value: unknown): value is CallLiveState {
  return (
    typeof value === "string" &&
    (CALL_LIVE_STATES as readonly string[]).includes(value)
  );
}

export function isCallDirection(value: unknown): value is CallDirection {
  return (
    typeof value === "string" &&
    (CALL_DIRECTIONS as readonly string[]).includes(value)
  );
}

export function isCallLogKind(value: unknown): value is CallLogKind {
  return (
    typeof value === "string" &&
    (CALL_LOG_KINDS as readonly string[]).includes(value)
  );
}

export function clipCallField(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

/** CallLog row ids are decimal digits. */
export function sanitizeCallId(value: unknown): string {
  const id = clipCallField(value, MAX_CALL_ID_CHARS);
  return /^[0-9]+$/.test(id) ? id : "";
}

/**
 * Dialable phone numbers only. URLs, sender ids, and command strings are
 * rejected. Empty is allowed on live `call_state` when the caller withheld
 * the number.
 */
export function sanitizeCallNumber(value: unknown): string {
  const raw = clipCallField(value, MAX_CALL_NUMBER_CHARS);
  if (!raw) return "";
  if (/[:/\\?#]/.test(raw)) return "";
  const compact = raw.replace(/[\s().-]/g, "");
  if (!/^\+?[0-9]{3,20}$/.test(compact)) return "";
  return raw;
}

export function isDialableCallNumber(value: unknown): boolean {
  return sanitizeCallNumber(value).length > 0;
}

export function isFreshCallState(
  ts: number,
  now: number = Date.now(),
): boolean {
  if (!Number.isFinite(ts)) return false;
  const age = now - ts;
  return age <= CALL_STATE_MAX_AGE_MS && age >= -60_000;
}

export function sanitizeCallLogRef(input: unknown): CallLogRef | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as {
    id?: unknown;
    number?: unknown;
    name?: unknown;
    date?: unknown;
    durationSec?: unknown;
    kind?: unknown;
  };
  const id = sanitizeCallId(raw.id);
  if (!id) return null;
  const date =
    typeof raw.date === "number" && Number.isFinite(raw.date)
      ? Math.max(0, Math.floor(raw.date))
      : 0;
  const durationSec =
    typeof raw.durationSec === "number" && Number.isFinite(raw.durationSec)
      ? Math.max(0, Math.floor(raw.durationSec))
      : 0;
  return {
    id,
    number: sanitizeCallNumber(raw.number),
    name: clipCallField(raw.name, MAX_CALL_NAME_CHARS),
    date,
    durationSec,
    kind: isCallLogKind(raw.kind) ? raw.kind : "incoming",
  };
}

function sanitizeCallPage(
  offset: unknown,
  limit: unknown,
): { offset: number; limit: number } {
  const cleanOffset =
    typeof offset === "number" && Number.isFinite(offset)
      ? Math.max(0, Math.floor(offset))
      : 0;
  const limitRaw =
    typeof limit === "number" && Number.isFinite(limit)
      ? Math.floor(limit)
      : MAX_CALL_HISTORY_PAGE;
  return {
    offset: cleanOffset,
    limit: Math.min(MAX_CALL_HISTORY_PAGE, Math.max(1, limitRaw)),
  };
}

export function sanitizeCallStatus(input: {
  enabled?: unknown;
  denied?: unknown;
  canDial?: unknown;
  ts?: unknown;
}): CallStatusPayload | null {
  if (typeof input.ts !== "number" || !Number.isFinite(input.ts)) return null;
  if (typeof input.enabled !== "boolean") return null;
  return {
    type: "call_status",
    enabled: input.enabled,
    denied: input.denied === true,
    canDial: input.canDial === true,
    ts: input.ts,
  };
}

export function sanitizeCallState(input: {
  state?: unknown;
  direction?: unknown;
  number?: unknown;
  name?: unknown;
  ts?: unknown;
}): CallStatePayload | null {
  if (typeof input.ts !== "number" || !Number.isFinite(input.ts)) return null;
  if (!isCallLiveState(input.state)) return null;
  if (!isCallDirection(input.direction)) return null;
  const numberRaw = clipCallField(input.number, MAX_CALL_NUMBER_CHARS);
  const number = numberRaw ? sanitizeCallNumber(numberRaw) : "";
  if (numberRaw && !number) return null;
  return {
    type: "call_state",
    state: input.state,
    direction: input.direction,
    number,
    name: clipCallField(input.name, MAX_CALL_NAME_CHARS),
    ts: input.ts,
  };
}

export function sanitizeCallHistoryRequest(input: {
  requestId?: unknown;
  offset?: unknown;
  limit?: unknown;
}): CallHistoryRequestPayload | null {
  const requestId = clipCallField(input.requestId, MAX_CALL_REQUEST_ID_CHARS);
  if (!requestId) return null;
  const page = sanitizeCallPage(input.offset, input.limit);
  return {
    type: "call_history_request",
    requestId,
    offset: page.offset,
    limit: page.limit,
  };
}

export function sanitizeCallHistory(input: {
  requestId?: unknown;
  calls?: unknown;
  total?: unknown;
  denied?: unknown;
  error?: unknown;
}): CallHistoryPayload | null {
  const requestId = clipCallField(input.requestId, MAX_CALL_REQUEST_ID_CHARS);
  if (!requestId) return null;
  const calls: CallLogRef[] = [];
  if (Array.isArray(input.calls)) {
    for (const row of input.calls) {
      const call = sanitizeCallLogRef(row);
      if (!call) continue;
      calls.push(call);
      if (calls.length >= MAX_CALL_HISTORY_PAGE) break;
    }
  }
  const total =
    typeof input.total === "number" && Number.isFinite(input.total)
      ? Math.max(0, Math.floor(input.total))
      : calls.length;
  const error = clipCallField(input.error, MAX_CALL_ERROR_CHARS);
  return {
    type: "call_history",
    requestId,
    calls,
    total,
    ...(input.denied === true ? { denied: true } : {}),
    ...(error ? { error } : {}),
  };
}

export function sanitizeCallDial(input: {
  requestId?: unknown;
  number?: unknown;
}): CallDialPayload | null {
  const requestId = clipCallField(input.requestId, MAX_CALL_REQUEST_ID_CHARS);
  const number = sanitizeCallNumber(input.number);
  if (!requestId || !number) return null;
  return { type: "call_dial", requestId, number };
}

export function sanitizeCallDialResult(input: {
  requestId?: unknown;
  ok?: unknown;
  error?: unknown;
}): CallDialResultPayload | null {
  const requestId = clipCallField(input.requestId, MAX_CALL_REQUEST_ID_CHARS);
  if (!requestId || typeof input.ok !== "boolean") return null;
  const error = clipCallField(input.error, MAX_CALL_ERROR_CHARS);
  return {
    type: "call_dial_result",
    requestId,
    ok: input.ok,
    ...(error ? { error } : {}),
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
  | FolderSyncStatusPayload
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
  | PhoneQuickStatePayload
  | PhotoListRequestPayload
  | PhotoListPayload
  | PhotoFetchPayload
  | PhotoStatusPayload
  | MessageStatusPayload
  | MessageThreadRequestPayload
  | MessageThreadPayload
  | MessageListRequestPayload
  | MessageIncomingPayload
  | MessageSendPayload
  | MessageSendResultPayload
  | MessageMmsFetchPayload
  | CallStatusPayload
  | CallStatePayload
  | CallHistoryRequestPayload
  | CallHistoryPayload
  | CallDialPayload
  | CallDialResultPayload
  | TerminalOpenPayload
  | TerminalDataPayload
  | TerminalResizePayload
  | TerminalClosePayload
  | LocationRequestPayload
  | LocationSharePayload
  | LocationStatusPayload
  | CameraCapturePayload
  | CameraStatusPayload;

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
