import {
  deriveAeadKey,
  hashText,
  open,
  randomBytes,
  seal,
  sharedSecret,
  signFrame,
  verifyFrame,
} from "./crypto";
import { bytesToHex } from "./hex";
import type {
  DeviceKeys,
  KeyboardKeyId,
  KeyboardReceiverMode,
  MessageBody,
  FileTransferPurpose,
  MessagePayload,
  NotificationActionRef,
  PhotoFetchKind,
  PhotoListPayload,
  CallHistoryPayload,
  MessageIncomingPayload,
  MessageThreadPayload,
  RemoteShell,
  SecretKind,
  WireFrame,
} from "./types";
import {
  KEYBOARD_KEY_IDS,
  MAX_CLIPBOARD_HISTORY_TEXT_CHARS,
  MAX_KEYBOARD_TEXT_CHARS,
  MAX_NOTE_BODY_CHARS,
  MAX_NOTE_TITLE_CHARS,
  MAX_NOTIFICATION_ACTION_LABEL_CHARS,
  MAX_NOTIFICATION_KEY_CHARS,
  MAX_NOTIFICATION_REPLY_CHARS,
  MAX_REMOTE_COMMAND_CHARS,
  MAX_REMOTE_OUTPUT_CHARS,
  MAX_SECRET_LABEL_CHARS,
  MAX_SPEAK_TEXT_CHARS,
  MAX_TERMINAL_CLOSE_REASON_CHARS,
  MAX_TERMINAL_DATA_BYTES,
  MAX_TERMINAL_DIM,
  MAX_TERMINAL_SESSION_ID_CHARS,
  MIN_TERMINAL_DIM,
  MIN_TERMINAL_SESSION_ID_CHARS,
  PROTOCOL_VERSION,
  clampBatteryPercent,
  isMediaControlAction,
  isNotificationActionIndex,
  isPhoneControlAction,
  parseControlPercent,
  phoneControlNeedsPercent,
  sanitizeMediaState,
  sanitizeNotificationActions,
  sanitizePhoneQuickState,
  normalizeFileTransferPurpose,
  sanitizePhotoFetch,
  sanitizePhotoList,
  sanitizePhotoListRequest,
  sanitizePhotoStatus,
  sanitizeLocationRequest,
  sanitizeLocationShare,
  sanitizeLocationStatus,
  sanitizeCameraCapture,
  sanitizeCameraStatus,
  sanitizeMessageIncoming,
  sanitizeMessageListRequest,
  sanitizeMessageSend,
  sanitizeMessageSendResult,
  sanitizeMessageStatus,
  sanitizeMessageThread,
  sanitizeMessageThreadRequest,
  sanitizeMessageMmsFetch,
  sanitizeCallDial,
  sanitizeCallDialResult,
  sanitizeCallHistory,
  sanitizeCallHistoryRequest,
  sanitizeCallState,
  sanitizeCallStatus,
  normalizeFolderSyncMode,
  sanitizeFolderSyncHash,
  sanitizeFolderSyncStatus,
  type FolderSyncMode,
} from "./types";
import { normalizeRelativePath } from "./relativePath";
import {
  chunkByteOffset,
  clampResumeOffset,
  decodeChunkBitmap,
  fromBase64,
} from "./transfer";
import { parseAllowedUrl, sanitizeShareTimestampSeconds } from "./url";

export type PeerPublicKeys = {
  deviceId: string;
  ed25519PublicKey: string;
  x25519PublicKey: string;
};

export function createMessageBody(
  from: string,
  payload: MessagePayload,
  to?: string,
): MessageBody {
  return {
    v: PROTOCOL_VERSION,
    id: bytesToHex(randomBytes(12)),
    from,
    to,
    ts: Date.now(),
    payload,
  };
}

export function encryptFrame(
  body: MessageBody,
  local: DeviceKeys,
  peer: PeerPublicKeys,
): WireFrame {
  const shared = sharedSecret(local.x25519.privateKey, peer.x25519PublicKey);
  const key = deriveAeadKey(shared);
  const { nonce, ciphertext } = seal(JSON.stringify(body), key);
  const signature = signFrame(
    PROTOCOL_VERSION,
    local.deviceId,
    nonce,
    ciphertext,
    local.ed25519.privateKey,
  );
  return {
    v: PROTOCOL_VERSION,
    from: local.deviceId,
    nonce,
    ciphertext,
    signature,
  };
}

export type DecryptResult =
  { ok: true; body: MessageBody } | { ok: false; error: string };

export function decryptFrame(
  frame: WireFrame,
  local: DeviceKeys,
  peer: PeerPublicKeys,
): DecryptResult {
  if (frame.v !== PROTOCOL_VERSION) {
    return {
      ok: false,
      error: `unsupported protocol version ${String(frame.v)}`,
    };
  }
  if (frame.from !== peer.deviceId) {
    return { ok: false, error: "from does not match known peer" };
  }
  const valid = verifyFrame(
    frame.v,
    frame.from,
    frame.nonce,
    frame.ciphertext,
    frame.signature,
    peer.ed25519PublicKey,
  );
  if (!valid) {
    return { ok: false, error: "invalid signature" };
  }

  try {
    const shared = sharedSecret(local.x25519.privateKey, peer.x25519PublicKey);
    const key = deriveAeadKey(shared);
    const json = open(frame.ciphertext, frame.nonce, key);
    const body = JSON.parse(json) as MessageBody;
    if (body.v !== PROTOCOL_VERSION) {
      return { ok: false, error: "body version mismatch" };
    }
    if (body.from !== peer.deviceId) {
      return { ok: false, error: "body.from mismatch" };
    }
    return { ok: true, body };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "decrypt failed",
    };
  }
}

export function serializeFrame(frame: WireFrame): string {
  return JSON.stringify(frame);
}

export function parseFrame(raw: string): WireFrame | null {
  try {
    const parsed = JSON.parse(raw) as WireFrame;
    if (
      typeof parsed.v !== "number" ||
      typeof parsed.from !== "string" ||
      typeof parsed.nonce !== "string" ||
      typeof parsed.ciphertext !== "string" ||
      typeof parsed.signature !== "string"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Build a share_url body after validating the URL. */
export function shareUrlBody(
  from: string,
  urlInput: string,
  to?: string,
  timestampSeconds?: number,
): MessageBody | null {
  const url = parseAllowedUrl(urlInput);
  if (!url) return null;
  if (timestampSeconds === undefined) {
    return createMessageBody(from, { type: "share_url", url }, to);
  }
  const ts = sanitizeShareTimestampSeconds(timestampSeconds);
  if (ts == null) return null;
  return createMessageBody(
    from,
    { type: "share_url", url, timestampSeconds: ts },
    to,
  );
}

export function clipboardUpdateBody(
  from: string,
  text: string,
  to?: string,
): MessageBody {
  return createMessageBody(
    from,
    {
      type: "clipboard_update",
      text,
      hash: hashText(text),
    },
    to,
  );
}

/** Folder-sync fields ride along only on declared two-way sends. */
function folderSyncWireFields(opts: {
  folderSyncMode?: FolderSyncMode;
  syncBaseHash?: string;
  mtimeMs?: number;
}): {
  folderSyncMode?: FolderSyncMode;
  syncBaseHash?: string;
  mtimeMs?: number;
} {
  if (normalizeFolderSyncMode(opts.folderSyncMode) !== "two-way") return {};
  const syncBaseHash = sanitizeFolderSyncHash(opts.syncBaseHash);
  return {
    folderSyncMode: "two-way",
    ...(syncBaseHash ? { syncBaseHash } : {}),
    ...(typeof opts.mtimeMs === "number" &&
    Number.isFinite(opts.mtimeMs) &&
    opts.mtimeMs >= 0
      ? { mtimeMs: Math.floor(opts.mtimeMs) }
      : {}),
  };
}

export function fileTransferBody(
  from: string,
  file: {
    name: string;
    mimeType: string;
    dataBase64: string;
    size: number;
    purpose?: FileTransferPurpose;
    hash?: string;
    relativePath?: string;
    folderSyncMode?: FolderSyncMode;
    syncBaseHash?: string;
    mtimeMs?: number;
  },
  to?: string,
): MessageBody {
  const relativePath = normalizeRelativePath(file.relativePath);
  const purpose = file.purpose
    ? normalizeFileTransferPurpose(file.purpose)
    : undefined;
  const syncFields = folderSyncWireFields(file);
  return createMessageBody(
    from,
    {
      type: "file_transfer",
      name: file.name,
      mimeType: file.mimeType,
      dataBase64: file.dataBase64,
      size: file.size,
      ...(purpose && purpose !== "file" ? { purpose } : {}),
      ...(file.hash ? { hash: file.hash } : {}),
      ...(relativePath ? { relativePath } : {}),
      ...syncFields,
    },
    to,
  );
}

export function folderSyncStatusBody(
  from: string,
  status: {
    enabled?: unknown;
    twoWayEnabled?: unknown;
    ts?: unknown;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizeFolderSyncStatus(status);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function notificationMirrorBody(
  from: string,
  note: {
    title: string;
    body: string;
    packageName?: string;
    when?: number;
    notificationKey?: string;
    canReply?: boolean;
    actions?: NotificationActionRef[];
  },
  to?: string,
): MessageBody {
  const notificationKey = note.notificationKey
    ?.trim()
    .slice(0, MAX_NOTIFICATION_KEY_CHARS);
  const canReply = Boolean(note.canReply) && Boolean(notificationKey);
  const actions = notificationKey
    ? sanitizeNotificationActions(note.actions)
    : [];
  return createMessageBody(
    from,
    {
      type: "notification_mirror",
      title: note.title.slice(0, 200),
      body: note.body.slice(0, 500),
      packageName: note.packageName,
      when: note.when ?? Date.now(),
      ...(notificationKey ? { notificationKey } : {}),
      ...(canReply ? { canReply: true } : {}),
      ...(actions.length > 0 ? { actions } : {}),
    },
    to,
  );
}

export function notificationReplyBody(
  from: string,
  reply: {
    notificationKey: string;
    text: string;
    packageName?: string;
  },
  to?: string,
): MessageBody | null {
  const notificationKey = reply.notificationKey
    .trim()
    .slice(0, MAX_NOTIFICATION_KEY_CHARS);
  const text = reply.text.trim().slice(0, MAX_NOTIFICATION_REPLY_CHARS);
  if (!notificationKey || !text) return null;
  const packageName = reply.packageName?.trim().slice(0, 200);
  return createMessageBody(
    from,
    {
      type: "notification_reply",
      notificationKey,
      text,
      ...(packageName ? { packageName } : {}),
    },
    to,
  );
}

export function notificationActionBody(
  from: string,
  action: {
    notificationKey: string;
    actionIndex: number;
    label: string;
    packageName?: string;
  },
  to?: string,
): MessageBody | null {
  const notificationKey = action.notificationKey
    .trim()
    .slice(0, MAX_NOTIFICATION_KEY_CHARS);
  const label = action.label
    .trim()
    .slice(0, MAX_NOTIFICATION_ACTION_LABEL_CHARS);
  if (
    !notificationKey ||
    !label ||
    !isNotificationActionIndex(action.actionIndex)
  ) {
    return null;
  }
  const packageName = action.packageName?.trim().slice(0, 200);
  return createMessageBody(
    from,
    {
      type: "notification_action",
      notificationKey,
      actionIndex: action.actionIndex,
      label,
      ...(packageName ? { packageName } : {}),
    },
    to,
  );
}

export function notificationDismissBody(
  from: string,
  dismiss: {
    notificationKey: string;
    packageName?: string;
  },
  to?: string,
): MessageBody | null {
  const notificationKey = dismiss.notificationKey
    .trim()
    .slice(0, MAX_NOTIFICATION_KEY_CHARS);
  if (!notificationKey) return null;
  const packageName = dismiss.packageName?.trim().slice(0, 200);
  return createMessageBody(
    from,
    {
      type: "notification_dismiss",
      notificationKey,
      ...(packageName ? { packageName } : {}),
    },
    to,
  );
}

export function notificationDismissedBody(
  from: string,
  dismissed: {
    notificationKey: string;
    packageName?: string;
  },
  to?: string,
): MessageBody | null {
  const notificationKey = dismissed.notificationKey
    .trim()
    .slice(0, MAX_NOTIFICATION_KEY_CHARS);
  if (!notificationKey) return null;
  const packageName = dismissed.packageName?.trim().slice(0, 200);
  return createMessageBody(
    from,
    {
      type: "notification_dismissed",
      notificationKey,
      ...(packageName ? { packageName } : {}),
    },
    to,
  );
}

export function isKeyboardKeyId(key: string): key is KeyboardKeyId {
  return (KEYBOARD_KEY_IDS as readonly string[]).includes(key);
}

export function keyboardTextBody(
  from: string,
  text: string,
  to?: string,
): MessageBody | null {
  const trimmed = text.slice(0, MAX_KEYBOARD_TEXT_CHARS);
  if (!trimmed) return null;
  return createMessageBody(from, { type: "keyboard_text", text: trimmed }, to);
}

export function keyboardKeyBody(
  from: string,
  key: KeyboardKeyId,
  to?: string,
): MessageBody | null {
  if (!isKeyboardKeyId(key)) return null;
  return createMessageBody(from, { type: "keyboard_key", key }, to);
}

export function keyboardStatusBody(
  from: string,
  active: boolean,
  to?: string,
  mode?: KeyboardReceiverMode,
): MessageBody {
  return createMessageBody(
    from,
    mode
      ? { type: "keyboard_status", active, mode }
      : { type: "keyboard_status", active },
    to,
  );
}

export function findPhoneBody(
  from: string,
  durationMs = 30_000,
  to?: string,
): MessageBody {
  return createMessageBody(
    from,
    {
      type: "find_phone",
      durationMs: Math.min(Math.max(durationMs, 5_000), 60_000),
    },
    to,
  );
}

export function speakTextBody(
  from: string,
  text: string,
  to?: string,
): MessageBody | null {
  const trimmed = text.trim().slice(0, MAX_SPEAK_TEXT_CHARS);
  if (!trimmed) return null;
  return createMessageBody(from, { type: "speak_text", text: trimmed }, to);
}

export function fileOfferBody(
  from: string,
  offer: {
    transferId: string;
    name: string;
    mimeType: string;
    size: number;
    totalChunks: number;
    purpose?: FileTransferPurpose;
    hash?: string;
    relativePath?: string;
    offset?: number;
    folderSyncMode?: FolderSyncMode;
    syncBaseHash?: string;
    mtimeMs?: number;
  },
  to?: string,
): MessageBody {
  const payload: MessagePayload = {
    type: "file_offer",
    transferId: offer.transferId,
    name: offer.name,
    mimeType: offer.mimeType,
    size: offer.size,
    totalChunks: offer.totalChunks,
  };
  const purpose = offer.purpose
    ? normalizeFileTransferPurpose(offer.purpose)
    : undefined;
  if (purpose && purpose !== "file") payload.purpose = purpose;
  if (offer.hash) payload.hash = offer.hash;
  const relativePath = normalizeRelativePath(offer.relativePath);
  if (relativePath) payload.relativePath = relativePath;
  const offset = clampResumeOffset(offer.offset, offer.size);
  if (offset > 0) payload.offset = offset;
  const syncFields = folderSyncWireFields(offer);
  if (syncFields.folderSyncMode) {
    payload.folderSyncMode = syncFields.folderSyncMode;
  }
  if (syncFields.syncBaseHash) payload.syncBaseHash = syncFields.syncBaseHash;
  if (syncFields.mtimeMs != null) payload.mtimeMs = syncFields.mtimeMs;
  return createMessageBody(from, payload, to);
}

export function fileChunkBody(
  from: string,
  chunk: {
    transferId: string;
    index: number;
    dataBase64: string;
    offset?: number;
  },
  to?: string,
): MessageBody {
  const payload: MessagePayload = {
    type: "file_chunk",
    transferId: chunk.transferId,
    index: chunk.index,
    dataBase64: chunk.dataBase64,
  };
  if (
    typeof chunk.offset === "number" &&
    Number.isFinite(chunk.offset) &&
    chunk.offset >= 0
  ) {
    payload.offset = Math.floor(chunk.offset);
  } else {
    payload.offset = chunkByteOffset(chunk.index);
  }
  return createMessageBody(from, payload, to);
}

export function fileAckBody(
  from: string,
  ack: { transferId: string; offset: number; bitmap?: string },
  to?: string,
): MessageBody | null {
  const transferId = ack.transferId.trim();
  if (!transferId) return null;
  if (typeof ack.offset !== "number" || !Number.isFinite(ack.offset)) {
    return null;
  }
  const offset = Math.max(0, Math.floor(ack.offset));
  const bitmap =
    typeof ack.bitmap === "string" ? ack.bitmap.trim().toLowerCase() : "";
  if (bitmap && decodeChunkBitmap(bitmap, 1) === null) return null;
  return createMessageBody(
    from,
    {
      type: "file_ack",
      transferId,
      offset,
      ...(bitmap ? { bitmap } : {}),
    },
    to,
  );
}

export function fileDoneBody(
  from: string,
  done: { transferId: string; sha256: string },
  to?: string,
): MessageBody {
  return createMessageBody(from, { type: "file_done", ...done }, to);
}

export function fileAbortBody(
  from: string,
  abort: { transferId: string; reason?: string },
  to?: string,
): MessageBody {
  return createMessageBody(from, { type: "file_abort", ...abort }, to);
}

export function remoteCommandBody(
  from: string,
  cmd: {
    requestId: string;
    shell: RemoteShell;
    command: string;
    timeoutMs?: number;
  },
  to?: string,
): MessageBody | null {
  const command = cmd.command.trim().slice(0, MAX_REMOTE_COMMAND_CHARS);
  if (!command || !cmd.requestId) return null;
  if (cmd.shell !== "pwsh" && cmd.shell !== "termux" && cmd.shell !== "adb") {
    return null;
  }
  return createMessageBody(
    from,
    {
      type: "remote_command",
      requestId: cmd.requestId,
      shell: cmd.shell,
      command,
      timeoutMs: cmd.timeoutMs,
    },
    to,
  );
}

export function remoteCommandResultBody(
  from: string,
  result: {
    requestId: string;
    ok: boolean;
    exitCode?: number;
    stdout: string;
    stderr: string;
  },
  to?: string,
): MessageBody | null {
  if (!result.requestId) return null;
  return createMessageBody(
    from,
    {
      type: "remote_command_result",
      requestId: result.requestId,
      ok: result.ok,
      exitCode: result.exitCode,
      stdout: result.stdout.slice(0, MAX_REMOTE_OUTPUT_CHARS),
      stderr: result.stderr.slice(0, MAX_REMOTE_OUTPUT_CHARS),
    },
    to,
  );
}

function terminalSessionId(sessionId: string): string | null {
  const id = sessionId.trim();
  if (
    id.length < MIN_TERMINAL_SESSION_ID_CHARS ||
    id.length > MAX_TERMINAL_SESSION_ID_CHARS
  ) {
    return null;
  }
  return id;
}

function terminalDim(value: number): number | null {
  if (!Number.isInteger(value)) return null;
  if (value < MIN_TERMINAL_DIM || value > MAX_TERMINAL_DIM) return null;
  return value;
}

function terminalDataBytes(data: string): Uint8Array | null {
  if (!data) return null;
  try {
    const bytes = fromBase64(data);
    if (bytes.length === 0 || bytes.length > MAX_TERMINAL_DATA_BYTES) {
      return null;
    }
    return bytes;
  } catch {
    return null;
  }
}

export function terminalOpenBody(
  from: string,
  open: { sessionId: string; cols: number; rows: number },
  to?: string,
): MessageBody | null {
  const sessionId = terminalSessionId(open.sessionId);
  const cols = terminalDim(open.cols);
  const rows = terminalDim(open.rows);
  if (!sessionId || cols == null || rows == null) return null;
  return createMessageBody(
    from,
    { type: "terminal_open", sessionId, cols, rows },
    to,
  );
}

export function terminalDataBody(
  from: string,
  data: { sessionId: string; data: string },
  to?: string,
): MessageBody | null {
  const sessionId = terminalSessionId(data.sessionId);
  if (!sessionId || !terminalDataBytes(data.data)) return null;
  return createMessageBody(
    from,
    { type: "terminal_data", sessionId, data: data.data },
    to,
  );
}

export function terminalResizeBody(
  from: string,
  resize: { sessionId: string; cols: number; rows: number },
  to?: string,
): MessageBody | null {
  const sessionId = terminalSessionId(resize.sessionId);
  const cols = terminalDim(resize.cols);
  const rows = terminalDim(resize.rows);
  if (!sessionId || cols == null || rows == null) return null;
  return createMessageBody(
    from,
    { type: "terminal_resize", sessionId, cols, rows },
    to,
  );
}

export function terminalCloseBody(
  from: string,
  close: { sessionId: string; reason?: string },
  to?: string,
): MessageBody | null {
  const sessionId = terminalSessionId(close.sessionId);
  if (!sessionId) return null;
  const reason = close.reason?.trim().slice(0, MAX_TERMINAL_CLOSE_REASON_CHARS);
  return createMessageBody(
    from,
    {
      type: "terminal_close",
      sessionId,
      ...(reason ? { reason } : {}),
    },
    to,
  );
}

export function adbScreencapRequestBody(
  from: string,
  requestId: string,
  to?: string,
): MessageBody | null {
  const id = requestId.trim();
  if (!id) return null;
  return createMessageBody(
    from,
    { type: "adb_screencap_request", requestId: id.slice(0, 64) },
    to,
  );
}

export function screenStreamBody(
  from: string,
  info: {
    listening: boolean;
    port: number;
    urls: string[];
    accessToken?: string;
  },
  to?: string,
): MessageBody | null {
  const port = Number(info.port);
  if (!Number.isFinite(port) || port < 1 || port > 65535) return null;
  const urls = (info.urls ?? [])
    .map((u) => String(u).trim())
    .filter((u) => /^https?:\/\//i.test(u))
    .slice(0, 16);
  const token = info.accessToken?.trim();
  return createMessageBody(
    from,
    {
      type: "screen_stream",
      listening: Boolean(info.listening),
      port: Math.floor(port),
      urls,
      ...(info.listening && token ? { accessToken: token.slice(0, 128) } : {}),
    },
    to,
  );
}

export function noteUpsertBody(
  from: string,
  note: { id: string; title: string; body: string; updatedAt: number },
  to?: string,
): MessageBody | null {
  if (!note.id || !Number.isFinite(note.updatedAt)) return null;
  return createMessageBody(
    from,
    {
      type: "note_upsert",
      id: note.id,
      title: note.title.slice(0, MAX_NOTE_TITLE_CHARS),
      body: note.body.slice(0, MAX_NOTE_BODY_CHARS),
      updatedAt: note.updatedAt,
    },
    to,
  );
}

export function noteDeleteBody(
  from: string,
  note: { id: string; updatedAt: number },
  to?: string,
): MessageBody | null {
  if (!note.id || !Number.isFinite(note.updatedAt)) return null;
  return createMessageBody(
    from,
    { type: "note_delete", id: note.id, updatedAt: note.updatedAt },
    to,
  );
}

export function secretUpsertBody(
  from: string,
  secret: {
    id: string;
    updatedAt: number;
    ciphertext: string;
    nonce: string;
    meta: { label: string; kind: SecretKind };
  },
  to?: string,
): MessageBody | null {
  if (
    !secret.id ||
    !secret.ciphertext ||
    !secret.nonce ||
    !Number.isFinite(secret.updatedAt)
  ) {
    return null;
  }
  return createMessageBody(
    from,
    {
      type: "secret_upsert",
      id: secret.id,
      updatedAt: secret.updatedAt,
      ciphertext: secret.ciphertext,
      nonce: secret.nonce,
      meta: {
        label: secret.meta.label.slice(0, MAX_SECRET_LABEL_CHARS),
        kind: secret.meta.kind,
      },
    },
    to,
  );
}

export function secretDeleteBody(
  from: string,
  secret: { id: string; updatedAt: number },
  to?: string,
): MessageBody | null {
  if (!secret.id || !Number.isFinite(secret.updatedAt)) return null;
  return createMessageBody(
    from,
    { type: "secret_delete", id: secret.id, updatedAt: secret.updatedAt },
    to,
  );
}

export function vaultKeyShareBody(
  from: string,
  keyHex: string,
  to?: string,
): MessageBody | null {
  if (!/^[0-9a-fA-F]{64}$/.test(keyHex)) return null;
  return createMessageBody(
    from,
    { type: "vault_key_share", keyHex: keyHex.toLowerCase() },
    to,
  );
}

export function clipboardHistoryUpsertBody(
  from: string,
  entry: { id: string; text: string; updatedAt: number },
  to?: string,
): MessageBody | null {
  const text = entry.text.trim();
  if (!entry.id || !text || !Number.isFinite(entry.updatedAt)) return null;
  return createMessageBody(
    from,
    {
      type: "clipboard_history_upsert",
      id: entry.id.slice(0, 64),
      text: text.slice(0, MAX_CLIPBOARD_HISTORY_TEXT_CHARS),
      updatedAt: entry.updatedAt,
    },
    to,
  );
}

export function clipboardHistoryDeleteBody(
  from: string,
  entry: { id: string; updatedAt: number },
  to?: string,
): MessageBody | null {
  if (!entry.id || !Number.isFinite(entry.updatedAt)) return null;
  return createMessageBody(
    from,
    {
      type: "clipboard_history_delete",
      id: entry.id.slice(0, 64),
      updatedAt: entry.updatedAt,
    },
    to,
  );
}

export function deviceStatusBody(
  from: string,
  status: { batteryPercent: number; charging: boolean; ts: number },
  to?: string,
): MessageBody | null {
  const batteryPercent = clampBatteryPercent(status.batteryPercent);
  if (batteryPercent == null || !Number.isFinite(status.ts)) return null;
  return createMessageBody(
    from,
    {
      type: "device_status",
      batteryPercent,
      charging: Boolean(status.charging),
      ts: status.ts,
    },
    to,
  );
}

export function mediaStateBody(
  from: string,
  state: {
    title?: unknown;
    artist?: unknown;
    album?: unknown;
    playback?: unknown;
    packageName?: unknown;
    volumePercent?: unknown;
    ts: number;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizeMediaState(state);
  if (!clean) return null;
  return createMessageBody(from, { type: "media_state", ...clean }, to);
}

export function mediaControlBody(
  from: string,
  action: unknown,
  to?: string,
): MessageBody | null {
  if (!isMediaControlAction(action)) return null;
  return createMessageBody(from, { type: "media_control", action }, to);
}

export function phoneControlBody(
  from: string,
  action: unknown,
  percent?: unknown,
  to?: string,
): MessageBody | null {
  if (!isPhoneControlAction(action)) return null;
  if (phoneControlNeedsPercent(action)) {
    const clean = parseControlPercent(percent);
    if (clean == null) return null;
    return createMessageBody(
      from,
      { type: "phone_control", action, percent: clean },
      to,
    );
  }
  return createMessageBody(from, { type: "phone_control", action }, to);
}

export function photoListRequestBody(
  from: string,
  request: {
    requestId: string;
    albumId?: string;
    offset?: number;
    limit?: number;
    sinceMs?: number;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizePhotoListRequest(request);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function photoListBody(
  from: string,
  list: {
    requestId: string;
    albums?: PhotoListPayload["albums"];
    photos?: PhotoListPayload["photos"];
    total?: number;
    denied?: boolean;
    partial?: boolean;
    error?: string;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizePhotoList(list);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function photoFetchBody(
  from: string,
  fetch: { requestId: string; photoId: string; kind: PhotoFetchKind },
  to?: string,
): MessageBody | null {
  const clean = sanitizePhotoFetch(fetch);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function photoStatusBody(
  from: string,
  status: {
    enabled?: unknown;
    backupEnabled?: unknown;
    denied?: unknown;
    partial?: unknown;
    newestTakenAt?: unknown;
    ts?: unknown;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizePhotoStatus(status);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function messageStatusBody(
  from: string,
  status: {
    enabled?: unknown;
    denied?: unknown;
    canSend?: unknown;
    ts?: unknown;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizeMessageStatus(status);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function messageThreadRequestBody(
  from: string,
  request: { requestId: string; offset?: number; limit?: number },
  to?: string,
): MessageBody | null {
  const clean = sanitizeMessageThreadRequest(request);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function messageThreadBody(
  from: string,
  list: {
    requestId: string;
    threads?: MessageThreadPayload["threads"];
    total?: number;
    denied?: boolean;
    error?: string;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizeMessageThread(list);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function messageListRequestBody(
  from: string,
  request: {
    requestId: string;
    threadId: string;
    offset?: number;
    limit?: number;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizeMessageListRequest(request);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function messageIncomingBody(
  from: string,
  incoming: {
    requestId?: string;
    threadId?: string;
    messages?: MessageIncomingPayload["messages"];
    total?: number;
    denied?: boolean;
    error?: string;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizeMessageIncoming(incoming);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function messageSendBody(
  from: string,
  send: {
    requestId: string;
    address: string;
    body: string;
    threadId?: string;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizeMessageSend(send);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function messageSendResultBody(
  from: string,
  result: { requestId: string; ok: boolean; error?: string },
  to?: string,
): MessageBody | null {
  const clean = sanitizeMessageSendResult(result);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function messageMmsFetchBody(
  from: string,
  fetch: { requestId: string; messageId: string },
  to?: string,
): MessageBody | null {
  const clean = sanitizeMessageMmsFetch(fetch);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function callStatusBody(
  from: string,
  status: {
    enabled?: unknown;
    denied?: unknown;
    canDial?: unknown;
    ts?: unknown;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizeCallStatus(status);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function callStateBody(
  from: string,
  state: {
    state?: unknown;
    direction?: unknown;
    number?: unknown;
    name?: unknown;
    ts: number;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizeCallState(state);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function callHistoryRequestBody(
  from: string,
  request: { requestId: string; offset?: number; limit?: number },
  to?: string,
): MessageBody | null {
  const clean = sanitizeCallHistoryRequest(request);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function callHistoryBody(
  from: string,
  list: {
    requestId: string;
    calls?: CallHistoryPayload["calls"];
    total?: number;
    denied?: boolean;
    error?: string;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizeCallHistory(list);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function callDialBody(
  from: string,
  dial: { requestId: string; number: string },
  to?: string,
): MessageBody | null {
  const clean = sanitizeCallDial(dial);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function callDialResultBody(
  from: string,
  result: { requestId: string; ok: boolean; error?: string },
  to?: string,
): MessageBody | null {
  const clean = sanitizeCallDialResult(result);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function phoneQuickStateBody(
  from: string,
  state: {
    torch?: unknown;
    dnd?: unknown;
    ringerMode?: unknown;
    volumePercent?: unknown;
    brightnessPercent?: unknown;
    dndAvailable?: unknown;
    brightnessAvailable?: unknown;
    ts: number;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizePhoneQuickState(state);
  if (!clean) return null;
  return createMessageBody(from, { type: "phone_quick_state", ...clean }, to);
}

export function locationRequestBody(
  from: string,
  request: { requestId: string },
  to?: string,
): MessageBody | null {
  const clean = sanitizeLocationRequest(request);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function locationShareBody(
  from: string,
  share: {
    requestId: string;
    lat: number;
    lon: number;
    accuracyM?: number;
    timestampMs: number;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizeLocationShare(share);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function locationStatusBody(
  from: string,
  status: { requestId: string; error: string },
  to?: string,
): MessageBody | null {
  const clean = sanitizeLocationStatus(status);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function cameraCaptureBody(
  from: string,
  request: { requestId: string },
  to?: string,
): MessageBody | null {
  const clean = sanitizeCameraCapture(request);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}

export function cameraStatusBody(
  from: string,
  status: {
    requestId: string;
    ok?: boolean;
    error?: string;
    name?: string;
  },
  to?: string,
): MessageBody | null {
  const clean = sanitizeCameraStatus(status);
  if (!clean) return null;
  return createMessageBody(from, clean, to);
}
