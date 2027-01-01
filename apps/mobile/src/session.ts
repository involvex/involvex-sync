import {
  type DeviceKeys,
  type DeviceType,
  type KeyboardKeyId,
  DEFAULT_PORT,
  MAX_NOTIFICATION_ACTION_LABEL_CHARS,
  MAX_NOTIFICATION_KEY_CHARS,
  MAX_NOTIFICATION_REPLY_CHARS,
  isNotificationActionIndex,
  LoopGuard,
  type ClipboardHistoryDeletePayload,
  type ClipboardHistoryUpsertPayload,
  type MessageBody,
  createMessageBody,
  type NoteDeletePayload,
  type NoteUpsertPayload,
  type PairAcceptPayload,
  type PeerPublicKeys,
  type RemoteShell,
  type SecretDeletePayload,
  type SecretUpsertPayload,
  FILE_ACK_EVERY_CHUNKS,
  FILE_CHUNK_BYTES,
  FILE_TRANSFER_RESUME_TTL_MS,
  ChunkAssembler,
  assertClipboardImageSize,
  assertPurposeSize,
  filePurposeUsesLanOnly,
  normalizeFileTransferPurpose,
  buildPairConfirm,
  buildPairRequest,
  buildRelayHello,
  bytesToHex,
  chunkByteOffset,
  chunkCountForSize,
  decodeChunkBitmap,
  relayChunkDelayMs,
  clipboardHistoryDeleteBody,
  clipboardHistoryUpsertBody,
  clipboardUpdateBody,
  decryptFrame,
  DEVICE_STATUS_MIN_INTERVAL_MS,
  deviceStatusBody,
  isMediaControlAction,
  isPhoneControlAction,
  mediaStateBody,
  phoneQuickStateBody,
  photoListBody,
  photoStatusBody,
  locationShareBody,
  locationStatusBody,
  cameraStatusBody,
  messageIncomingBody,
  messageSendResultBody,
  messageStatusBody,
  messageThreadBody,
  callDialResultBody,
  callHistoryBody,
  callStateBody,
  callStatusBody,
  sanitizeMessageListRequest,
  sanitizeMessageMmsFetch,
  sanitizeMessageSend,
  sanitizeMessageThreadRequest,
  sanitizeCallDial,
  sanitizeCallHistoryRequest,
  sanitizeMediaState,
  sanitizePhoneQuickState,
  sanitizePhotoFetch,
  sanitizePhotoListRequest,
  sanitizeLocationRequest,
  sanitizeCameraCapture,
  type FileTransferPurpose,
  type FolderSyncMode,
  type FolderSyncStatusPayload,
  type PhotoFetchPayload,
  type PhotoListRequestPayload,
  type LocationRequestPayload,
  type CameraCapturePayload,
  type MessageListRequestPayload,
  type MessageMmsFetchPayload,
  type MessageSendPayload,
  type MessageThreadRequestPayload,
  type CallDialPayload,
  type CallHistoryRequestPayload,
  type MediaControlAction,
  type MediaStateFields,
  type PhoneControlAction,
  type PhoneQuickStateFields,
  encryptFrame,
  fileAbortBody,
  fileAckBody,
  fileChunkBody,
  fileDoneBody,
  fileOfferBody,
  fileTransferBody,
  folderSyncStatusBody,
  sanitizeFolderSyncStatus,
  isFreshFolderSyncStatus,
  fromBase64,
  hashBytes,
  keyboardStatusBody,
  noteDeleteBody,
  noteUpsertBody,
  notificationDismissedBody,
  notificationMirrorBody,
  sanitizeNotificationActions,
  applyShareTimestamp,
  parseAllowedUrl,
  parseFrame,
  parsePairHandshake,
  parseRelayError,
  randomBytes,
  adbScreencapRequestBody,
  screenStreamBody,
  remoteCommandBody,
  remoteCommandResultBody,
  terminalCloseBody,
  terminalDataBody,
  secretDeleteBody,
  secretUpsertBody,
  serializeFrame,
  shareUrlBody,
  toBase64,
  vaultKeyShareBody,
} from "@involvex/protocol";
import type { StoredDeviceKeys, StoredPeer } from "./identity";
import { toDeviceKeys } from "./identity";
import { type TransportConfig, resolveWsUrl } from "./transport";

/** Reconnect backoff: 2.5s → 5s → 10s … capped at 60s. */
const RECONNECT_BASE_MS = 2_500;
const RECONNECT_MAX_MS = 60_000;
const RECONNECT_MAX_ATTEMPTS = 8;
/** Abort a hung CONNECTING dial so onclose can fail over. */
const DIAL_TIMEOUT_MS = 5_000;
/** Application ping cadence (matches desktop WS heartbeat). */
const PING_INTERVAL_MS = 15_000;
/** Close after this much silence — armed only after the first pong. */
const PEER_SILENCE_MS = 75_000;
/** While on relay at home, probe LAN about once a minute. */
const LAN_PROBE_MS = 60_000;
/** Refresh unchanged now-playing so receivers do not drop a live session. */
const MEDIA_STATE_HEARTBEAT_MS = 30_000;
const FILE_ACK_WAIT_MS = 1_500;
const FILE_RESUME_POLL_MS = 200;

type AssemblerEntry = {
  assembler: ChunkAssembler;
  lastActivity: number;
  from: string;
  chunksSinceAck: number;
};

export type FileTransferPolicy = {
  lanOnly: boolean;
  relayBytesPerSec: number;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type ConnPath = "lan" | "relay";

/** One live socket per paired host. */
type PeerConn = {
  peer: StoredPeer;
  keys: PeerPublicKeys;
  transport: TransportConfig;
  ws: WebSocket | null;
  /** Which URL is open (or next to try). */
  path: ConnPath;
  /** True after relay hello ack (LAN sockets are ready on open). */
  ready: boolean;
  reconnectAttempts: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  dialTimer: ReturnType<typeof setTimeout> | null;
  pingTimer: ReturnType<typeof setInterval> | null;
  silenceTimer: ReturnType<typeof setTimeout> | null;
  lanProbeTimer: ReturnType<typeof setTimeout> | null;
  /** Desktop replied to an application ping — silence reaping is safe. */
  sawPong: boolean;
  /** Last outbound device_status for rate limiting. */
  lastDeviceStatusAt: number;
  /** Last outbound media_state for rate limiting. */
  lastMediaStateAt: number;
  lastMediaStateKey: string;
};

export type RemoteCommandRequest = {
  requestId: string;
  shell: RemoteShell;
  command: string;
  timeoutMs?: number;
};

export type RemoteCommandResult = {
  requestId: string;
  ok: boolean;
  exitCode?: number;
  stdout: string;
  stderr: string;
};

export type SessionHandlers = {
  onShareUrl: (url: string, from: string) => void | Promise<void>;
  onClipboard: (text: string, from: string) => void | Promise<void>;
  onClipboardImage?: (
    file: {
      name: string;
      mimeType: string;
      dataBase64: string;
      size: number;
      hash: string;
    },
    from: string,
  ) => void | Promise<void>;
  onTermuxOpenUrl?: (url: string, from: string) => void | Promise<void>;
  onTermuxClipboardSet?: (text: string, from: string) => void | Promise<void>;
  onFileTransfer?: (
    file: {
      name: string;
      mimeType: string;
      dataBase64: string;
      size: number;
      relativePath?: string;
      purpose?: FileTransferPurpose;
      hash?: string;
      folderSyncMode?: FolderSyncMode;
      syncBaseHash?: string;
      mtimeMs?: number;
    },
    from: string,
  ) => void | Promise<void>;
  onFolderSyncStatus?: (
    status: FolderSyncStatusPayload,
    from: string,
  ) => void | Promise<void>;
  onPhotoListRequest?: (
    request: PhotoListRequestPayload,
    from: string,
  ) => void | Promise<void>;
  onPhotoFetch?: (
    fetch: PhotoFetchPayload,
    from: string,
  ) => void | Promise<void>;
  onLocationRequest?: (
    request: LocationRequestPayload,
    from: string,
  ) => void | Promise<void>;
  onCameraCapture?: (
    request: CameraCapturePayload,
    from: string,
  ) => void | Promise<void>;
  onMessageThreadRequest?: (
    request: MessageThreadRequestPayload,
    from: string,
  ) => void | Promise<void>;
  onMessageListRequest?: (
    request: MessageListRequestPayload,
    from: string,
  ) => void | Promise<void>;
  onMessageSend?: (
    send: MessageSendPayload,
    from: string,
  ) => void | Promise<void>;
  onMessageMmsFetch?: (
    fetch: MessageMmsFetchPayload,
    from: string,
  ) => void | Promise<void>;
  onCallHistoryRequest?: (
    request: CallHistoryRequestPayload,
    from: string,
  ) => void | Promise<void>;
  onCallDial?: (dial: CallDialPayload, from: string) => void | Promise<void>;
  onKeyboardText?: (text: string) => void | Promise<void>;
  onKeyboardKey?: (key: KeyboardKeyId) => void | Promise<void>;
  onFindPhone?: (durationMs: number) => void | Promise<void>;
  onSpeakText?: (text: string) => void | Promise<void>;
  onMediaControl?: (action: MediaControlAction) => void | Promise<void>;
  onPhoneControl?: (
    action: PhoneControlAction,
    percent?: number,
  ) => void | Promise<void>;
  onNotificationReply?: (
    reply: {
      notificationKey: string;
      text: string;
      packageName?: string;
    },
    from: string,
  ) => void | Promise<void>;
  onNotificationAction?: (
    action: {
      notificationKey: string;
      actionIndex: number;
      label: string;
      packageName?: string;
    },
    from: string,
  ) => void | Promise<void>;
  onNotificationDismiss?: (
    dismiss: {
      notificationKey: string;
      packageName?: string;
    },
    from: string,
  ) => void | Promise<void>;
  onRemoteCommand?: (
    request: RemoteCommandRequest,
    from: string,
  ) => void | Promise<void>;
  onRemoteCommandResult?: (
    result: RemoteCommandResult,
    from: string,
  ) => void | Promise<void>;
  onTerminalOpen?: (
    open: { sessionId: string; cols: number; rows: number },
    from: string,
  ) => void | Promise<void>;
  onTerminalData?: (
    data: { sessionId: string; data: string },
    from: string,
  ) => void | Promise<void>;
  onTerminalResize?: (
    resize: { sessionId: string; cols: number; rows: number },
    from: string,
  ) => void | Promise<void>;
  onTerminalClose?: (
    close: { sessionId: string; reason?: string },
    from: string,
  ) => void | Promise<void>;
  /** Fired when a paired host socket closes (LAN drop / reconnect). */
  onPeerSocketClosed?: (deviceId: string) => void | Promise<void>;
  onPairAccept?: (accept: PairAcceptPayload) => void | Promise<void>;
  onPairReject?: (reason?: string) => void | Promise<void>;
  onNoteUpsert?: (
    note: NoteUpsertPayload,
    from: string,
  ) => void | Promise<void>;
  onNoteDelete?: (
    note: NoteDeletePayload,
    from: string,
  ) => void | Promise<void>;
  onSecretUpsert?: (
    secret: SecretUpsertPayload,
    from: string,
  ) => void | Promise<void>;
  onSecretDelete?: (
    secret: SecretDeletePayload,
    from: string,
  ) => void | Promise<void>;
  onVaultKeyShare?: (keyHex: string, from: string) => void | Promise<void>;
  onClipboardHistoryUpsert?: (
    entry: ClipboardHistoryUpsertPayload,
    from: string,
  ) => void | Promise<void>;
  onClipboardHistoryDelete?: (
    entry: ClipboardHistoryDeletePayload,
    from: string,
  ) => void | Promise<void>;
  /**
   * Fired when a paired host's WebSocket opens (after the identifying ping).
   * Used to replay notes/secrets/vault catch-up to that host.
   */
  onPeerOnline?: (deviceId: string) => void | Promise<void>;
  onTransferProgress?: (info: {
    transferId: string;
    name: string;
    percent: number;
    direction: "in" | "out";
  }) => void;
  onTransferComplete?: (info: {
    transferId: string;
    name: string;
    direction: "in" | "out";
  }) => void;
  onTransferFailed?: (info: {
    transferId: string;
    name?: string;
    reason: string;
    direction: "in" | "out";
  }) => void;
  onRelayError?: (error: string) => void;
  onStatus: (status: string) => void;
  onLog: (line: string) => void;
};

export class MobileSession {
  readonly local: DeviceKeys;
  readonly loop = new LoopGuard();
  peer: PeerPublicKeys | null = null;
  private handlers: SessionHandlers;
  /** One connection per paired host (PC + laptop). */
  private conns = new Map<string, PeerConn>();
  private activePeerId: string | null = null;
  /** One-off socket for pairing handshakes (not tied to a stored peer). */
  private pairingSocket: WebSocket | null = null;
  private pairingTransport: TransportConfig | null = null;
  private pairingMode = false;
  private identityMeta: { name: string; type: DeviceType };
  private assemblers = new Map<string, AssemblerEntry>();
  private outboundAbort = new Set<string>();
  private outboundNames = new Map<string, string>();
  private outboundAcks = new Map<
    string,
    { offset: number; flags: boolean[] | null; at: number }
  >();
  private outboundChunkCounts = new Map<string, number>();
  private filePolicy: FileTransferPolicy = {
    lanOnly: false,
    relayBytesPerSec: 0,
  };
  /** Latest battery reading from the reporter; flushed to live peers. */
  private pendingDeviceStatus: {
    batteryPercent: number;
    charging: boolean;
    ts: number;
  } | null = null;
  private pendingMediaState: MediaStateFields | null = null;
  private pendingPhoneQuickState: PhoneQuickStateFields | null = null;

  constructor(stored: StoredDeviceKeys, handlers: SessionHandlers) {
    this.local = toDeviceKeys(stored);
    this.handlers = handlers;
    this.identityMeta = { name: stored.name, type: "android" };
  }

  setFilePolicy(policy: Partial<FileTransferPolicy>): void {
    this.filePolicy = {
      lanOnly:
        typeof policy.lanOnly === "boolean"
          ? policy.lanOnly
          : this.filePolicy.lanOnly,
      relayBytesPerSec:
        typeof policy.relayBytesPerSec === "number" &&
        Number.isFinite(policy.relayBytesPerSec) &&
        policy.relayBytesPerSec >= 0
          ? Math.floor(policy.relayBytesPerSec)
          : this.filePolicy.relayBytesPerSec,
    };
  }

  /** Replace the paired set, keeping sockets for peers that are still paired. */
  setPeers(
    peers: StoredPeer[],
    transportFor: (peer: StoredPeer) => TransportConfig,
  ): void {
    const next = new Map<string, PeerConn>();
    for (const p of peers) {
      const existing = this.conns.get(p.deviceId);
      const keys: PeerPublicKeys = {
        deviceId: p.deviceId,
        ed25519PublicKey: p.ed25519PublicKey,
        x25519PublicKey: p.x25519PublicKey,
      };
      if (existing) {
        existing.peer = p;
        existing.keys = keys;
        existing.transport = transportFor(p);
        next.set(p.deviceId, existing);
      } else {
        next.set(p.deviceId, {
          peer: p,
          keys,
          transport: transportFor(p),
          ws: null,
          path: transportFor(p).mode === "relay" ? "relay" : "lan",
          ready: false,
          reconnectAttempts: 0,
          reconnectTimer: null,
          dialTimer: null,
          pingTimer: null,
          silenceTimer: null,
          lanProbeTimer: null,
          sawPong: false,
          lastDeviceStatusAt: 0,
          lastMediaStateAt: 0,
          lastMediaStateKey: "",
        });
      }
    }
    // Sockets for peers that are no longer paired go away.
    for (const [id, conn] of this.conns) {
      if (!next.has(id)) this.teardownConn(conn);
    }
    this.conns = next;
    if (this.activePeerId && !next.has(this.activePeerId)) {
      this.activePeerId = null;
    }
    this.syncActivePeer();
  }

  setActivePeer(deviceId: string | null): void {
    if (deviceId && !this.conns.has(deviceId)) return;
    this.activePeerId = deviceId;
    this.syncActivePeer();
  }

  get activeDeviceId(): string | null {
    return this.activePeerId;
  }

  get peerIds(): string[] {
    return [...this.conns.keys()];
  }

  private syncActivePeer(): void {
    const id = this.activePeerId ?? this.conns.keys().next().value ?? null;
    const conn = id ? this.conns.get(id) : undefined;
    this.peer = conn?.keys ?? null;
  }

  private clearConnTimers(conn: PeerConn): void {
    if (conn.reconnectTimer) clearTimeout(conn.reconnectTimer);
    conn.reconnectTimer = null;
    if (conn.dialTimer) clearTimeout(conn.dialTimer);
    conn.dialTimer = null;
    if (conn.pingTimer) clearInterval(conn.pingTimer);
    conn.pingTimer = null;
    if (conn.silenceTimer) clearTimeout(conn.silenceTimer);
    conn.silenceTimer = null;
    if (conn.lanProbeTimer) clearTimeout(conn.lanProbeTimer);
    conn.lanProbeTimer = null;
  }

  private teardownConn(conn: PeerConn): void {
    this.clearConnTimers(conn);
    conn.sawPong = false;
    conn.lastDeviceStatusAt = 0;
    conn.lastMediaStateAt = 0;
    conn.lastMediaStateKey = "";
    if (conn.ws) {
      conn.ws.onclose = null;
      conn.ws.onerror = null;
      conn.ws.onmessage = null;
      conn.ws.onopen = null;
      conn.ws.close();
      conn.ws = null;
    }
  }

  /** Open (or re-open) the socket for one paired host. */
  connectPeer(deviceId: string): void {
    const conn = this.conns.get(deviceId);
    if (conn) this.openConn(conn);
  }

  /** Open every paired host's socket — the "Connect" action. */
  connectAll(): void {
    for (const conn of this.conns.values()) this.openConn(conn);
  }

  setPeer(peer: StoredPeer): void {
    this.conns.set(peer.deviceId, {
      peer,
      keys: {
        deviceId: peer.deviceId,
        ed25519PublicKey: peer.ed25519PublicKey,
        x25519PublicKey: peer.x25519PublicKey,
      },
      transport: {
        mode: "lan",
        host: peer.host ?? "",
        port: peer.port ?? DEFAULT_PORT,
        relayUrl: "",
      },
      ws: null,
      path: "lan",
      ready: false,
      reconnectAttempts: 0,
      reconnectTimer: null,
      dialTimer: null,
      pingTimer: null,
      silenceTimer: null,
      lanProbeTimer: null,
      sawPong: false,
      lastDeviceStatusAt: 0,
      lastMediaStateAt: 0,
      lastMediaStateKey: "",
    });
    this.setActivePeer(peer.deviceId);
  }

  /**
   * While a LAN host is configured but the live path is relay, close the
   * relay socket so the next dial tries LAN (one socket at a time).
   */
  probeLan(deviceId?: string): void {
    const targets = deviceId
      ? [this.conns.get(deviceId)].filter(Boolean)
      : [...this.conns.values()];
    for (const conn of targets) {
      if (!conn) continue;
      if (conn.transport.mode !== "lan") continue;
      if (!conn.transport.host.trim()) continue;
      if (conn.path !== "relay") continue;
      this.handlers.onLog(`${conn.peer.name}: probing LAN`);
      if (conn.ws) {
        try {
          conn.ws.close();
        } catch {
          /* onclose schedules the LAN dial */
        }
      } else {
        conn.path = "lan";
        this.openConn(conn);
      }
    }
  }

  /** Pairing transport: a one-off socket used to exchange handshakes. */
  connect(transport: TransportConfig, opts?: { pairing?: boolean }): void {
    this.pairingTransport = transport;
    // Tear down first: teardownPairingSocket clears pairingMode. Set the
    // flag after, otherwise `{ pairing: true }` never sends a pair request.
    this.teardownPairingSocket();
    this.pairingMode = opts?.pairing === true;
    this.openPairingSocket(transport);
  }

  clearPeer(): void {
    for (const conn of this.conns.values()) this.teardownConn(conn);
    this.conns.clear();
    this.activePeerId = null;
    this.peer = null;
    this.teardownPairingSocket();
  }

  get isOpen(): boolean {
    const conn = this.activeConn();
    return Boolean(
      conn?.ready && conn.ws && conn.ws.readyState === WebSocket.OPEN,
    );
  }

  /** Is any paired host connected? */
  get anyOpen(): boolean {
    for (const conn of this.conns.values()) {
      if (conn.ready && conn.ws?.readyState === WebSocket.OPEN) return true;
    }
    return false;
  }

  isPeerOpen(deviceId: string): boolean {
    const conn = this.conns.get(deviceId);
    return Boolean(
      conn?.ready && conn.ws && conn.ws.readyState === WebSocket.OPEN,
    );
  }

  /** Which path is live for a peer (`lan` / `relay` / null). */
  peerPath(deviceId: string): ConnPath | null {
    const conn = this.conns.get(deviceId);
    if (!conn?.ready || conn.ws?.readyState !== WebSocket.OPEN) return null;
    return conn.path;
  }

  private activeConn(): PeerConn | undefined {
    const id = this.activePeerId ?? this.conns.keys().next().value;
    return id ? this.conns.get(id) : undefined;
  }

  /** Prefer LAN again on the next dial (e.g. user tapped Connect). */
  preferLanNext(deviceId?: string): void {
    const targets = deviceId
      ? [this.conns.get(deviceId)].filter(Boolean)
      : [...this.conns.values()];
    for (const conn of targets) {
      if (!conn) continue;
      if (conn.transport.mode === "relay") {
        conn.path = "relay";
      } else if (conn.transport.mode === "myfritz") {
        conn.path = "lan";
      } else {
        conn.path = "lan";
      }
      conn.reconnectAttempts = 0;
    }
  }

  /** Open one paired host's socket (idempotent). */
  private openConn(conn: PeerConn): void {
    if (conn.ws && conn.ws.readyState <= WebSocket.OPEN) return;

    // Force-relay mode never dials LAN. MyFritz stays on the forwarded host.
    if (conn.transport.mode === "relay") {
      conn.path = "relay";
    } else if (conn.transport.mode === "myfritz") {
      conn.path = "lan";
    } else if (
      conn.path === "lan" &&
      !conn.transport.host.trim() &&
      conn.transport.relayUrl
    ) {
      // No LAN host yet — go straight to the relay room.
      conn.path = "relay";
    }

    let url: string;
    try {
      url = resolveWsUrl(
        conn.transport,
        this.local.deviceId,
        conn.peer.deviceId,
        conn.path,
      );
    } catch (e) {
      // LAN host missing: flip to relay once if allowed.
      if (conn.path === "lan" && conn.transport.mode === "lan") {
        conn.path = "relay";
        this.handlers.onLog(`${conn.peer.name}: ${String(e)} — trying relay`);
        this.openConn(conn);
        return;
      }
      this.handlers.onLog(`${conn.peer.name}: ${String(e)}`);
      return;
    }

    this.handlers.onLog(`${conn.peer.name}: connecting ${conn.path} ${url}`);
    const ws = new WebSocket(url);
    conn.ws = ws;
    conn.ready = false;
    conn.sawPong = false;
    conn.lastDeviceStatusAt = 0;
    conn.lastMediaStateAt = 0;
    conn.lastMediaStateKey = "";
    if (conn.dialTimer) clearTimeout(conn.dialTimer);
    conn.dialTimer = setTimeout(() => {
      conn.dialTimer = null;
      if (conn.ws !== ws) return;
      if (ws.readyState !== WebSocket.CONNECTING) return;
      this.handlers.onLog(`${conn.peer.name}: dial timeout (${conn.path})`);
      try {
        ws.close();
      } catch {
        /* onclose handles failover */
      }
    }, DIAL_TIMEOUT_MS);

    ws.onopen = () => {
      if (conn.dialTimer) clearTimeout(conn.dialTimer);
      conn.dialTimer = null;
      conn.reconnectAttempts = 0;
      if (conn.path === "relay") {
        try {
          const hello = buildRelayHello(this.local, conn.peer.deviceId);
          ws.send(JSON.stringify(hello));
          this.handlers.onLog(`${conn.peer.name}: relay hello sent`);
        } catch (e) {
          this.handlers.onLog(
            `${conn.peer.name}: relay hello failed: ${String(e)}`,
          );
          try {
            ws.close();
          } catch {
            /* ignore */
          }
        }
        return;
      }
      this.markConnReady(conn);
    };
    ws.onmessage = (event) => {
      const raw = typeof event.data === "string" ? event.data : "";
      if (conn.path === "relay" && !conn.ready) {
        const err = parseRelayError(raw);
        if (err) {
          this.handlers.onRelayError?.(err.error);
          this.handlers.onLog(`${conn.peer.name}: relay ${err.error}`);
          return;
        }
        try {
          const parsed = JSON.parse(raw) as { ok?: string };
          if (parsed.ok === "hello") {
            this.markConnReady(conn);
            return;
          }
        } catch {
          /* sealed frame before hello — ignore */
        }
        return;
      }
      const err = parseRelayError(raw);
      if (err) {
        this.handlers.onRelayError?.(err.error);
        this.handlers.onLog(`${conn.peer.name}: relay ${err.error}`);
        return;
      }
      void this.handleIncomingRaw(raw, conn.peer.deviceId);
    };
    ws.onerror = () => {
      this.handlers.onLog(`${conn.peer.name}: socket error`);
    };
    ws.onclose = () => {
      const wasPath = conn.path;
      if (conn.dialTimer) clearTimeout(conn.dialTimer);
      conn.dialTimer = null;
      if (conn.pingTimer) clearInterval(conn.pingTimer);
      conn.pingTimer = null;
      if (conn.silenceTimer) clearTimeout(conn.silenceTimer);
      conn.silenceTimer = null;
      if (conn.lanProbeTimer) clearTimeout(conn.lanProbeTimer);
      conn.lanProbeTimer = null;
      conn.ws = null;
      conn.ready = false;
      conn.sawPong = false;
      conn.lastDeviceStatusAt = 0;
      conn.lastMediaStateAt = 0;
      conn.lastMediaStateKey = "";
      this.handlers.onStatus(`disconnected · ${conn.peer.name}`);
      void this.handlers.onPeerSocketClosed?.(conn.peer.deviceId);
      // LAN died: fail over to relay quickly. Keep reconnectAttempts so a
      // both-down cycle still climbs to the 60s cap (reset only on open).
      if (conn.transport.mode === "lan") {
        if (wasPath === "lan") {
          conn.path = "relay";
          this.handlers.onLog(
            `${conn.peer.name}: LAN down — failing over to relay`,
          );
          this.scheduleReconnect(conn, 500);
          return;
        }
        conn.path = "lan";
      }
      this.scheduleReconnect(conn);
    };
  }

  private markConnReady(conn: PeerConn): void {
    conn.ready = true;
    this.handlers.onStatus(`connected (${conn.path}) · ${conn.peer.name}`);
    this.startKeepalive(conn);
    this.scheduleLanProbe(conn);
    try {
      this.sendFrameTo(
        conn.peer.deviceId,
        createMessageBody(
          this.local.deviceId,
          { type: "ping", ts: Date.now() },
          conn.peer.deviceId,
        ),
      );
    } catch {
      /* socket raced closed */
    }
    void this.handlers.onPeerOnline?.(conn.peer.deviceId);
  }

  private startKeepalive(conn: PeerConn): void {
    if (conn.pingTimer) clearInterval(conn.pingTimer);
    conn.pingTimer = setInterval(() => {
      if (!conn.ready || !conn.ws || conn.ws.readyState !== WebSocket.OPEN) {
        return;
      }
      try {
        this.sendFrameTo(
          conn.peer.deviceId,
          createMessageBody(
            this.local.deviceId,
            { type: "ping", ts: Date.now() },
            conn.peer.deviceId,
          ),
        );
      } catch {
        /* socket raced closed */
      }
    }, PING_INTERVAL_MS);
  }

  /** Silence reaping starts only after the first pong (old desktops never reply). */
  private armSilenceTimer(conn: PeerConn): void {
    if (!conn.sawPong) return;
    if (conn.silenceTimer) clearTimeout(conn.silenceTimer);
    conn.silenceTimer = setTimeout(() => {
      conn.silenceTimer = null;
      this.handlers.onLog(`${conn.peer.name}: peer silence — closing`);
      try {
        conn.ws?.close();
      } catch {
        /* onclose reconnects */
      }
    }, PEER_SILENCE_MS);
  }

  private scheduleLanProbe(conn: PeerConn): void {
    if (conn.lanProbeTimer) clearTimeout(conn.lanProbeTimer);
    conn.lanProbeTimer = null;
    if (conn.transport.mode !== "lan") return;
    if (!conn.transport.host.trim()) return;
    if (conn.path !== "relay") return;
    conn.lanProbeTimer = setTimeout(() => {
      conn.lanProbeTimer = null;
      if (conn.path !== "relay" || !conn.ready) return;
      this.handlers.onLog(`${conn.peer.name}: probing LAN`);
      try {
        conn.ws?.close();
      } catch {
        /* onclose dials LAN */
      }
    }, LAN_PROBE_MS);
  }

  /**
   * Reconnect with backoff: a flat 2.5s retry hammers a sleeping PC, drains
   * battery, and gets the phone's socket rate-limited on mobile networks.
   * 2.5s → 5s → 10s … capped at 60s, reset on a successful open.
   */
  private scheduleReconnect(conn: PeerConn, overrideMs?: number): void {
    if (conn.reconnectTimer) clearTimeout(conn.reconnectTimer);
    const attempt = conn.reconnectAttempts;
    conn.reconnectAttempts = Math.min(attempt + 1, RECONNECT_MAX_ATTEMPTS);
    const delay =
      overrideMs ??
      Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS);
    const label =
      delay >= 1000 ? `${(delay / 1000).toFixed(0)}s` : `${delay}ms`;
    this.handlers.onLog(
      `${conn.peer.name}: reconnect in ${label} (attempt ${attempt + 1}, ${conn.path})`,
    );
    conn.reconnectTimer = setTimeout(() => this.openConn(conn), delay);
  }

  /** One-off pairing socket (not bound to a stored peer). */
  private openPairingSocket(transport: TransportConfig): void {
    let url: string;
    try {
      url = resolveWsUrl(transport, this.local.deviceId, this.peer?.deviceId);
    } catch (e) {
      this.handlers.onStatus(`error: ${String(e)}`);
      return;
    }

    this.handlers.onStatus(`connecting ${url}`);
    const ws = new WebSocket(url);
    this.pairingSocket = ws;

    ws.onopen = () => {
      this.handlers.onStatus(
        this.pairingMode
          ? `connected (pairing)`
          : `connected (${transport.mode})`,
      );
      if (this.pairingMode) {
        const req = buildPairRequest(
          this.local,
          this.identityMeta.name,
          this.identityMeta.type,
        );
        ws.send(JSON.stringify(req));
        this.handlers.onLog("pair request sent");
      }
    };
    ws.onmessage = (event) => {
      const raw = typeof event.data === "string" ? event.data : "";
      void this.handleIncomingRaw(raw);
    };
    ws.onerror = () => {
      this.handlers.onStatus("socket error");
    };
    ws.onclose = () => {
      this.pairingSocket = null;
      this.handlers.onStatus("disconnected");
    };
  }

  private teardownPairingSocket(): void {
    if (this.pairingSocket) {
      this.pairingSocket.onclose = null;
      this.pairingSocket.close();
      this.pairingSocket = null;
    }
    this.pairingMode = false;
  }

  /** Close every socket, keep pairings. */
  disconnect(): void {
    for (const conn of this.conns.values()) {
      if (conn.reconnectTimer) {
        clearTimeout(conn.reconnectTimer);
        conn.reconnectTimer = null;
      }
      if (conn.ws) {
        conn.ws.onclose = null;
        conn.ws.close();
        conn.ws = null;
      }
    }
    this.teardownPairingSocket();
  }

  /**
   * After the user confirms the shared SAS, send pair-confirm on the
   * pairing socket, then tear it down so the real peer socket can open.
   */
  confirmPair(): void {
    const ws = this.pairingSocket;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      throw new Error("pairing socket not open");
    }
    const confirm = buildPairConfirm(this.local.deviceId);
    ws.send(JSON.stringify(confirm));
    this.handlers.onLog("pair confirm sent");
    this.pairingMode = false;
    this.teardownPairingSocket();
  }

  /** Abort a SAS pairing without confirming (codes differ / cancel). */
  cancelPairingSocket(): void {
    this.pairingMode = false;
    this.teardownPairingSocket();
  }

  async handleIncomingRaw(raw: string, fromPeerId?: string): Promise<void> {
    const handshake = parsePairHandshake(raw);
    if (handshake) {
      if (handshake.kind === "involvex-sync-pair-accept") {
        // Keep the pairing socket open until the user confirms the SAS and
        // we send pair-confirm; onPairAccept must not savePeer yet.
        this.pairingMode = false;
        await this.handlers.onPairAccept?.(handshake);
        return;
      }
      if (handshake.kind === "involvex-sync-pair-reject") {
        this.pairingMode = false;
        await this.handlers.onPairReject?.(handshake.reason);
        this.teardownPairingSocket();
        return;
      }
      return;
    }

    if (this.conns.size === 0) {
      this.handlers.onLog("drop: no peer");
      return;
    }
    const frame = parseFrame(raw);
    if (!frame) {
      this.handlers.onLog("drop: bad frame");
      return;
    }
    // The envelope names the sender, so the right key is chosen by identity
    // rather than by whichever socket happened to deliver it.
    const inboundConn =
      (fromPeerId ? this.conns.get(fromPeerId) : undefined) ??
      this.conns.get(frame.from);
    const peer = inboundConn?.keys;
    if (!inboundConn || !peer) {
      this.handlers.onLog(`drop: unknown sender ${frame.from}`);
      return;
    }
    const result = decryptFrame(frame, this.local, peer);
    if (!result.ok) {
      this.handlers.onLog(`drop: ${result.error}`);
      return;
    }
    if (result.body.to && result.body.to !== this.local.deviceId) {
      this.handlers.onLog(
        `drop: addressed to ${result.body.to}, not ${this.local.deviceId}`,
      );
      return;
    }
    const liveConn = this.conns.get(fromPeerId ?? frame.from);
    if (liveConn?.sawPong) this.armSilenceTimer(liveConn);
    await this.dispatch(result.body, inboundConn.path);
  }

  private async dispatch(
    body: MessageBody,
    path?: "lan" | "relay",
  ): Promise<void> {
    const { payload } = body;
    if (
      (payload.type === "terminal_open" ||
        payload.type === "terminal_data" ||
        payload.type === "terminal_resize" ||
        payload.type === "terminal_close") &&
      path !== "lan"
    ) {
      this.handlers.onLog("drop: terminal requires LAN");
      return;
    }
    switch (payload.type) {
      case "ping": {
        // Reply so desktop can measure app-level RTT from its own ping ts.
        this.sendFrameTo(
          body.from,
          createMessageBody(
            this.local.deviceId,
            { type: "pong", ts: payload.ts },
            body.from,
          ),
        );
        // Optional peer ping — note activity; desktop is the usual pong source.
        const conn = this.conns.get(body.from);
        if (conn?.sawPong) this.armSilenceTimer(conn);
        break;
      }
      case "pong": {
        const conn = this.conns.get(body.from);
        if (conn) {
          const first = !conn.sawPong;
          conn.sawPong = true;
          this.armSilenceTimer(conn);
          // First pong proves the peer is live — flush battery without waiting
          // for the next reporter tick (still rate-limited per peer).
          if (first) {
            this.flushDeviceStatus();
            this.flushMediaState();
            this.flushPhoneQuickState();
          }
        }
        break;
      }
      case "device_status":
        // Phone → desktop only; ignore inbound.
        break;
      case "pair_ack":
        break;
      case "share_url": {
        const url = parseAllowedUrl(payload.url);
        if (!url) return;
        await this.handlers.onShareUrl(
          applyShareTimestamp(url, payload.timestampSeconds),
          body.from,
        );
        break;
      }
      case "termux_open_url": {
        const url = parseAllowedUrl(payload.url);
        if (!url) return;
        if (this.handlers.onTermuxOpenUrl) {
          await this.handlers.onTermuxOpenUrl(url, body.from);
        } else {
          await this.handlers.onShareUrl(url, body.from);
        }
        break;
      }
      case "clipboard_update": {
        this.loop.remember(payload.text, body.from);
        await this.handlers.onClipboard(payload.text, body.from);
        break;
      }
      case "termux_clipboard_set": {
        this.loop.remember(payload.text, body.from);
        if (this.handlers.onTermuxClipboardSet) {
          await this.handlers.onTermuxClipboardSet(payload.text, body.from);
        } else {
          await this.handlers.onClipboard(payload.text, body.from);
        }
        break;
      }
      case "file_transfer": {
        if (payload.purpose === "clipboard") {
          const hash =
            payload.hash ?? hashBytes(fromBase64(payload.dataBase64));
          this.loop.rememberHash(hash, body.from);
          await this.handlers.onClipboardImage?.(
            {
              name: payload.name,
              mimeType: payload.mimeType,
              dataBase64: payload.dataBase64,
              size: payload.size,
              hash,
            },
            body.from,
          );
          break;
        }
        await this.handlers.onFileTransfer?.(
          {
            name: payload.name,
            mimeType: payload.mimeType,
            dataBase64: payload.dataBase64,
            size: payload.size,
            ...(payload.relativePath
              ? { relativePath: payload.relativePath }
              : {}),
            purpose: normalizeFileTransferPurpose(payload.purpose),
            ...(payload.hash ? { hash: payload.hash } : {}),
            ...(payload.folderSyncMode
              ? { folderSyncMode: payload.folderSyncMode }
              : {}),
            ...(payload.syncBaseHash
              ? { syncBaseHash: payload.syncBaseHash }
              : {}),
            ...(payload.mtimeMs != null ? { mtimeMs: payload.mtimeMs } : {}),
          },
          body.from,
        );
        break;
      }
      case "file_offer": {
        try {
          this.reapIdleAssemblers();
          const existing = this.assemblers.get(payload.transferId);
          if (existing?.assembler.matchesOffer(payload)) {
            existing.lastActivity = Date.now();
            existing.from = body.from;
            this.handlers.onLog(
              `file resume ${payload.name} at ${existing.assembler.nextContiguousOffset()} B`,
            );
            this.sendFileAck(existing, body.from);
            break;
          }
          const assembler = new ChunkAssembler(payload);
          const entry: AssemblerEntry = {
            assembler,
            lastActivity: Date.now(),
            from: body.from,
            chunksSinceAck: 0,
          };
          this.assemblers.set(payload.transferId, entry);
          this.handlers.onLog(
            `file offer ${payload.name} (${payload.size} B, ${payload.totalChunks} chunks${payload.purpose === "clipboard" ? ", clipboard" : ""})`,
          );
          this.sendFileAck(entry, body.from);
        } catch (e) {
          this.handlers.onLog(`file offer rejected: ${String(e)}`);
        }
        break;
      }
      case "file_chunk": {
        this.reapIdleAssemblers();
        const entry = this.assemblers.get(payload.transferId);
        if (!entry) {
          this.handlers.onLog("drop: unknown transfer chunk");
          break;
        }
        try {
          const already = entry.assembler.hasChunk(payload.index);
          entry.assembler.addChunk(payload.index, payload.dataBase64);
          entry.lastActivity = Date.now();
          if (!already) entry.chunksSinceAck += 1;
          const percent = Math.round(entry.assembler.progress * 100);
          if (payload.index % 8 === 0 || entry.assembler.isComplete()) {
            this.handlers.onLog(`file ${entry.assembler.name} ${percent}%`);
            this.handlers.onTransferProgress?.({
              transferId: payload.transferId,
              name: entry.assembler.name,
              percent,
              direction: "in",
            });
          }
          if (
            entry.chunksSinceAck >= FILE_ACK_EVERY_CHUNKS ||
            entry.assembler.isComplete()
          ) {
            entry.chunksSinceAck = 0;
            this.sendFileAck(entry, body.from);
          }
        } catch (e) {
          this.handlers.onLog(`chunk error: ${String(e)}`);
          this.handlers.onTransferFailed?.({
            transferId: payload.transferId,
            name: entry.assembler.name,
            reason: String(e),
            direction: "in",
          });
        }
        break;
      }
      case "file_ack": {
        const totalChunks =
          this.outboundChunkCounts.get(payload.transferId) ??
          Math.max(
            1,
            Math.ceil(Math.max(payload.offset, 1) / FILE_CHUNK_BYTES),
          );
        this.outboundAcks.set(payload.transferId, {
          offset:
            typeof payload.offset === "number" &&
            Number.isFinite(payload.offset)
              ? Math.max(0, Math.floor(payload.offset))
              : 0,
          flags: payload.bitmap
            ? decodeChunkBitmap(payload.bitmap, totalChunks)
            : null,
          at: Date.now(),
        });
        break;
      }
      case "file_done": {
        const entry = this.assemblers.get(payload.transferId);
        this.assemblers.delete(payload.transferId);
        if (!entry) break;
        const asm = entry.assembler;
        try {
          const data = asm.finish(payload.sha256);
          if (asm.purpose === "clipboard") {
            this.loop.rememberHash(payload.sha256, body.from);
            await this.handlers.onClipboardImage?.(
              {
                name: asm.name,
                mimeType: asm.mimeType,
                dataBase64: toBase64(data),
                size: asm.size,
                hash: payload.sha256,
              },
              body.from,
            );
            this.handlers.onLog(`clipboard image complete ${asm.name}`);
            this.handlers.onTransferComplete?.({
              transferId: payload.transferId,
              name: asm.name,
              direction: "in",
            });
            break;
          }
          await this.handlers.onFileTransfer?.(
            {
              name: asm.name,
              mimeType: asm.mimeType,
              dataBase64: toBase64(data),
              size: asm.size,
              ...(asm.relativePath ? { relativePath: asm.relativePath } : {}),
              purpose: asm.purpose,
              hash: payload.sha256,
              ...(asm.folderSyncMode
                ? { folderSyncMode: asm.folderSyncMode }
                : {}),
              ...(asm.syncBaseHash ? { syncBaseHash: asm.syncBaseHash } : {}),
              ...(asm.mtimeMs != null ? { mtimeMs: asm.mtimeMs } : {}),
            },
            body.from,
          );
          this.handlers.onLog(`file complete ${asm.name}`);
          this.handlers.onTransferComplete?.({
            transferId: payload.transferId,
            name: asm.name,
            direction: "in",
          });
        } catch (e) {
          this.handlers.onLog(`file done failed: ${String(e)}`);
          this.handlers.onTransferFailed?.({
            transferId: payload.transferId,
            name: asm.name,
            reason: String(e),
            direction: "in",
          });
        }
        break;
      }
      case "file_abort": {
        const entry = this.assemblers.get(payload.transferId);
        this.assemblers.delete(payload.transferId);
        this.handlers.onLog(
          `file abort ${payload.transferId}${payload.reason ? `: ${payload.reason}` : ""}`,
        );
        this.handlers.onTransferFailed?.({
          transferId: payload.transferId,
          name: entry?.assembler.name,
          reason: payload.reason ?? "aborted",
          direction: "in",
        });
        break;
      }
      case "keyboard_text": {
        await this.handlers.onKeyboardText?.(payload.text);
        break;
      }
      case "keyboard_key": {
        await this.handlers.onKeyboardKey?.(payload.key);
        break;
      }
      case "find_phone": {
        await this.handlers.onFindPhone?.(payload.durationMs);
        break;
      }
      case "speak_text": {
        await this.handlers.onSpeakText?.(payload.text);
        break;
      }
      case "media_control": {
        if (!isMediaControlAction(payload.action)) {
          this.handlers.onLog("drop: invalid media_control");
          break;
        }
        await this.handlers.onMediaControl?.(payload.action);
        break;
      }
      case "media_state":
        // Phone is the publisher; inbound now-playing from another phone is ignored.
        this.handlers.onLog("recv media_state");
        break;
      case "phone_control": {
        if (!isPhoneControlAction(payload.action)) {
          this.handlers.onLog("drop: invalid phone_control");
          break;
        }
        await this.handlers.onPhoneControl?.(payload.action, payload.percent);
        break;
      }
      case "phone_quick_state":
        this.handlers.onLog("recv phone_quick_state");
        break;
      case "photo_list_request": {
        const clean = sanitizePhotoListRequest(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid photo_list_request");
          break;
        }
        await this.handlers.onPhotoListRequest?.(clean, body.from);
        break;
      }
      case "photo_fetch": {
        const clean = sanitizePhotoFetch(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid photo_fetch");
          break;
        }
        await this.handlers.onPhotoFetch?.(clean, body.from);
        break;
      }
      case "photo_list":
      case "photo_status":
        this.handlers.onLog(`recv ${payload.type}`);
        break;
      case "location_request": {
        const clean = sanitizeLocationRequest(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid location_request");
          break;
        }
        await this.handlers.onLocationRequest?.(clean, body.from);
        break;
      }
      case "camera_capture": {
        const clean = sanitizeCameraCapture(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid camera_capture");
          break;
        }
        await this.handlers.onCameraCapture?.(clean, body.from);
        break;
      }
      case "location_share":
      case "location_status":
      case "camera_status":
        this.handlers.onLog(`recv ${payload.type}`);
        break;
      case "folder_sync_status": {
        const clean = sanitizeFolderSyncStatus(payload);
        if (!clean || !isFreshFolderSyncStatus(clean.ts)) {
          this.handlers.onLog("drop: stale or invalid folder_sync_status");
          break;
        }
        await this.handlers.onFolderSyncStatus?.(clean, body.from);
        break;
      }
      case "message_thread_request": {
        const clean = sanitizeMessageThreadRequest(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid message_thread_request");
          break;
        }
        await this.handlers.onMessageThreadRequest?.(clean, body.from);
        break;
      }
      case "message_list_request": {
        const clean = sanitizeMessageListRequest(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid message_list_request");
          break;
        }
        await this.handlers.onMessageListRequest?.(clean, body.from);
        break;
      }
      case "message_send": {
        const clean = sanitizeMessageSend(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid message_send");
          break;
        }
        await this.handlers.onMessageSend?.(clean, body.from);
        break;
      }
      case "message_mms_fetch": {
        const clean = sanitizeMessageMmsFetch(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid message_mms_fetch");
          break;
        }
        await this.handlers.onMessageMmsFetch?.(clean, body.from);
        break;
      }
      case "message_status":
      case "message_thread":
      case "message_incoming":
      case "message_send_result":
        this.handlers.onLog(`recv ${payload.type}`);
        break;
      case "call_history_request": {
        const clean = sanitizeCallHistoryRequest(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid call_history_request");
          break;
        }
        await this.handlers.onCallHistoryRequest?.(clean, body.from);
        break;
      }
      case "call_dial": {
        const clean = sanitizeCallDial(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid call_dial");
          break;
        }
        await this.handlers.onCallDial?.(clean, body.from);
        break;
      }
      case "call_status":
      case "call_state":
      case "call_history":
      case "call_dial_result":
        this.handlers.onLog(`recv ${payload.type}`);
        break;
      case "notification_reply": {
        const notificationKey =
          typeof payload.notificationKey === "string"
            ? payload.notificationKey
                .trim()
                .slice(0, MAX_NOTIFICATION_KEY_CHARS)
            : "";
        const text =
          typeof payload.text === "string"
            ? payload.text.trim().slice(0, MAX_NOTIFICATION_REPLY_CHARS)
            : "";
        if (!notificationKey || !text) {
          this.handlers.onLog("drop: invalid notification_reply");
          break;
        }
        await this.handlers.onNotificationReply?.(
          {
            notificationKey,
            text,
            ...(typeof payload.packageName === "string" && payload.packageName
              ? { packageName: payload.packageName }
              : {}),
          },
          body.from,
        );
        break;
      }
      case "notification_action": {
        const notificationKey =
          typeof payload.notificationKey === "string"
            ? payload.notificationKey
                .trim()
                .slice(0, MAX_NOTIFICATION_KEY_CHARS)
            : "";
        const label =
          typeof payload.label === "string"
            ? payload.label.trim().slice(0, MAX_NOTIFICATION_ACTION_LABEL_CHARS)
            : "";
        if (
          !notificationKey ||
          !label ||
          !isNotificationActionIndex(payload.actionIndex)
        ) {
          this.handlers.onLog("drop: invalid notification_action");
          break;
        }
        await this.handlers.onNotificationAction?.(
          {
            notificationKey,
            actionIndex: payload.actionIndex,
            label,
            ...(typeof payload.packageName === "string" && payload.packageName
              ? { packageName: payload.packageName }
              : {}),
          },
          body.from,
        );
        break;
      }
      case "notification_dismiss": {
        const notificationKey =
          typeof payload.notificationKey === "string"
            ? payload.notificationKey
                .trim()
                .slice(0, MAX_NOTIFICATION_KEY_CHARS)
            : "";
        if (!notificationKey) {
          this.handlers.onLog("drop: invalid notification_dismiss");
          break;
        }
        await this.handlers.onNotificationDismiss?.(
          {
            notificationKey,
            ...(typeof payload.packageName === "string" && payload.packageName
              ? { packageName: payload.packageName }
              : {}),
          },
          body.from,
        );
        break;
      }
      case "notification_dismissed":
        this.handlers.onLog("recv notification_dismissed");
        break;
      case "remote_command": {
        await this.handlers.onRemoteCommand?.(
          {
            requestId: payload.requestId,
            shell: payload.shell,
            command: payload.command,
            timeoutMs: payload.timeoutMs,
          },
          body.from,
        );
        break;
      }
      case "remote_command_result": {
        await this.handlers.onRemoteCommandResult?.(
          {
            requestId: payload.requestId,
            ok: payload.ok,
            exitCode: payload.exitCode,
            stdout: payload.stdout,
            stderr: payload.stderr,
          },
          body.from,
        );
        break;
      }
      case "terminal_open": {
        await this.handlers.onTerminalOpen?.(
          {
            sessionId: payload.sessionId,
            cols: payload.cols,
            rows: payload.rows,
          },
          body.from,
        );
        break;
      }
      case "terminal_data": {
        await this.handlers.onTerminalData?.(
          { sessionId: payload.sessionId, data: payload.data },
          body.from,
        );
        break;
      }
      case "terminal_resize": {
        await this.handlers.onTerminalResize?.(
          {
            sessionId: payload.sessionId,
            cols: payload.cols,
            rows: payload.rows,
          },
          body.from,
        );
        break;
      }
      case "terminal_close": {
        await this.handlers.onTerminalClose?.(
          {
            sessionId: payload.sessionId,
            ...(payload.reason ? { reason: payload.reason } : {}),
          },
          body.from,
        );
        break;
      }
      case "note_upsert":
        await this.handlers.onNoteUpsert?.(payload, body.from);
        break;
      case "note_delete":
        await this.handlers.onNoteDelete?.(payload, body.from);
        break;
      case "secret_upsert":
        await this.handlers.onSecretUpsert?.(payload, body.from);
        break;
      case "secret_delete":
        await this.handlers.onSecretDelete?.(payload, body.from);
        break;
      case "vault_key_share":
        await this.handlers.onVaultKeyShare?.(payload.keyHex, body.from);
        break;
      case "clipboard_history_upsert":
        await this.handlers.onClipboardHistoryUpsert?.(payload, body.from);
        break;
      case "clipboard_history_delete":
        await this.handlers.onClipboardHistoryDelete?.(payload, body.from);
        break;
      case "screen_stream":
        // Phone is the publisher; inbound status from another phone is ignored.
        this.handlers.onLog(
          `recv screen_stream listening=${payload.listening}`,
        );
        break;
      case "adb_screencap_request":
        // Desktop-only request; phone ignores.
        break;
      case "notification_mirror":
      case "keyboard_status":
        this.handlers.onLog(`recv ${payload.type}`);
        break;
      default:
        this.handlers.onLog(`recv unknown payload`);
    }
  }

  /**
   * Cache a battery reading and push it to every peer that recently answered
   * a ping. Rate-limited to {@link DEVICE_STATUS_MIN_INTERVAL_MS} per peer so
   * we never fill the relay offline mailbox while a desktop is asleep.
   */
  setDeviceStatus(reading: {
    batteryPercent: number;
    charging: boolean;
    ts: number;
  }): number {
    this.pendingDeviceStatus = reading;
    return this.flushDeviceStatus();
  }

  /** Push the cached reading to live peers (sawPong + open socket). */
  flushDeviceStatus(): number {
    const reading = this.pendingDeviceStatus;
    if (!reading) return 0;
    const now = Date.now();
    let sent = 0;
    for (const [deviceId, conn] of this.conns) {
      if (!conn.sawPong) continue;
      if (!conn.ready || !conn.ws || conn.ws.readyState !== WebSocket.OPEN) {
        continue;
      }
      if (
        conn.lastDeviceStatusAt > 0 &&
        now - conn.lastDeviceStatusAt < DEVICE_STATUS_MIN_INTERVAL_MS
      ) {
        continue;
      }
      const body = deviceStatusBody(this.local.deviceId, reading, deviceId);
      if (!body) continue;
      if (this.sendFrameTo(deviceId, body)) {
        conn.lastDeviceStatusAt = now;
        sent += 1;
      }
    }
    return sent;
  }

  /**
   * Cache now-playing metadata and push it to every peer that recently
   * answered a ping. Changed keys go out immediately; unchanged keys
   * refresh on a 30 s heartbeat.
   */
  setMediaState(state: {
    title?: unknown;
    artist?: unknown;
    album?: unknown;
    playback?: unknown;
    packageName?: unknown;
    volumePercent?: unknown;
    ts: number;
  }): number {
    const clean = sanitizeMediaState(state);
    if (!clean) return 0;
    this.pendingMediaState = clean;
    return this.flushMediaState();
  }

  /**
   * Cache a phone quick-control snapshot and push it to every peer that
   * recently answered a ping. Send after a successful control so desktop
   * toggles stay truthful.
   */
  setPhoneQuickState(state: {
    torch?: unknown;
    dnd?: unknown;
    ringerMode?: unknown;
    volumePercent?: unknown;
    brightnessPercent?: unknown;
    dndAvailable?: unknown;
    brightnessAvailable?: unknown;
    ts: number;
  }): number {
    const clean = sanitizePhoneQuickState(state);
    if (!clean) return 0;
    this.pendingPhoneQuickState = clean;
    return this.flushPhoneQuickState();
  }

  flushPhoneQuickState(): number {
    const reading = this.pendingPhoneQuickState;
    if (!reading) return 0;
    let sent = 0;
    for (const [deviceId, conn] of this.conns) {
      if (!conn.sawPong) continue;
      if (!conn.ready || !conn.ws || conn.ws.readyState !== WebSocket.OPEN) {
        continue;
      }
      const body = phoneQuickStateBody(this.local.deviceId, reading, deviceId);
      if (!body) continue;
      if (this.sendFrameTo(deviceId, body)) sent += 1;
    }
    return sent;
  }

  flushMediaState(): number {
    const reading = this.pendingMediaState;
    if (!reading) return 0;
    const now = Date.now();
    const key = `${reading.title}|${reading.artist}|${reading.playback}|${reading.volumePercent ?? ""}`;
    let sent = 0;
    for (const [deviceId, conn] of this.conns) {
      if (!conn.sawPong) continue;
      if (!conn.ready || !conn.ws || conn.ws.readyState !== WebSocket.OPEN) {
        continue;
      }
      const changed = conn.lastMediaStateKey !== key;
      if (
        !changed &&
        conn.lastMediaStateAt > 0 &&
        now - conn.lastMediaStateAt < MEDIA_STATE_HEARTBEAT_MS
      ) {
        continue;
      }
      const body = mediaStateBody(this.local.deviceId, reading, deviceId);
      if (!body) continue;
      if (this.sendFrameTo(deviceId, body)) {
        conn.lastMediaStateAt = now;
        conn.lastMediaStateKey = key;
        sent += 1;
      }
    }
    return sent;
  }

  /** Send to the active host only. */
  private sendFrame(body: MessageBody): void {
    const conn = this.activeConn();
    if (
      !conn ||
      !conn.ready ||
      !conn.ws ||
      conn.ws.readyState !== WebSocket.OPEN
    ) {
      throw new Error("not connected");
    }
    const frame = encryptFrame(body, this.local, conn.keys);
    conn.ws.send(serializeFrame(frame));
  }

  private sendFileFrame(body: MessageBody, lanOnly: boolean): void {
    const targetId = body.to;
    const conn = targetId ? this.conns.get(targetId) : this.activeConn();
    if (lanOnly && conn?.path !== "lan") {
      throw new Error("LAN only for files");
    }
    if (targetId) {
      if (!this.sendFrameTo(targetId, body)) {
        throw new Error("not connected");
      }
      return;
    }
    this.sendFrame(body);
  }

  /** Terminal frames never fall back to the relay. */
  private sendTerminalFrame(body: MessageBody, to?: string): void {
    const deviceId =
      to ?? this.peer?.deviceId ?? this.activeConn()?.peer.deviceId;
    if (!deviceId) throw new Error("not connected");
    const conn = this.conns.get(deviceId);
    if (!conn || conn.path !== "lan") {
      throw new Error("Terminal requires LAN");
    }
    if (!this.sendFrameTo(deviceId, body)) {
      throw new Error("not connected");
    }
  }

  sendTerminalData(
    data: { sessionId: string; data: string },
    to?: string,
  ): void {
    const body = terminalDataBody(
      this.local.deviceId,
      data,
      to ?? this.peer?.deviceId,
    );
    if (!body) throw new Error("invalid terminal data");
    this.sendTerminalFrame(body, to);
  }

  sendTerminalClose(
    close: { sessionId: string; reason?: string },
    to?: string,
  ): void {
    const body = terminalCloseBody(
      this.local.deviceId,
      close,
      to ?? this.peer?.deviceId,
    );
    if (!body) throw new Error("invalid terminal close");
    this.sendTerminalFrame(body, to);
  }

  private sendFileAck(entry: AssemblerEntry, to: string): void {
    const body = fileAckBody(
      this.local.deviceId,
      {
        transferId: entry.assembler.transferId,
        offset: entry.assembler.nextContiguousOffset(),
        bitmap: entry.assembler.bitmapHex(),
      },
      to,
    );
    if (!body) return;
    this.sendFrameTo(to, body);
  }

  private outboundHaveFlags(
    transferId: string,
    totalChunks: number,
  ): boolean[] {
    const flags = Array.from({ length: totalChunks }, () => false);
    const ack = this.outboundAcks.get(transferId);
    if (!ack) return flags;
    if (ack.flags) {
      for (let i = 0; i < totalChunks; i++) flags[i] = Boolean(ack.flags[i]);
      return flags;
    }
    const have = Math.min(
      totalChunks,
      Math.ceil(ack.offset / FILE_CHUNK_BYTES) || 0,
    );
    for (let i = 0; i < have; i++) flags[i] = true;
    return flags;
  }

  private async waitForFileAck(
    transferId: string,
    timeoutMs: number,
  ): Promise<{ offset: number; flags: boolean[] | null } | null> {
    const start = Date.now();
    const prevAt = this.outboundAcks.get(transferId)?.at ?? 0;
    while (Date.now() - start < timeoutMs) {
      const ack = this.outboundAcks.get(transferId);
      if (ack && ack.at > prevAt) return ack;
      await sleep(40);
    }
    return this.outboundAcks.get(transferId) ?? null;
  }

  private async waitForFilePeer(
    peerId: string,
    lanOnly: boolean,
    deadline: number,
  ): Promise<void> {
    while (Date.now() < deadline) {
      if (this.isPeerOpen(peerId)) {
        if (!lanOnly || this.peerPath(peerId) === "lan") return;
      }
      await sleep(FILE_RESUME_POLL_MS);
    }
    throw new Error("transfer resume timed out");
  }

  private reapIdleAssemblers(now = Date.now()): void {
    for (const [id, entry] of this.assemblers) {
      if (now - entry.lastActivity > FILE_TRANSFER_RESUME_TTL_MS) {
        this.assemblers.delete(id);
        this.handlers.onLog(
          `file transfer ${id} timed out after ${FILE_TRANSFER_RESUME_TTL_MS / 1000}s idle`,
        );
      }
    }
  }

  /** Send to one specific host (no-op when it is offline). */
  private sendFrameTo(deviceId: string, body: MessageBody): boolean {
    const conn = this.conns.get(deviceId);
    if (
      !conn ||
      !conn.ready ||
      !conn.ws ||
      conn.ws.readyState !== WebSocket.OPEN
    ) {
      return false;
    }
    const frame = encryptFrame(body, this.local, conn.keys);
    conn.ws.send(serializeFrame(frame));
    return true;
  }

  /** Send a body to every connected host. Returns how many received it. */
  private broadcastFrame(body: MessageBody): number {
    let sent = 0;
    for (const conn of this.conns.values()) {
      if (conn.ready && conn.ws?.readyState === WebSocket.OPEN) {
        const frame = encryptFrame(body, this.local, conn.keys);
        conn.ws.send(serializeFrame(frame));
        sent += 1;
      }
    }
    if (sent === 0) throw new Error("not connected");
    return sent;
  }

  sendShareUrl(urlInput: string, timestampSeconds?: number): void {
    const body = shareUrlBody(
      this.local.deviceId,
      urlInput,
      this.peer?.deviceId,
      timestampSeconds,
    );
    if (!body) throw new Error("url not allowed");
    this.sendFrame(body);
  }

  sendClipboard(text: string, opts?: { force?: boolean }): void {
    if (!this.peer) throw new Error("not connected");
    // Auto-sync uses the loop guard; explicit Send/resend passes force so a
    // bounced clip is not silently dropped within the 5s echo window.
    if (
      !opts?.force &&
      this.loop.shouldSkipOutbound(text, this.local.deviceId)
    ) {
      this.handlers.onLog("skip clipboard echo");
      return;
    }
    this.sendFrame(
      clipboardUpdateBody(this.local.deviceId, text, this.peer.deviceId),
    );
  }

  sendClipboardImage(
    file: {
      name: string;
      mimeType: string;
      data?: Uint8Array;
      dataBase64?: string;
    },
    opts?: { force?: boolean },
  ): void {
    if (!this.peer) throw new Error("not connected");
    const data =
      file.data ?? (file.dataBase64 ? fromBase64(file.dataBase64) : null);
    if (!data) throw new Error("missing image bytes");
    assertClipboardImageSize(data.byteLength);
    const hash = hashBytes(data);
    if (
      !opts?.force &&
      this.loop.shouldSkipOutboundHash(hash, this.local.deviceId)
    ) {
      this.handlers.onLog("skip clipboard image echo");
      return;
    }
    void this.sendFile({
      name: file.name,
      mimeType: file.mimeType,
      data,
      purpose: "clipboard",
      hash,
    });
  }

  async sendFile(file: {
    name: string;
    mimeType: string;
    data?: Uint8Array;
    dataBase64?: string;
    size?: number;
    purpose?: FileTransferPurpose;
    hash?: string;
    relativePath?: string;
    /** Two-way folder-sync declaration; forces LAN-only transport. */
    folderSyncMode?: FolderSyncMode;
    syncBaseHash?: string;
    mtimeMs?: number;
    /** Deliver to this paired host instead of the active peer. */
    toDeviceId?: string;
  }): Promise<void> {
    if (!this.peer && !file.toDeviceId) throw new Error("not connected");
    const data =
      file.data ?? (file.dataBase64 ? fromBase64(file.dataBase64) : null);
    if (!data) throw new Error("missing file bytes");
    const purpose = normalizeFileTransferPurpose(file.purpose);
    assertPurposeSize(purpose, data.byteLength);
    const hash = file.hash ?? hashBytes(data);
    const relativePath =
      purpose === "clipboard" ? undefined : file.relativePath;
    const targetId = file.toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("not connected");
    const syncTwoWay = file.folderSyncMode === "two-way";
    // Two-way folder-sync bytes never cross the relay (strict LAN-first).
    const lanOnly =
      syncTwoWay ||
      (filePurposeUsesLanOnly(purpose) && this.filePolicy.lanOnly);
    if (lanOnly && this.peerPath(targetId) !== "lan") {
      throw new Error("LAN only for files");
    }
    if (data.byteLength <= FILE_CHUNK_BYTES) {
      this.sendFileFrame(
        fileTransferBody(
          this.local.deviceId,
          {
            name: file.name,
            mimeType: file.mimeType,
            dataBase64: toBase64(data),
            size: data.byteLength,
            purpose: purpose === "file" ? undefined : purpose,
            hash: purpose === "clipboard" || syncTwoWay ? hash : file.hash,
            relativePath,
            folderSyncMode: file.folderSyncMode,
            syncBaseHash: file.syncBaseHash,
            mtimeMs: file.mtimeMs,
          },
          targetId,
        ),
        lanOnly,
      );
      this.handlers.onLog(
        `sent ${purpose === "clipboard" ? "clipboard image" : "file"} ${file.name} (${data.byteLength} B)`,
      );
      return;
    }
    const transferId = bytesToHex(randomBytes(8));
    const totalChunks = chunkCountForSize(data.byteLength);
    this.outboundAbort.delete(transferId);
    this.outboundNames.set(transferId, file.name);
    this.outboundChunkCounts.set(transferId, totalChunks);
    this.outboundAcks.delete(transferId);
    const deadline = Date.now() + FILE_TRANSFER_RESUME_TTL_MS;
    try {
      let resume = false;
      while (true) {
        if (this.outboundAbort.has(transferId)) {
          this.outboundAbort.delete(transferId);
          this.sendFileFrame(
            fileAbortBody(
              this.local.deviceId,
              { transferId, reason: "cancelled" },
              targetId,
            ),
            lanOnly,
          );
          this.handlers.onTransferFailed?.({
            transferId,
            name: file.name,
            reason: "cancelled",
            direction: "out",
          });
          throw new Error("transfer cancelled");
        }
        try {
          if (resume) await this.waitForFilePeer(targetId, lanOnly, deadline);
          const offerOffset = resume
            ? (this.outboundAcks.get(transferId)?.offset ?? 0)
            : 0;
          this.sendFileFrame(
            fileOfferBody(
              this.local.deviceId,
              {
                transferId,
                name: file.name,
                mimeType: file.mimeType,
                size: data.byteLength,
                totalChunks,
                purpose: purpose === "file" ? undefined : purpose,
                hash,
                relativePath,
                folderSyncMode: file.folderSyncMode,
                syncBaseHash: file.syncBaseHash,
                mtimeMs: file.mtimeMs,
                offset: offerOffset,
              },
              targetId,
            ),
            lanOnly,
          );
          const ack = await this.waitForFileAck(
            transferId,
            resume ? FILE_ACK_WAIT_MS : 250,
          );
          if (resume) {
            this.handlers.onLog(
              `file resume ${file.name} from ${ack?.offset ?? offerOffset} B`,
            );
          }
          const have = this.outboundHaveFlags(transferId, totalChunks);
          let sent = have.filter(Boolean).length;
          for (let index = 0; index < totalChunks; index++) {
            if (this.outboundAbort.has(transferId)) {
              this.outboundAbort.delete(transferId);
              this.sendFileFrame(
                fileAbortBody(
                  this.local.deviceId,
                  { transferId, reason: "cancelled" },
                  targetId,
                ),
                lanOnly,
              );
              this.handlers.onTransferFailed?.({
                transferId,
                name: file.name,
                reason: "cancelled",
                direction: "out",
              });
              throw new Error("transfer cancelled");
            }
            if (have[index]) continue;
            const start = chunkByteOffset(index);
            const slice = data.subarray(
              start,
              Math.min(start + FILE_CHUNK_BYTES, data.byteLength),
            );
            this.sendFileFrame(
              fileChunkBody(
                this.local.deviceId,
                {
                  transferId,
                  index,
                  dataBase64: toBase64(slice),
                  offset: start,
                },
                targetId,
              ),
              lanOnly,
            );
            sent += 1;
            const percent = Math.round((sent / totalChunks) * 100);
            if (sent % 8 === 0 || sent === totalChunks) {
              this.handlers.onLog(`file ${file.name} ${percent}%`);
              this.handlers.onTransferProgress?.({
                transferId,
                name: file.name,
                percent,
                direction: "out",
              });
            }
            if (sent % 4 === 0) await sleep(0);
            if (this.peerPath(targetId) === "relay") {
              const delay = relayChunkDelayMs(
                slice.byteLength,
                this.filePolicy.relayBytesPerSec,
              );
              if (delay > 0) await sleep(delay);
            }
          }
          this.sendFileFrame(
            fileDoneBody(
              this.local.deviceId,
              { transferId, sha256: hash },
              targetId,
            ),
            lanOnly,
          );
          this.handlers.onLog(
            `sent ${purpose === "clipboard" ? "clipboard image" : "file"} ${file.name} (${data.byteLength} B, ${totalChunks} chunks)`,
          );
          this.handlers.onTransferComplete?.({
            transferId,
            name: file.name,
            direction: "out",
          });
          return;
        } catch (e) {
          if (e instanceof Error && e.message === "transfer cancelled") throw e;
          if (Date.now() >= deadline) throw e;
          resume = true;
          this.handlers.onLog(
            `file ${file.name} interrupted (${e instanceof Error ? e.message : String(e)}); waiting to resume`,
          );
        }
      }
    } catch (e) {
      if (!(e instanceof Error && e.message === "transfer cancelled")) {
        this.handlers.onTransferFailed?.({
          transferId,
          name: file.name,
          reason: e instanceof Error ? e.message : String(e),
          direction: "out",
        });
      }
      throw e;
    } finally {
      this.outboundNames.delete(transferId);
      this.outboundAbort.delete(transferId);
      this.outboundAcks.delete(transferId);
      this.outboundChunkCounts.delete(transferId);
    }
  }

  sendPhotoList(
    list: Parameters<typeof photoListBody>[1],
    toDeviceId?: string,
  ): void {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("not connected");
    const body = photoListBody(this.local.deviceId, list, targetId);
    if (!body) throw new Error("invalid photo list");
    if (!this.sendFrameTo(targetId, body)) {
      throw new Error("photo list peer offline");
    }
  }

  sendMessageThread(
    list: Parameters<typeof messageThreadBody>[1],
    toDeviceId?: string,
  ): void {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("not connected");
    const body = messageThreadBody(this.local.deviceId, list, targetId);
    if (!body) throw new Error("invalid message thread list");
    if (!this.sendFrameTo(targetId, body)) {
      throw new Error("message thread peer offline");
    }
  }

  sendMessageIncoming(
    incoming: Parameters<typeof messageIncomingBody>[1],
    toDeviceId?: string,
  ): void {
    const body = messageIncomingBody(
      this.local.deviceId,
      incoming,
      toDeviceId ?? this.peer?.deviceId,
    );
    if (!body) return;
    if (toDeviceId) {
      this.sendFrameTo(toDeviceId, body);
      return;
    }
    this.broadcastFrame(body);
  }

  sendMessageSendResult(
    result: { requestId: string; ok: boolean; error?: string },
    toDeviceId?: string,
  ): void {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) return;
    const body = messageSendResultBody(this.local.deviceId, result, targetId);
    if (!body) return;
    this.sendFrameTo(targetId, body);
  }

  sendCallHistory(
    list: Parameters<typeof callHistoryBody>[1],
    toDeviceId?: string,
  ): void {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("not connected");
    const body = callHistoryBody(this.local.deviceId, list, targetId);
    if (!body) throw new Error("invalid call history");
    if (!this.sendFrameTo(targetId, body)) {
      throw new Error("call history peer offline");
    }
  }

  sendCallDialResult(
    result: { requestId: string; ok: boolean; error?: string },
    toDeviceId?: string,
  ): void {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) return;
    const body = callDialResultBody(this.local.deviceId, result, targetId);
    if (!body) return;
    this.sendFrameTo(targetId, body);
  }

  sendCallStatus(status: {
    enabled: boolean;
    denied: boolean;
    canDial: boolean;
    ts?: number;
  }): void {
    const body = callStatusBody(this.local.deviceId, {
      ...status,
      ts: status.ts ?? Date.now(),
    });
    if (!body) return;
    this.broadcastFrame(body);
  }

  sendCallState(state: {
    state: "idle" | "ringing" | "offhook";
    direction: "in" | "out";
    number: string;
    name: string;
    ts?: number;
  }): void {
    const body = callStateBody(this.local.deviceId, {
      ...state,
      ts: state.ts ?? Date.now(),
    });
    if (!body) return;
    this.broadcastFrame(body);
  }

  sendMessageStatus(status: {
    enabled: boolean;
    denied: boolean;
    canSend: boolean;
    ts?: number;
  }): void {
    const body = messageStatusBody(this.local.deviceId, {
      ...status,
      ts: status.ts ?? Date.now(),
    });
    if (!body) return;
    this.broadcastFrame(body);
  }

  sendLocationShare(
    share: {
      requestId: string;
      lat: number;
      lon: number;
      accuracyM?: number;
      timestampMs: number;
    },
    toDeviceId?: string,
  ): void {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("not connected");
    const body = locationShareBody(this.local.deviceId, share, targetId);
    if (!body) throw new Error("invalid location share");
    if (!this.sendFrameTo(targetId, body)) {
      throw new Error("location peer offline");
    }
  }

  sendLocationStatus(
    status: { requestId: string; error: string },
    toDeviceId?: string,
  ): void {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("not connected");
    const body = locationStatusBody(this.local.deviceId, status, targetId);
    if (!body) throw new Error("invalid location status");
    if (!this.sendFrameTo(targetId, body)) {
      throw new Error("location peer offline");
    }
  }

  sendCameraStatus(
    status: {
      requestId: string;
      ok?: boolean;
      error?: string;
      name?: string;
    },
    toDeviceId?: string,
  ): void {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("not connected");
    const body = cameraStatusBody(this.local.deviceId, status, targetId);
    if (!body) throw new Error("invalid camera status");
    if (!this.sendFrameTo(targetId, body)) {
      throw new Error("camera peer offline");
    }
  }

  sendPhotoStatus(status: {
    enabled: boolean;
    backupEnabled: boolean;
    denied: boolean;
    partial: boolean;
    newestTakenAt?: number;
    ts?: number;
  }): void {
    const body = photoStatusBody(this.local.deviceId, {
      ...status,
      ts: status.ts ?? Date.now(),
    });
    if (!body) return;
    this.broadcastFrame(body);
  }

  /** Folder-sync opt-in snapshot for every host (text-sized, no bytes). */
  sendFolderSyncStatus(status: {
    enabled: boolean;
    twoWayEnabled: boolean;
    ts?: number;
  }): void {
    const body = folderSyncStatusBody(this.local.deviceId, {
      enabled: status.enabled,
      twoWayEnabled: status.twoWayEnabled,
      ts: status.ts ?? Date.now(),
    });
    if (!body) return;
    this.broadcastFrame(body);
  }

  /** Mirrored notifications are interesting to every host. */
  sendNotificationMirror(note: {
    title: string;
    body: string;
    packageName?: string;
    when?: number;
    notificationKey?: string;
    canReply?: boolean;
    actions?: Array<{ index: number; label: string }>;
  }): void {
    this.broadcastFrame(
      notificationMirrorBody(this.local.deviceId, {
        ...note,
        actions: sanitizeNotificationActions(note.actions),
      }),
    );
  }

  /** Phone swipe-away (or local cancel) so every host can drop the row. */
  sendNotificationDismissed(dismissed: {
    notificationKey: string;
    packageName?: string;
  }): void {
    const body = notificationDismissedBody(this.local.deviceId, dismissed);
    if (!body) return;
    this.broadcastFrame(body);
  }

  /** Keyboard status must reach every host so each can unlock its tab. */
  sendKeyboardStatus(active: boolean, mode?: "ime" | "a11y" | "none"): void {
    if (!this.anyOpen) return;
    try {
      this.broadcastFrame(
        keyboardStatusBody(this.local.deviceId, active, undefined, mode),
      );
    } catch {
      /* ignore */
    }
  }

  sendRemoteCommand(cmd: {
    requestId: string;
    shell: RemoteShell;
    command: string;
    timeoutMs?: number;
  }): void {
    const body = remoteCommandBody(
      this.local.deviceId,
      cmd,
      this.peer?.deviceId,
    );
    if (!body) throw new Error("invalid remote command");
    this.sendFrame(body);
  }

  sendAdbScreencapRequest(requestId?: string): void {
    const id = requestId?.trim() || bytesToHex(randomBytes(8));
    const body = adbScreencapRequestBody(
      this.local.deviceId,
      id,
      this.peer?.deviceId,
    );
    if (!body) throw new Error("invalid screencap request");
    this.sendFrame(body);
  }

  /** Announce LAN HTTP screen-stream URLs (no frames) to the active peer. */
  sendScreenStream(info: {
    listening: boolean;
    port: number;
    urls: string[];
    accessToken?: string;
  }): void {
    const body = screenStreamBody(
      this.local.deviceId,
      info,
      this.peer?.deviceId,
    );
    if (!body) throw new Error("invalid screen stream status");
    this.sendFrame(body);
  }

  sendRemoteCommandResult(result: RemoteCommandResult): void {
    const body = remoteCommandResultBody(
      this.local.deviceId,
      result,
      this.peer?.deviceId,
    );
    if (!body) throw new Error("invalid remote result");
    this.sendFrame(body);
  }

  abortTransfer(transferId: string, reason?: string): void {
    this.assemblers.delete(transferId);
    if (this.outboundNames.has(transferId)) {
      this.outboundAbort.add(transferId);
      return;
    }
    if (!this.peer) return;
    try {
      this.sendFrame(
        fileAbortBody(
          this.local.deviceId,
          { transferId, reason },
          this.peer.deviceId,
        ),
      );
    } catch {
      /* ignore */
    }
    this.handlers.onTransferFailed?.({
      transferId,
      reason: reason ?? "aborted",
      direction: "in",
    });
  }

  /** Notes are shared state: every host gets its own encrypted copy. */
  sendNoteUpsert(note: {
    id: string;
    title: string;
    body: string;
    updatedAt: number;
  }): void {
    if (!noteUpsertBody(this.local.deviceId, note)) {
      throw new Error("invalid note");
    }
    for (const id of this.conns.keys()) {
      this.sendFrameTo(
        id,
        noteUpsertBody(this.local.deviceId, note, id) as MessageBody,
      );
    }
  }

  /** Deliver one note upsert to a single paired host (catch-up). */
  sendNoteUpsertTo(
    peerId: string,
    note: {
      id: string;
      title: string;
      body: string;
      updatedAt: number;
    },
  ): boolean {
    const body = noteUpsertBody(this.local.deviceId, note, peerId);
    if (!body) throw new Error("invalid note");
    return this.sendFrameTo(peerId, body);
  }

  sendNoteDelete(note: { id: string; updatedAt: number }): void {
    if (!noteDeleteBody(this.local.deviceId, note)) {
      throw new Error("invalid note delete");
    }
    for (const id of this.conns.keys()) {
      this.sendFrameTo(
        id,
        noteDeleteBody(this.local.deviceId, note, id) as MessageBody,
      );
    }
  }

  sendNoteDeleteTo(
    peerId: string,
    note: { id: string; updatedAt: number },
  ): boolean {
    const body = noteDeleteBody(this.local.deviceId, note, peerId);
    if (!body) throw new Error("invalid note delete");
    return this.sendFrameTo(peerId, body);
  }

  sendSecretUpsert(secret: {
    id: string;
    updatedAt: number;
    ciphertext: string;
    nonce: string;
    meta: SecretUpsertPayload["meta"];
  }): void {
    if (!secretUpsertBody(this.local.deviceId, secret)) {
      throw new Error("invalid secret");
    }
    for (const id of this.conns.keys()) {
      this.sendFrameTo(
        id,
        secretUpsertBody(this.local.deviceId, secret, id) as MessageBody,
      );
    }
  }

  sendSecretUpsertTo(
    peerId: string,
    secret: {
      id: string;
      updatedAt: number;
      ciphertext: string;
      nonce: string;
      meta: SecretUpsertPayload["meta"];
    },
  ): boolean {
    const body = secretUpsertBody(this.local.deviceId, secret, peerId);
    if (!body) throw new Error("invalid secret");
    return this.sendFrameTo(peerId, body);
  }

  sendSecretDelete(secret: { id: string; updatedAt: number }): void {
    if (!secretDeleteBody(this.local.deviceId, secret)) {
      throw new Error("invalid secret delete");
    }
    for (const id of this.conns.keys()) {
      this.sendFrameTo(
        id,
        secretDeleteBody(this.local.deviceId, secret, id) as MessageBody,
      );
    }
  }

  sendSecretDeleteTo(
    peerId: string,
    secret: { id: string; updatedAt: number },
  ): boolean {
    const body = secretDeleteBody(this.local.deviceId, secret, peerId);
    if (!body) throw new Error("invalid secret delete");
    return this.sendFrameTo(peerId, body);
  }

  /** The vault key is the root of the shared secret store — all hosts need it. */
  sendVaultKeyShare(keyHex: string): void {
    if (!vaultKeyShareBody(this.local.deviceId, keyHex)) {
      throw new Error("invalid vault key");
    }
    let sent = 0;
    for (const id of this.conns.keys()) {
      const body = vaultKeyShareBody(this.local.deviceId, keyHex, id);
      if (body && this.sendFrameTo(id, body)) sent += 1;
    }
    if (sent === 0) this.handlers.onLog("vault key share: no host connected");
  }

  sendVaultKeyShareTo(peerId: string, keyHex: string): boolean {
    const body = vaultKeyShareBody(this.local.deviceId, keyHex, peerId);
    if (!body) throw new Error("invalid vault key");
    return this.sendFrameTo(peerId, body);
  }

  sendClipboardHistoryUpsert(entry: {
    id: string;
    text: string;
    updatedAt: number;
  }): void {
    if (!clipboardHistoryUpsertBody(this.local.deviceId, entry)) {
      throw new Error("invalid clipboard history");
    }
    for (const id of this.conns.keys()) {
      this.sendFrameTo(
        id,
        clipboardHistoryUpsertBody(
          this.local.deviceId,
          entry,
          id,
        ) as MessageBody,
      );
    }
  }

  sendClipboardHistoryUpsertTo(
    peerId: string,
    entry: { id: string; text: string; updatedAt: number },
  ): boolean {
    const body = clipboardHistoryUpsertBody(this.local.deviceId, entry, peerId);
    if (!body) throw new Error("invalid clipboard history");
    return this.sendFrameTo(peerId, body);
  }

  sendClipboardHistoryDelete(entry: { id: string; updatedAt: number }): void {
    if (!clipboardHistoryDeleteBody(this.local.deviceId, entry)) {
      throw new Error("invalid clipboard history delete");
    }
    for (const id of this.conns.keys()) {
      this.sendFrameTo(
        id,
        clipboardHistoryDeleteBody(
          this.local.deviceId,
          entry,
          id,
        ) as MessageBody,
      );
    }
  }

  sendClipboardHistoryDeleteTo(
    peerId: string,
    entry: { id: string; updatedAt: number },
  ): boolean {
    const body = clipboardHistoryDeleteBody(this.local.deviceId, entry, peerId);
    if (!body) throw new Error("invalid clipboard history delete");
    return this.sendFrameTo(peerId, body);
  }
}
