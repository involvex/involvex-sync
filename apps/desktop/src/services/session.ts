import {
  type DeviceKeys,
  type DeviceType,
  type KeyboardKeyId,
  LoopGuard,
  type ClipboardHistoryDeletePayload,
  type ClipboardHistoryUpsertPayload,
  type MessageBody,
  type NoteDeletePayload,
  type NoteUpsertPayload,
  type PairConfirmPayload,
  type PairRequestPayload,
  type PeerPublicKeys,
  type MediaControlAction,
  type MediaStateFields,
  type PhoneControlAction,
  type PhoneQuickStateFields,
  type PhotoFetchKind,
  type PhotoListPayload,
  type PhotoStatusPayload,
  type LocationSharePayload,
  type LocationStatusPayload,
  type CameraStatusPayload,
  type MessageIncomingPayload,
  type MessageSendResultPayload,
  type MessageStatusPayload,
  type MessageThreadPayload,
  type CallDialResultPayload,
  type CallHistoryPayload,
  type CallStatePayload,
  type CallStatusPayload,
  type FileTransferPurpose,
  type FolderSyncMode,
  type FolderSyncStatusPayload,
  type RemoteShell,
  type SecretDeletePayload,
  type SecretUpsertPayload,
  FILE_ACK_EVERY_CHUNKS,
  FILE_CHUNK_BYTES,
  FILE_TRANSFER_RESUME_TTL_MS,
  MAX_CLIPBOARD_IMAGE_BYTES,
  MAX_FILE_TRANSFER_BYTES,
  MAX_PHOTO_THUMB_BYTES,
  ChunkAssembler,
  assertClipboardImageSize,
  assertPurposeSize,
  filePurposeUsesLanOnly,
  normalizeFileTransferPurpose,
  buildPairAccept,
  buildPairReject,
  bytesToHex,
  chunkByteOffset,
  chunkCountForSize,
  decodeChunkBitmap,
  relayChunkDelayMs,
  clipboardHistoryDeleteBody,
  clipboardHistoryUpsertBody,
  clipboardUpdateBody,
  clampBatteryPercent,
  isFreshMediaState,
  isFreshPhoneQuickState,
  isMediaControlAction,
  isPhoneControlAction,
  mediaControlBody,
  phoneControlBody,
  sanitizeMediaState,
  sanitizePhoneQuickState,
  createMessageBody,
  decryptFrame,
  encryptFrame,
  isFreshDeviceStatus,
  fileAbortBody,
  fileAckBody,
  fileChunkBody,
  fileDoneBody,
  fileOfferBody,
  fileTransferBody,
  folderSyncStatusBody,
  sanitizeFolderSyncStatus,
  isFreshFolderSyncStatus,
  findPhoneBody,
  speakTextBody,
  photoFetchBody,
  photoListRequestBody,
  locationRequestBody,
  cameraCaptureBody,
  sanitizeLocationShare,
  sanitizeLocationStatus,
  sanitizeCameraStatus,
  sanitizePhotoList,
  sanitizePhotoStatus,
  messageListRequestBody,
  messageMmsFetchBody,
  messageSendBody,
  messageThreadRequestBody,
  callDialBody,
  callHistoryRequestBody,
  sanitizeCallDialResult,
  sanitizeCallHistory,
  sanitizeCallState,
  sanitizeCallStatus,
  isFreshCallState,
  sanitizeMessageIncoming,
  sanitizeMessageSendResult,
  sanitizeMessageStatus,
  sanitizeMessageThread,
  fromBase64,
  hashBytes,
  keyboardKeyBody,
  keyboardTextBody,
  noteDeleteBody,
  noteUpsertBody,
  notificationActionBody,
  notificationDismissBody,
  notificationReplyBody,
  sanitizeNotificationActions,
  applyShareTimestamp,
  parseAllowedUrl,
  parseFrame,
  parsePairHandshake,
  randomBytes,
  adbScreencapRequestBody,
  remoteCommandBody,
  remoteCommandResultBody,
  terminalCloseBody,
  terminalDataBody,
  terminalOpenBody,
  terminalResizeBody,
  secretDeleteBody,
  secretUpsertBody,
  serializeFrame,
  shareUrlBody,
  toBase64,
  vaultKeyShareBody,
} from "@involvex/protocol";
import { invoke } from "@tauri-apps/api/core";
import {
  type StoredDeviceKeys,
  type StoredPeer,
  toDeviceKeys,
} from "./identity";

/** Cap concurrent inbound chunked receives so stalled transfers cannot pin RAM. */
const MAX_ASSEMBLERS = 3;
/** Keep partial receives long enough for a reconnect + resume. */
const ASSEMBLER_IDLE_TTL_MS = FILE_TRANSFER_RESUME_TTL_MS;
/** How long to wait for a `file_ack` after a resume offer. */
const FILE_ACK_WAIT_MS = 1_500;
const FILE_RESUME_POLL_MS = 200;

type AssemblerEntry = {
  assembler: ChunkAssembler;
  lastActivity: number;
  from: string;
  chunksSinceAck: number;
};

export type FileTransferPolicy = {
  /** When true, purpose=`file` transfers require a live LAN socket. */
  lanOnly: boolean;
  /** Over-relay cap in bytes/sec. 0 = unlimited. */
  relayBytesPerSec: number;
};

const defaultFilePolicy: FileTransferPolicy = {
  lanOnly: false,
  relayBytesPerSec: 0,
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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
  onPhotoList?: (list: PhotoListPayload, from: string) => void | Promise<void>;
  onPhotoStatus?: (
    status: PhotoStatusPayload,
    from: string,
  ) => void | Promise<void>;
  onLocationShare?: (
    share: LocationSharePayload,
    from: string,
  ) => void | Promise<void>;
  onLocationStatus?: (
    status: LocationStatusPayload,
    from: string,
  ) => void | Promise<void>;
  onCameraStatus?: (
    status: CameraStatusPayload,
    from: string,
  ) => void | Promise<void>;
  onMessageThread?: (
    list: MessageThreadPayload,
    from: string,
  ) => void | Promise<void>;
  onMessageIncoming?: (
    incoming: MessageIncomingPayload,
    from: string,
  ) => void | Promise<void>;
  onMessageStatus?: (
    status: MessageStatusPayload,
    from: string,
  ) => void | Promise<void>;
  onMessageSendResult?: (
    result: MessageSendResultPayload,
    from: string,
  ) => void | Promise<void>;
  onCallStatus?: (
    status: CallStatusPayload,
    from: string,
  ) => void | Promise<void>;
  onCallState?: (state: CallStatePayload, from: string) => void | Promise<void>;
  onCallHistory?: (
    list: CallHistoryPayload,
    from: string,
  ) => void | Promise<void>;
  onCallDialResult?: (
    result: CallDialResultPayload,
    from: string,
  ) => void | Promise<void>;
  onNotificationMirror?: (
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
  ) => void | Promise<void>;
  onNotificationDismissed?: (
    dismissed: {
      notificationKey: string;
      packageName?: string;
    },
    from: string,
  ) => void | Promise<void>;
  onKeyboardStatus?: (
    active: boolean,
    mode?: "ime" | "a11y" | "none",
  ) => void | Promise<void>;
  onPairRequest?: (request: PairRequestPayload) => void | Promise<void>;
  /** Phone confirmed the shared SAS; safe to pin keys. */
  onPairConfirm?: (confirm: PairConfirmPayload) => void | Promise<void>;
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
  onRemoteCommand?: (
    request: RemoteCommandRequest,
    from: string,
  ) => void | Promise<void>;
  onRemoteCommandResult?: (
    result: RemoteCommandResult,
    from: string,
  ) => void | Promise<void>;
  onTerminalData?: (
    data: { sessionId: string; data: string },
    from: string,
  ) => void | Promise<void>;
  onTerminalClose?: (
    close: { sessionId: string; reason?: string },
    from: string,
  ) => void | Promise<void>;
  onAdbScreencapRequest?: (
    requestId: string,
    from: string,
  ) => void | Promise<void>;
  /** Phone LAN HTTP screen-stream status (URLs only; no frames). */
  onScreenStream?: (
    info: {
      listening: boolean;
      port: number;
      urls: string[];
      accessToken?: string;
    },
    from: string,
  ) => void | Promise<void>;
  /**
   * Fired once when a paired device's socket is newly mapped (or remapped to a
   * different conn id). Used to replay notes/secrets/vault catch-up.
   */
  onPeerOnline?: (deviceId: string) => void | Promise<void>;
  /** Inbound or outbound chunked transfer progress (0–100). */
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
  /** Worker / relay rejected a frame (e.g. too large). */
  onRelayError?: (error: string) => void;
  /** Latest app-level RTT sample for one peer. */
  onRtt?: (deviceId: string, rttMs: number) => void;
  /** Latest phone battery reading for one peer. */
  onDeviceStatus?: (
    deviceId: string,
    status: { batteryPercent: number; charging: boolean; ts: number },
  ) => void;
  /** Latest phone now-playing metadata for one peer. */
  onMediaState?: (deviceId: string, state: MediaStateFields) => void;
  /** Latest phone torch / DND / ringer / volume / brightness snapshot. */
  onPhoneQuickState?: (deviceId: string, state: PhoneQuickStateFields) => void;
  onLog: (line: string) => void;
};

export type DeviceStatusReading = {
  batteryPercent: number;
  charging: boolean;
  ts: number;
};

export class SyncSession {
  readonly local: DeviceKeys;
  readonly loop = new LoopGuard();
  /** Active peer — clipboard/files/find/keyboard/commands target this device. */
  peer: PeerPublicKeys | null = null;
  private handlers: SessionHandlers;
  private identityMeta: { name: string; type: DeviceType };
  /** Every paired device, keyed by device id. */
  private peerMap = new Map<string, PeerPublicKeys>();
  private activePeerId: string | null = null;
  /**
   * deviceId → local socket id. The WS hub addresses sockets, the session
   * addresses devices, so outbound frames need this translation; without it
   * `ws_send` would always hit the most recently connected socket instead of
   * the device the user selected.
   */
  private connByDevice = new Map<string, number>();
  /** Last measured application RTT per peer, in ms. */
  private rttByDevice = new Map<string, number>();
  /** Last phone battery reading per peer. */
  private deviceStatusByDevice = new Map<string, DeviceStatusReading>();
  /** Last phone now-playing reading per peer. */
  private mediaStateByDevice = new Map<string, MediaStateFields>();
  /** Last phone quick-control snapshot per peer. */
  private phoneQuickStateByDevice = new Map<string, PhoneQuickStateFields>();
  /**
   * Pair requests waiting for a decision, each tagged with the socket it
   * arrived on: the accept/reject must go back the same way.
   */
  private pendingPairs: Array<{
    request: PairRequestPayload;
    connId?: number;
  }> = [];
  /**
   * Accepted SAS pairings waiting for the phone's `pair-confirm` before
   * keys are pinned. Same conn tagging as `pendingPairs`.
   */
  private awaitingConfirm: Array<{
    request: PairRequestPayload;
    connId?: number;
  }> = [];
  /** Per-peer relay senders (one Cloudflare room each). */
  private relaySendByPeer = new Map<string, (raw: string) => void>();
  /**
   * Legacy single-room fallback used by tests / older callers: any peerId
   * routes through this function when no per-peer sender is registered.
   */
  private relaySendAny: ((raw: string) => void) | null = null;
  private assemblers = new Map<string, AssemblerEntry>();
  /** Outbound chunked transfers the UI may cancel mid-send. */
  private outboundAbort = new Set<string>();
  private outboundNames = new Map<string, string>();
  /** Latest inbound ACK for an outbound transfer. */
  private outboundAcks = new Map<
    string,
    { offset: number; flags: boolean[] | null; at: number }
  >();
  private outboundChunkCounts = new Map<string, number>();
  private filePolicy: FileTransferPolicy = { ...defaultFilePolicy };

  constructor(stored: StoredDeviceKeys, handlers: SessionHandlers) {
    this.local = toDeviceKeys(stored);
    this.handlers = handlers;
    this.identityMeta = { name: stored.name, type: "windows" };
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

  /** Replace the whole paired set; keeps the active peer when possible. */
  setPeers(peers: StoredPeer[]): void {
    this.peerMap = new Map(
      peers.map((p) => [
        p.deviceId,
        {
          deviceId: p.deviceId,
          ed25519PublicKey: p.ed25519PublicKey,
          x25519PublicKey: p.x25519PublicKey,
        },
      ]),
    );
    if (this.activePeerId && this.peerMap.has(this.activePeerId)) {
      this.peer = this.peerMap.get(this.activePeerId) ?? null;
      this.pruneConns();
      return;
    }
    const first = this.peerMap.keys().next();
    this.activePeerId = first.done ? null : first.value;
    this.peer = this.activePeerId
      ? (this.peerMap.get(this.activePeerId) ?? null)
      : null;
    this.pruneConns();
  }

  /** Drop socket mappings for devices that are no longer paired. */
  private pruneConns(): void {
    for (const deviceId of this.connByDevice.keys()) {
      if (!this.peerMap.has(deviceId)) this.connByDevice.delete(deviceId);
    }
    for (const deviceId of this.rttByDevice.keys()) {
      if (!this.peerMap.has(deviceId)) this.rttByDevice.delete(deviceId);
    }
    for (const deviceId of this.deviceStatusByDevice.keys()) {
      if (!this.peerMap.has(deviceId))
        this.deviceStatusByDevice.delete(deviceId);
    }
  }

  /** Upsert one pairing. `active` makes it the send target. */
  addPeer(peer: StoredPeer, active = false): void {
    this.peerMap.set(peer.deviceId, {
      deviceId: peer.deviceId,
      ed25519PublicKey: peer.ed25519PublicKey,
      x25519PublicKey: peer.x25519PublicKey,
    });
    if (active) this.setActivePeer(peer.deviceId);
  }

  setActivePeer(deviceId: string | null): void {
    if (deviceId && !this.peerMap.has(deviceId)) return;
    this.activePeerId = deviceId;
    this.peer = deviceId ? (this.peerMap.get(deviceId) ?? null) : null;
  }

  get activeDeviceId(): string | null {
    return this.activePeerId;
  }

  get peerIds(): string[] {
    return [...this.peerMap.keys()];
  }

  removePeer(deviceId: string): void {
    this.peerMap.delete(deviceId);
    this.connByDevice.delete(deviceId);
    this.rttByDevice.delete(deviceId);
    this.deviceStatusByDevice.delete(deviceId);
    if (this.activePeerId === deviceId) {
      const next = this.peerMap.keys().next();
      this.activePeerId = next.done ? null : next.value;
      this.peer = this.activePeerId
        ? (this.peerMap.get(this.activePeerId) ?? null)
        : null;
    }
  }

  setPeer(peer: StoredPeer): void {
    this.addPeer(peer, true);
  }

  clearPeer(): void {
    this.peerMap.clear();
    this.connByDevice.clear();
    this.rttByDevice.clear();
    this.deviceStatusByDevice.clear();
    this.activePeerId = null;
    this.peer = null;
    this.pendingPairs = [];
    this.awaitingConfirm = [];
  }

  /** Socket id a device was last heard on, for targeted sends / cleanup. */
  connIdFor(deviceId: string): number | undefined {
    return this.connByDevice.get(deviceId);
  }

  /** Forget every mapping that pointed at a socket the hub just dropped. */
  forgetConn(connId: number): void {
    for (const [deviceId, id] of this.connByDevice) {
      if (id === connId) {
        this.connByDevice.delete(deviceId);
        this.rttByDevice.delete(deviceId);
        this.deviceStatusByDevice.delete(deviceId);
        this.mediaStateByDevice.delete(deviceId);
        this.phoneQuickStateByDevice.delete(deviceId);
      }
    }
  }

  /** Last known RTT for one peer (application ping/pong), if measured. */
  rttFor(deviceId: string): number | undefined {
    return this.rttByDevice.get(deviceId);
  }

  /** Last known RTT for the active peer. */
  activeRtt(): number | undefined {
    if (!this.activePeerId) return undefined;
    return this.rttByDevice.get(this.activePeerId);
  }

  /** Last known battery reading for one peer, if fresh. */
  deviceStatusFor(deviceId: string): DeviceStatusReading | undefined {
    const reading = this.deviceStatusByDevice.get(deviceId);
    if (!reading) return undefined;
    if (!isFreshDeviceStatus(reading.ts)) {
      this.deviceStatusByDevice.delete(deviceId);
      return undefined;
    }
    return reading;
  }

  /** Last known battery reading for the active peer. */
  activeDeviceStatus(): DeviceStatusReading | undefined {
    if (!this.activePeerId) return undefined;
    return this.deviceStatusFor(this.activePeerId);
  }

  /** Last known now-playing reading for one peer, if fresh. */
  mediaStateFor(deviceId: string): MediaStateFields | undefined {
    const reading = this.mediaStateByDevice.get(deviceId);
    if (!reading) return undefined;
    if (!isFreshMediaState(reading.ts)) {
      this.mediaStateByDevice.delete(deviceId);
      return undefined;
    }
    return reading;
  }

  /** Last known now-playing reading for the active peer. */
  activeMediaState(): MediaStateFields | undefined {
    if (!this.activePeerId) return undefined;
    return this.mediaStateFor(this.activePeerId);
  }

  /** Last known phone quick-control snapshot for one peer, if fresh. */
  phoneQuickStateFor(deviceId: string): PhoneQuickStateFields | undefined {
    const reading = this.phoneQuickStateByDevice.get(deviceId);
    if (!reading) return undefined;
    if (!isFreshPhoneQuickState(reading.ts)) {
      this.phoneQuickStateByDevice.delete(deviceId);
      return undefined;
    }
    return reading;
  }

  /** Last known phone quick-control snapshot for the active peer. */
  activePhoneQuickState(): PhoneQuickStateFields | undefined {
    if (!this.activePeerId) return undefined;
    return this.phoneQuickStateFor(this.activePeerId);
  }

  /**
   * Relay fallback used when the LAN socket cannot carry the frame.
   * One sender covers every peer id (tests / single-room callers).
   */
  setRelaySender(send: ((raw: string) => void) | null): void {
    this.relaySendAny = send;
  }

  /**
   * One Cloudflare room per paired device. Preferred over {@link setRelaySender}.
   */
  setRelaySenders(
    senders: ReadonlyMap<string, (raw: string) => void> | null,
  ): void {
    this.relaySendByPeer = senders
      ? new Map<string, (raw: string) => void>(senders)
      : new Map<string, (raw: string) => void>();
  }

  /** Surface a worker `{ error }` so in-flight sends can fail visibly. */
  reportRelayError(error: string): void {
    this.handlers.onRelayError?.(error);
    this.handlers.onLog(`relay: ${error}`);
  }

  async handleIncomingRaw(raw: string, connId?: number): Promise<void> {
    // Relay control messages are not sealed frames.
    try {
      const parsed = JSON.parse(raw) as { error?: string; ok?: string };
      if (
        typeof parsed.error === "string" &&
        Object.keys(parsed).length === 1
      ) {
        this.reportRelayError(parsed.error);
        return;
      }
      if (parsed.ok === "hello") return;
    } catch {
      /* sealed / pair JSON */
    }

    const handshake = parsePairHandshake(raw);
    if (handshake) {
      if (handshake.kind === "involvex-sync-pair-request") {
        const deviceId = handshake.device.deviceId;
        const existing = this.pendingPairs.find(
          (p) => p.request.device.deviceId === deviceId,
        );
        if (!existing) {
          this.pendingPairs.push({ request: handshake, connId });
        }
        if (connId !== undefined) {
          this.connByDevice.set(deviceId, connId);
        }
        await this.handlers.onPairRequest?.(handshake);
        return;
      }
      if (handshake.kind === "involvex-sync-pair-confirm") {
        const deviceId = handshake.deviceId;
        const waiting = this.awaitingConfirm.find(
          (p) => p.request.device.deviceId === deviceId,
        );
        if (!waiting) {
          this.handlers.onLog(
            `drop: pair-confirm from unknown pending ${deviceId}`,
          );
          return;
        }
        if (connId !== undefined) {
          this.connByDevice.set(deviceId, connId);
        }
        this.awaitingConfirm = this.awaitingConfirm.filter(
          (p) => p.request.device.deviceId !== deviceId,
        );
        await this.handlers.onPairConfirm?.(handshake);
        return;
      }
      return;
    }

    if (!this.peer) {
      this.handlers.onLog("drop: no peer paired");
      return;
    }
    const frame = parseFrame(raw);
    if (!frame) {
      this.handlers.onLog("drop: invalid frame json");
      return;
    }
    // The outer envelope carries the sender in the clear, so with several
    // paired devices the right key is picked instead of guessing.
    const peer = this.peerMap.get(frame.from);
    if (!peer) {
      this.handlers.onLog(`drop: unknown sender ${frame.from}`);
      return;
    }
    const result = decryptFrame(frame, this.local, peer);
    if (!result.ok) {
      this.handlers.onLog(`drop: ${result.error}`);
      return;
    }
    // Remember which socket this device is on so replies go back to it.
    // A new or remapped conn id means the peer just became reachable.
    if (connId !== undefined) {
      const prev = this.connByDevice.get(frame.from);
      this.connByDevice.set(frame.from, connId);
      if (prev !== connId) {
        void this.handlers.onPeerOnline?.(frame.from);
      }
    }
    // Optional target field: reject frames aimed at another device of ours.
    if (result.body.to && result.body.to !== this.local.deviceId) {
      this.handlers.onLog(
        `drop: addressed to ${result.body.to}, not ${this.local.deviceId}`,
      );
      return;
    }
    await this.dispatch(result.body, connId);
  }

  /**
   * LAN first, relay second. The relay owns the same encrypted frame, so no
   * payload is special-cased: clipboard, files, notes, keyboard, links and
   * commands all travel either way.
   */
  private async sendRaw(raw: string, connId?: number): Promise<void> {
    const peerId = this.peer?.deviceId;
    // Prefer the exact socket the active peer is on: `ws_send` alone would
    // deliver to the most recently connected device, not the selected one.
    const target =
      connId ?? (peerId ? this.connByDevice.get(peerId) : undefined);
    if (target !== undefined) {
      try {
        await invoke("ws_send_to", { connId: target, message: raw });
        return;
      } catch (e) {
        // The socket died (reconnect in progress) — forget it, use the relay.
        if (peerId) this.connByDevice.delete(peerId);
        if (!peerId) throw e instanceof Error ? e : new Error(String(e));
        return this.sendViaRelay(peerId, raw, e);
      }
    }

    // No mapping for the active peer. `ws_send` is only safe while a single
    // device is paired; with several it could reach the wrong socket, so go
    // straight to the relay, which is addressed per peer.
    if (this.peerMap.size > 1) {
      if (!peerId) {
        throw new Error(
          "active device socket unknown (several devices paired)",
        );
      }
      return this.sendViaRelay(
        peerId,
        raw,
        "active device socket unknown (several devices paired)",
      );
    }

    try {
      await invoke("ws_send", { message: raw });
      return;
    } catch (e) {
      if (!peerId) throw e instanceof Error ? e : new Error(String(e));
      return this.sendViaRelay(peerId, raw, e);
    }
  }

  private relaySenderFor(peerId: string): ((raw: string) => void) | null {
    return this.relaySendByPeer.get(peerId) ?? this.relaySendAny;
  }

  private sendViaRelay(
    peerId: string,
    raw: string,
    lanError: unknown,
  ): Promise<void> {
    const reason =
      lanError instanceof Error ? lanError : new Error(String(lanError));
    const send = this.relaySenderFor(peerId);
    if (!send) return Promise.reject(reason);
    this.handlers.onLog(
      `relay: LAN send failed (${String(lanError)}), using relay for ${peerId}`,
    );
    try {
      send(raw);
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e instanceof Error ? e : new Error(String(e)));
    }
  }

  /**
   * Send pair-accept on the request's socket.
   * When `awaitConfirm` is true (new SAS pairing), keep the request queued
   * until `pair-confirm` arrives — do not pin keys yet.
   * Reconnect with unchanged keys uses `awaitConfirm: false`.
   */
  async acceptPair(
    request: PairRequestPayload,
    host?: string,
    port?: number,
    opts?: { awaitConfirm?: boolean },
  ): Promise<void> {
    const accept = buildPairAccept(
      this.local,
      this.identityMeta.name,
      this.identityMeta.type,
      host,
      port,
    );
    const deviceId = request.device.deviceId;
    const pending = this.pendingPairs.find(
      (p) => p.request.device.deviceId === deviceId,
    );
    await this.sendRaw(JSON.stringify(accept), pending?.connId);
    this.pendingPairs = this.pendingPairs.filter(
      (p) => p.request.device.deviceId !== deviceId,
    );
    if (opts?.awaitConfirm) {
      const existing = this.awaitingConfirm.find(
        (p) => p.request.device.deviceId === deviceId,
      );
      if (!existing) {
        this.awaitingConfirm.push({
          request,
          connId: pending?.connId,
        });
      }
    } else {
      this.awaitingConfirm = this.awaitingConfirm.filter(
        (p) => p.request.device.deviceId !== deviceId,
      );
    }
  }

  async rejectPair(
    request: PairRequestPayload,
    reason?: string,
  ): Promise<void> {
    const deviceId = request.device.deviceId;
    const pending =
      this.pendingPairs.find((p) => p.request.device.deviceId === deviceId) ??
      this.awaitingConfirm.find((p) => p.request.device.deviceId === deviceId);
    const reject = buildPairReject(deviceId, reason);
    try {
      await this.sendRaw(JSON.stringify(reject), pending?.connId);
    } catch {
      /* peer may already be gone */
    }
    this.pendingPairs = this.pendingPairs.filter(
      (p) => p.request.device.deviceId !== deviceId,
    );
    this.awaitingConfirm = this.awaitingConfirm.filter(
      (p) => p.request.device.deviceId !== deviceId,
    );
  }

  /** Drop a pending SAS accept without sending reject (timeout / cancel). */
  clearAwaitingConfirm(deviceId: string): void {
    this.awaitingConfirm = this.awaitingConfirm.filter(
      (p) => p.request.device.deviceId !== deviceId,
    );
  }

  private async dispatch(body: MessageBody, connId?: number): Promise<void> {
    const { payload } = body;
    if (
      (payload.type === "terminal_open" ||
        payload.type === "terminal_data" ||
        payload.type === "terminal_resize" ||
        payload.type === "terminal_close") &&
      connId === undefined
    ) {
      this.handlers.onLog("drop: terminal requires LAN");
      return;
    }
    switch (payload.type) {
      case "share_url":
      case "termux_open_url": {
        const url = parseAllowedUrl(payload.url);
        if (!url) {
          this.handlers.onLog("drop: url not allowed");
          return;
        }
        const opened =
          payload.type === "share_url"
            ? applyShareTimestamp(url, payload.timestampSeconds)
            : url;
        await this.handlers.onShareUrl(opened, body.from);
        break;
      }
      case "clipboard_update":
      case "termux_clipboard_set": {
        this.loop.remember(payload.text, body.from);
        await this.handlers.onClipboard(payload.text, body.from);
        break;
      }
      case "file_transfer": {
        const inboundPurpose = normalizeFileTransferPurpose(payload.purpose);
        const maxBytes =
          inboundPurpose === "clipboard"
            ? MAX_CLIPBOARD_IMAGE_BYTES
            : inboundPurpose === "photo_thumb"
              ? MAX_PHOTO_THUMB_BYTES
              : MAX_FILE_TRANSFER_BYTES;
        if (typeof payload.size === "number" && payload.size > maxBytes) {
          this.handlers.onLog(
            `drop: file_transfer size ${payload.size} > ${maxBytes}`,
          );
          break;
        }
        // Base64 expands ~4/3; reject oversized wire payloads before decode.
        if (payload.dataBase64.length > Math.ceil((maxBytes * 4) / 3) + 64) {
          this.handlers.onLog("drop: file_transfer payload too large");
          break;
        }
        let decoded: Uint8Array;
        try {
          decoded = fromBase64(payload.dataBase64);
        } catch (e) {
          this.handlers.onLog(`drop: file_transfer base64: ${String(e)}`);
          break;
        }
        if (decoded.byteLength > maxBytes) {
          this.handlers.onLog(
            `drop: file_transfer decoded ${decoded.byteLength} > ${maxBytes}`,
          );
          break;
        }
        if (payload.purpose === "clipboard") {
          const hash = payload.hash ?? hashBytes(decoded);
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
            purpose: inboundPurpose,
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
            void this.sendFileAck(existing, body.from);
            break;
          }
          if (existing) this.assemblers.delete(payload.transferId);
          while (this.assemblers.size >= MAX_ASSEMBLERS) {
            const oldest = this.oldestAssemblerId();
            if (!oldest) break;
            this.handlers.onLog(
              `file offer drop oldest transfer ${oldest} (cap ${MAX_ASSEMBLERS})`,
            );
            this.assemblers.delete(oldest);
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
          void this.sendFileAck(entry, body.from);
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
          }
          this.handlers.onTransferProgress?.({
            transferId: payload.transferId,
            name: entry.assembler.name,
            percent,
            direction: "in",
          });
          if (
            entry.chunksSinceAck >= FILE_ACK_EVERY_CHUNKS ||
            entry.assembler.isComplete()
          ) {
            entry.chunksSinceAck = 0;
            void this.sendFileAck(entry, body.from);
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
      case "notification_mirror": {
        await this.handlers.onNotificationMirror?.(
          {
            title: payload.title,
            body: payload.body,
            packageName: payload.packageName,
            when: payload.when,
            notificationKey: payload.notificationKey,
            canReply: payload.canReply,
            actions: sanitizeNotificationActions(payload.actions),
          },
          body.from,
        );
        break;
      }
      case "notification_dismissed": {
        const notificationKey =
          typeof payload.notificationKey === "string"
            ? payload.notificationKey.trim()
            : "";
        if (!notificationKey) {
          this.handlers.onLog("drop: invalid notification_dismissed");
          break;
        }
        await this.handlers.onNotificationDismissed?.(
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
      case "notification_reply":
        this.handlers.onLog("drop: notification_reply is phone-only");
        break;
      case "notification_action":
        this.handlers.onLog("drop: notification_action is phone-only");
        break;
      case "notification_dismiss":
        this.handlers.onLog("drop: notification_dismiss is phone-only");
        break;
      case "keyboard_status": {
        await this.handlers.onKeyboardStatus?.(payload.active, payload.mode);
        break;
      }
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
      case "adb_screencap_request": {
        await this.handlers.onAdbScreencapRequest?.(
          payload.requestId,
          body.from,
        );
        break;
      }
      case "screen_stream": {
        await this.handlers.onScreenStream?.(
          {
            listening: payload.listening,
            port: payload.port,
            urls: payload.urls,
            ...(payload.accessToken
              ? { accessToken: payload.accessToken }
              : {}),
          },
          body.from,
        );
        break;
      }
      case "ping": {
        this.handlers.onLog("recv ping");
        const peer = this.peerMap.get(body.from);
        if (peer) {
          void this.sendEncryptedTo(
            body.from,
            peer,
            createMessageBody(
              this.local.deviceId,
              { type: "pong", ts: payload.ts },
              body.from,
            ),
          );
        }
        break;
      }
      case "pong":
        // RTT is measured from a desktop-originated ping ts echoed by mobile.
        if (Number.isFinite(payload.ts)) {
          const rtt = Math.max(0, Date.now() - payload.ts);
          this.rttByDevice.set(body.from, rtt);
          this.handlers.onRtt?.(body.from, rtt);
        }
        this.handlers.onLog("recv pong");
        break;
      case "pair_ack":
        this.handlers.onLog(`recv ${payload.type}`);
        break;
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
      case "speak_text":
        this.handlers.onLog("drop: speak_text is phone-only");
        break;
      case "device_status": {
        if (!isFreshDeviceStatus(payload.ts)) {
          this.handlers.onLog("drop: stale device_status");
          break;
        }
        const batteryPercent = clampBatteryPercent(payload.batteryPercent);
        if (batteryPercent == null) {
          this.handlers.onLog("drop: invalid device_status percent");
          break;
        }
        const reading: DeviceStatusReading = {
          batteryPercent,
          charging: Boolean(payload.charging),
          ts: payload.ts,
        };
        this.deviceStatusByDevice.set(body.from, reading);
        this.handlers.onDeviceStatus?.(body.from, reading);
        break;
      }
      case "media_state": {
        const clean = sanitizeMediaState(payload);
        if (!clean || !isFreshMediaState(clean.ts)) {
          this.handlers.onLog("drop: stale or invalid media_state");
          break;
        }
        this.mediaStateByDevice.set(body.from, clean);
        this.handlers.onMediaState?.(body.from, clean);
        break;
      }
      case "media_control":
        this.handlers.onLog("drop: media_control is phone-only");
        break;
      case "phone_quick_state": {
        const clean = sanitizePhoneQuickState(payload);
        if (!clean || !isFreshPhoneQuickState(clean.ts)) {
          this.handlers.onLog("drop: stale or invalid phone_quick_state");
          break;
        }
        this.phoneQuickStateByDevice.set(body.from, clean);
        this.handlers.onPhoneQuickState?.(body.from, clean);
        break;
      }
      case "phone_control":
        this.handlers.onLog("drop: phone_control is phone-only");
        break;
      case "photo_list": {
        const clean = sanitizePhotoList(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid photo_list");
          break;
        }
        await this.handlers.onPhotoList?.(clean, body.from);
        break;
      }
      case "photo_status": {
        const clean = sanitizePhotoStatus(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid photo_status");
          break;
        }
        await this.handlers.onPhotoStatus?.(clean, body.from);
        break;
      }
      case "folder_sync_status": {
        const clean = sanitizeFolderSyncStatus(payload);
        if (!clean || !isFreshFolderSyncStatus(clean.ts)) {
          this.handlers.onLog("drop: stale or invalid folder_sync_status");
          break;
        }
        await this.handlers.onFolderSyncStatus?.(clean, body.from);
        break;
      }
      case "photo_list_request":
      case "photo_fetch":
      case "location_request":
      case "camera_capture":
        this.handlers.onLog(`drop: ${payload.type} is phone-only`);
        break;
      case "location_share": {
        const clean = sanitizeLocationShare(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid location_share");
          break;
        }
        await this.handlers.onLocationShare?.(clean, body.from);
        break;
      }
      case "location_status": {
        const clean = sanitizeLocationStatus(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid location_status");
          break;
        }
        await this.handlers.onLocationStatus?.(clean, body.from);
        break;
      }
      case "camera_status": {
        const clean = sanitizeCameraStatus(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid camera_status");
          break;
        }
        await this.handlers.onCameraStatus?.(clean, body.from);
        break;
      }
      case "message_thread": {
        const clean = sanitizeMessageThread(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid message_thread");
          break;
        }
        await this.handlers.onMessageThread?.(clean, body.from);
        break;
      }
      case "message_incoming": {
        const clean = sanitizeMessageIncoming(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid message_incoming");
          break;
        }
        await this.handlers.onMessageIncoming?.(clean, body.from);
        break;
      }
      case "message_status": {
        const clean = sanitizeMessageStatus(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid message_status");
          break;
        }
        await this.handlers.onMessageStatus?.(clean, body.from);
        break;
      }
      case "message_send_result": {
        const clean = sanitizeMessageSendResult(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid message_send_result");
          break;
        }
        await this.handlers.onMessageSendResult?.(clean, body.from);
        break;
      }
      case "message_thread_request":
      case "message_list_request":
      case "message_send":
      case "message_mms_fetch":
        this.handlers.onLog(`drop: ${payload.type} is phone-only`);
        break;
      case "call_state": {
        const clean = sanitizeCallState(payload);
        if (!clean || !isFreshCallState(clean.ts)) {
          this.handlers.onLog("drop: stale or invalid call_state");
          break;
        }
        await this.handlers.onCallState?.(clean, body.from);
        break;
      }
      case "call_status": {
        const clean = sanitizeCallStatus(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid call_status");
          break;
        }
        await this.handlers.onCallStatus?.(clean, body.from);
        break;
      }
      case "call_history": {
        const clean = sanitizeCallHistory(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid call_history");
          break;
        }
        await this.handlers.onCallHistory?.(clean, body.from);
        break;
      }
      case "call_dial_result": {
        const clean = sanitizeCallDialResult(payload);
        if (!clean) {
          this.handlers.onLog("drop: invalid call_dial_result");
          break;
        }
        await this.handlers.onCallDialResult?.(clean, body.from);
        break;
      }
      case "call_history_request":
      case "call_dial":
        this.handlers.onLog(`drop: ${payload.type} is phone-only`);
        break;
      case "terminal_open":
      case "terminal_resize":
        this.handlers.onLog(`drop: ${payload.type} is phone-only`);
        break;
      case "terminal_data": {
        await this.handlers.onTerminalData?.(
          { sessionId: payload.sessionId, data: payload.data },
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
      default:
        this.handlers.onLog("drop: unknown payload");
    }
  }

  private async sendBody(body: MessageBody): Promise<void> {
    if (!this.peer) throw new Error("no peer paired");
    const frame = encryptFrame(body, this.local, this.peer);
    await this.sendRaw(serializeFrame(frame));
  }

  /**
   * Seal + deliver one frame to a specific paired device. Prefers that
   * device's LAN socket; falls back to that peer's relay room when registered.
   */
  private async sendEncryptedTo(
    peerId: string,
    peer: PeerPublicKeys,
    body: MessageBody,
  ): Promise<void> {
    const raw = serializeFrame(encryptFrame(body, this.local, peer));
    const connId = this.connByDevice.get(peerId);
    if (connId !== undefined) {
      try {
        await invoke("ws_send_to", { connId, message: raw });
        return;
      } catch (e) {
        this.connByDevice.delete(peerId);
        return this.sendViaRelay(peerId, raw, e);
      }
    }
    return this.sendViaRelay(
      peerId,
      raw,
      `shared fan-out: ${peerId} socket unknown`,
    );
  }

  /**
   * Notes / secrets / vault key are shared state: every paired host that
   * is reachable gets its own sealed copy (matches mobile fan-out).
   */
  private async fanOutShared(
    build: (peerId: string) => MessageBody | null,
  ): Promise<void> {
    if (this.peerMap.size === 0) throw new Error("no peer paired");
    let sent = 0;
    let lastError: unknown;
    for (const [peerId, peer] of this.peerMap) {
      const body = build(peerId);
      if (!body) continue;
      try {
        await this.sendEncryptedTo(peerId, peer, body);
        sent += 1;
      } catch (e) {
        lastError = e;
        this.handlers.onLog(
          `fan-out skip ${peerId}: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }
    if (sent === 0) {
      throw lastError instanceof Error
        ? lastError
        : new Error("no host connected");
    }
  }

  async sendShareUrl(
    urlInput: string,
    timestampSeconds?: number,
  ): Promise<void> {
    const body = shareUrlBody(
      this.local.deviceId,
      urlInput,
      this.peer?.deviceId,
      timestampSeconds,
    );
    if (!body) throw new Error("url not allowed");
    await this.sendBody(body);
  }

  async sendClipboard(text: string, opts?: { force?: boolean }): Promise<void> {
    if (!this.peer) throw new Error("no peer paired");
    await this.sendClipboardTo(this.peer.deviceId, text, opts);
  }

  /** Seal a clipboard update for one paired device (rule routing). */
  async sendClipboardTo(
    peerId: string,
    text: string,
    opts?: { force?: boolean },
  ): Promise<void> {
    const peer = this.peerMap.get(peerId);
    if (!peer) throw new Error(`host ${peerId} not paired`);
    // Auto-sync uses the loop guard; explicit Send/resend passes force so a
    // bounced clip is not silently dropped within the 5s echo window.
    if (
      !opts?.force &&
      this.loop.shouldSkipOutbound(text, this.local.deviceId)
    ) {
      this.handlers.onLog("skip clipboard echo");
      return;
    }
    const body = clipboardUpdateBody(this.local.deviceId, text, peerId);
    // Keep the active-peer fallback (`ws_send` when only one device is paired).
    if (this.peer?.deviceId === peerId) {
      await this.sendBody(body);
      return;
    }
    await this.sendEncryptedTo(peerId, peer, body);
  }

  async sendClipboardImage(
    file: {
      name: string;
      mimeType: string;
      data: Uint8Array;
    },
    opts?: { force?: boolean; toPeerId?: string },
  ): Promise<void> {
    const targetId = opts?.toPeerId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    assertClipboardImageSize(file.data.byteLength);
    const hash = hashBytes(file.data);
    if (
      !opts?.force &&
      this.loop.shouldSkipOutboundHash(hash, this.local.deviceId)
    ) {
      this.handlers.onLog("skip clipboard image echo");
      return;
    }
    await this.sendFile({
      ...file,
      purpose: "clipboard",
      hash,
      toPeerId: targetId,
    });
  }

  async sendFile(file: {
    name: string;
    mimeType: string;
    data: Uint8Array;
    purpose?: FileTransferPurpose;
    hash?: string;
    relativePath?: string;
    /** Two-way folder-sync declaration; forces LAN-only transport. */
    folderSyncMode?: FolderSyncMode;
    syncBaseHash?: string;
    mtimeMs?: number;
    /** When set, deliver to this paired device instead of the active peer. */
    toPeerId?: string;
  }): Promise<void> {
    const targetId = file.toPeerId ?? this.peer?.deviceId;
    const target = targetId ? this.peerMap.get(targetId) : undefined;
    if (!targetId || !target) throw new Error("no peer paired");
    const purpose = normalizeFileTransferPurpose(file.purpose);
    assertPurposeSize(purpose, file.data.byteLength);
    const hash = file.hash ?? hashBytes(file.data);
    const relativePath =
      purpose === "clipboard" ? undefined : file.relativePath;
    const syncTwoWay = file.folderSyncMode === "two-way";
    // Two-way folder-sync bytes never cross the relay (strict LAN-first).
    const lanOnly =
      syncTwoWay ||
      (filePurposeUsesLanOnly(purpose) && this.filePolicy.lanOnly);
    if (lanOnly && !this.peerOnLan(targetId)) {
      throw new Error("LAN only for files");
    }
    if (file.data.byteLength <= FILE_CHUNK_BYTES) {
      await this.sendFileFrame(
        targetId,
        target,
        fileTransferBody(
          this.local.deviceId,
          {
            name: file.name,
            mimeType: file.mimeType,
            dataBase64: toBase64(file.data),
            size: file.data.byteLength,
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
        `sent ${purpose === "clipboard" ? "clipboard image" : "file"} ${file.name} (${file.data.byteLength} B)`,
      );
      return;
    }
    const transferId = bytesToHex(randomBytes(8));
    const totalChunks = chunkCountForSize(file.data.byteLength);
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
          await this.sendFileFrame(
            targetId,
            target,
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
          if (resume) {
            await this.waitForFilePeer(targetId, lanOnly, deadline);
          }
          const offerOffset = resume
            ? (this.outboundAcks.get(transferId)?.offset ?? 0)
            : 0;
          await this.sendFileFrame(
            targetId,
            target,
            fileOfferBody(
              this.local.deviceId,
              {
                transferId,
                name: file.name,
                mimeType: file.mimeType,
                size: file.data.byteLength,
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
              await this.sendFileFrame(
                targetId,
                target,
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
            const slice = file.data.subarray(
              start,
              Math.min(start + FILE_CHUNK_BYTES, file.data.byteLength),
            );
            await this.sendFileFrame(
              targetId,
              target,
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
            }
            this.handlers.onTransferProgress?.({
              transferId,
              name: file.name,
              percent,
              direction: "out",
            });
            if (sent % 4 === 0) await sleep(0);
            if (!this.peerOnLan(targetId)) {
              const delay = relayChunkDelayMs(
                slice.byteLength,
                this.filePolicy.relayBytesPerSec,
              );
              if (delay > 0) await sleep(delay);
            }
          }
          await this.sendFileFrame(
            targetId,
            target,
            fileDoneBody(
              this.local.deviceId,
              { transferId, sha256: hash },
              targetId,
            ),
            lanOnly,
          );
          this.handlers.onLog(
            `sent ${purpose === "clipboard" ? "clipboard image" : "file"} ${file.name} (${file.data.byteLength} B, ${totalChunks} chunks)`,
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

  async sendKeyboardText(text: string): Promise<void> {
    const body = keyboardTextBody(
      this.local.deviceId,
      text,
      this.peer?.deviceId,
    );
    if (!body) throw new Error("empty text");
    await this.sendBody(body);
  }

  async sendKeyboardKey(key: KeyboardKeyId): Promise<void> {
    const body = keyboardKeyBody(this.local.deviceId, key, this.peer?.deviceId);
    if (!body) throw new Error("bad key");
    await this.sendBody(body);
  }

  async sendFindPhone(durationMs = 30_000): Promise<void> {
    await this.sendBody(
      findPhoneBody(this.local.deviceId, durationMs, this.peer?.deviceId),
    );
  }

  async sendSpeakText(text: string): Promise<void> {
    const body = speakTextBody(this.local.deviceId, text, this.peer?.deviceId);
    if (!body) throw new Error("empty speak text");
    await this.sendBody(body);
  }

  async sendMediaControl(action: MediaControlAction): Promise<void> {
    if (!isMediaControlAction(action)) throw new Error("bad media action");
    const body = mediaControlBody(
      this.local.deviceId,
      action,
      this.peer?.deviceId,
    );
    if (!body) throw new Error("bad media action");
    await this.sendBody(body);
  }

  async sendPhoneControl(
    action: PhoneControlAction,
    percent?: number,
  ): Promise<void> {
    if (!isPhoneControlAction(action)) throw new Error("bad phone action");
    const body = phoneControlBody(
      this.local.deviceId,
      action,
      percent,
      this.peer?.deviceId,
    );
    if (!body) throw new Error("bad phone action");
    await this.sendBody(body);
  }

  /** Reply to a mirrored phone notification on the originating device. */
  async sendNotificationReply(
    reply: {
      notificationKey: string;
      text: string;
      packageName?: string;
    },
    toDeviceId?: string,
  ): Promise<void> {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    const peer = this.peerMap.get(targetId);
    if (!peer) throw new Error("unknown peer");
    const body = notificationReplyBody(this.local.deviceId, reply, targetId);
    if (!body) throw new Error("empty notification reply");
    await this.sendEncryptedTo(targetId, peer, body);
  }

  /** Fire a mirrored notification action on the originating phone. */
  async sendNotificationAction(
    action: {
      notificationKey: string;
      actionIndex: number;
      label: string;
      packageName?: string;
    },
    toDeviceId?: string,
  ): Promise<void> {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    const peer = this.peerMap.get(targetId);
    if (!peer) throw new Error("unknown peer");
    const body = notificationActionBody(this.local.deviceId, action, targetId);
    if (!body) throw new Error("empty notification action");
    await this.sendEncryptedTo(targetId, peer, body);
  }

  /** Cancel a mirrored notification on the originating phone. */
  async sendNotificationDismiss(
    dismiss: {
      notificationKey: string;
      packageName?: string;
    },
    toDeviceId?: string,
  ): Promise<void> {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    const peer = this.peerMap.get(targetId);
    if (!peer) throw new Error("unknown peer");
    const body = notificationDismissBody(
      this.local.deviceId,
      dismiss,
      targetId,
    );
    if (!body) throw new Error("empty notification dismiss");
    await this.sendEncryptedTo(targetId, peer, body);
  }

  async sendLocationRequest(
    request: { requestId: string },
    toDeviceId?: string,
  ): Promise<void> {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    const peer = this.peerMap.get(targetId);
    if (!peer) throw new Error("unknown peer");
    const body = locationRequestBody(this.local.deviceId, request, targetId);
    if (!body) throw new Error("invalid location request");
    await this.sendEncryptedTo(targetId, peer, body);
  }

  async sendCameraCapture(
    request: { requestId: string },
    toDeviceId?: string,
  ): Promise<void> {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    const peer = this.peerMap.get(targetId);
    if (!peer) throw new Error("unknown peer");
    const body = cameraCaptureBody(this.local.deviceId, request, targetId);
    if (!body) throw new Error("invalid camera capture");
    await this.sendEncryptedTo(targetId, peer, body);
  }

  async sendPhotoListRequest(
    request: {
      requestId: string;
      albumId?: string;
      offset?: number;
      limit?: number;
      sinceMs?: number;
    },
    toDeviceId?: string,
  ): Promise<void> {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    const peer = this.peerMap.get(targetId);
    if (!peer) throw new Error("unknown peer");
    const body = photoListRequestBody(this.local.deviceId, request, targetId);
    if (!body) throw new Error("invalid photo list request");
    await this.sendEncryptedTo(targetId, peer, body);
  }

  async sendMessageThreadRequest(
    request: { requestId: string; offset?: number; limit?: number },
    toDeviceId?: string,
  ): Promise<void> {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    const peer = this.peerMap.get(targetId);
    if (!peer) throw new Error("unknown peer");
    const body = messageThreadRequestBody(
      this.local.deviceId,
      request,
      targetId,
    );
    if (!body) throw new Error("invalid message thread request");
    await this.sendEncryptedTo(targetId, peer, body);
  }

  async sendMessageListRequest(
    request: {
      requestId: string;
      threadId: string;
      offset?: number;
      limit?: number;
    },
    toDeviceId?: string,
  ): Promise<void> {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    const peer = this.peerMap.get(targetId);
    if (!peer) throw new Error("unknown peer");
    const body = messageListRequestBody(this.local.deviceId, request, targetId);
    if (!body) throw new Error("invalid message list request");
    await this.sendEncryptedTo(targetId, peer, body);
  }

  async sendMessageMmsFetch(
    fetch: { requestId: string; messageId: string },
    toDeviceId?: string,
  ): Promise<void> {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    const peer = this.peerMap.get(targetId);
    if (!peer) throw new Error("unknown peer");
    const body = messageMmsFetchBody(this.local.deviceId, fetch, targetId);
    if (!body) throw new Error("invalid mms fetch");
    await this.sendEncryptedTo(targetId, peer, body);
  }

  async sendCallHistoryRequest(
    request: { requestId: string; offset?: number; limit?: number },
    toDeviceId?: string,
  ): Promise<void> {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    const peer = this.peerMap.get(targetId);
    if (!peer) throw new Error("unknown peer");
    const body = callHistoryRequestBody(this.local.deviceId, request, targetId);
    if (!body) throw new Error("invalid call history request");
    await this.sendEncryptedTo(targetId, peer, body);
  }

  async sendCallDial(
    dial: { requestId: string; number: string },
    toDeviceId?: string,
  ): Promise<void> {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    const peer = this.peerMap.get(targetId);
    if (!peer) throw new Error("unknown peer");
    const body = callDialBody(this.local.deviceId, dial, targetId);
    if (!body) throw new Error("invalid call dial");
    await this.sendEncryptedTo(targetId, peer, body);
  }

  async sendPhoneMessage(
    send: {
      requestId: string;
      address: string;
      body: string;
      threadId?: string;
    },
    toDeviceId?: string,
  ): Promise<void> {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    const peer = this.peerMap.get(targetId);
    if (!peer) throw new Error("unknown peer");
    const body = messageSendBody(this.local.deviceId, send, targetId);
    if (!body) throw new Error("invalid message send");
    await this.sendEncryptedTo(targetId, peer, body);
  }

  async sendPhotoFetch(
    fetch: { requestId: string; photoId: string; kind: PhotoFetchKind },
    toDeviceId?: string,
  ): Promise<void> {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    const peer = this.peerMap.get(targetId);
    if (!peer) throw new Error("unknown peer");
    const body = photoFetchBody(this.local.deviceId, fetch, targetId);
    if (!body) throw new Error("invalid photo fetch");
    await this.sendEncryptedTo(targetId, peer, body);
  }

  /** Folder-sync opt-in snapshot for the active peer (text-sized, no bytes). */
  async sendFolderSyncStatus(
    status: { enabled: boolean; twoWayEnabled: boolean; ts?: number },
    toDeviceId?: string,
  ): Promise<void> {
    const targetId = toDeviceId ?? this.peer?.deviceId;
    if (!targetId) throw new Error("no peer paired");
    const peer = this.peerMap.get(targetId);
    if (!peer) throw new Error("unknown peer");
    const body = folderSyncStatusBody(this.local.deviceId, {
      enabled: status.enabled,
      twoWayEnabled: status.twoWayEnabled,
      ts: status.ts ?? Date.now(),
    });
    if (!body) throw new Error("invalid folder sync status");
    await this.sendEncryptedTo(targetId, peer, body);
  }

  /** Application-level ping for RTT measurement (desktop ts echoed by phone). */
  async sendPing(): Promise<void> {
    await this.sendBody(
      createMessageBody(
        this.local.deviceId,
        { type: "ping", ts: Date.now() },
        this.peer?.deviceId,
      ),
    );
  }

  async sendAdbScreencapRequest(requestId?: string): Promise<void> {
    const id = requestId?.trim() || bytesToHex(randomBytes(8));
    const body = adbScreencapRequestBody(
      this.local.deviceId,
      id,
      this.peer?.deviceId,
    );
    if (!body) throw new Error("invalid screencap request");
    await this.sendBody(body);
  }

  async sendRemoteCommand(cmd: {
    requestId: string;
    shell: RemoteShell;
    command: string;
    timeoutMs?: number;
  }): Promise<void> {
    const body = remoteCommandBody(
      this.local.deviceId,
      cmd,
      this.peer?.deviceId,
    );
    if (!body) throw new Error("invalid remote command");
    await this.sendBody(body);
  }

  async sendRemoteCommandResult(result: RemoteCommandResult): Promise<void> {
    const body = remoteCommandResultBody(
      this.local.deviceId,
      result,
      this.peer?.deviceId,
    );
    if (!body) throw new Error("invalid remote result");
    await this.sendBody(body);
  }

  /** True when the active peer has a live LAN socket. */
  activePeerOnLan(): boolean {
    const id = this.peer?.deviceId;
    return Boolean(id && this.peerOnLan(id));
  }

  private async sendTerminalBody(body: MessageBody): Promise<void> {
    if (!this.peer) throw new Error("no peer paired");
    try {
      await this.sendFileFrame(this.peer.deviceId, this.peer, body, true);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/LAN only for files/i.test(msg)) {
        throw new Error("Terminal requires LAN", { cause: e });
      }
      throw e instanceof Error ? e : new Error(msg);
    }
  }

  async sendTerminalOpen(open: {
    sessionId: string;
    cols: number;
    rows: number;
  }): Promise<void> {
    const body = terminalOpenBody(
      this.local.deviceId,
      open,
      this.peer?.deviceId,
    );
    if (!body) throw new Error("invalid terminal open");
    await this.sendTerminalBody(body);
  }

  async sendTerminalData(data: {
    sessionId: string;
    data: string;
  }): Promise<void> {
    const body = terminalDataBody(
      this.local.deviceId,
      data,
      this.peer?.deviceId,
    );
    if (!body) throw new Error("invalid terminal data");
    await this.sendTerminalBody(body);
  }

  async sendTerminalResize(resize: {
    sessionId: string;
    cols: number;
    rows: number;
  }): Promise<void> {
    const body = terminalResizeBody(
      this.local.deviceId,
      resize,
      this.peer?.deviceId,
    );
    if (!body) throw new Error("invalid terminal resize");
    await this.sendTerminalBody(body);
  }

  async sendTerminalClose(close: {
    sessionId: string;
    reason?: string;
  }): Promise<void> {
    const body = terminalCloseBody(
      this.local.deviceId,
      close,
      this.peer?.deviceId,
    );
    if (!body) throw new Error("invalid terminal close");
    await this.sendTerminalBody(body);
  }

  abortTransfer(transferId: string, reason?: string): void {
    this.assemblers.delete(transferId);
    if (this.outboundNames.has(transferId)) {
      this.outboundAbort.add(transferId);
      return;
    }
    if (!this.peer) return;
    void this.sendBody(
      fileAbortBody(
        this.local.deviceId,
        { transferId, reason },
        this.peer.deviceId,
      ),
    );
    this.handlers.onTransferFailed?.({
      transferId,
      reason: reason ?? "aborted",
      direction: "in",
    });
  }

  /** Active inbound assemblers (for UI cancel buttons). */
  inboundTransfers(): Array<{
    transferId: string;
    name: string;
    percent: number;
  }> {
    const out: Array<{ transferId: string; name: string; percent: number }> =
      [];
    for (const [transferId, entry] of this.assemblers) {
      out.push({
        transferId,
        name: entry.assembler.name,
        percent: Math.round(entry.assembler.progress * 100),
      });
    }
    return out;
  }

  /** Exposed for tests — how many chunked receives are in flight. */
  assemblerCount(): number {
    return this.assemblers.size;
  }

  private oldestAssemblerId(): string | undefined {
    let oldestId: string | undefined;
    let oldestAt = Number.POSITIVE_INFINITY;
    for (const [id, entry] of this.assemblers) {
      if (entry.lastActivity < oldestAt) {
        oldestAt = entry.lastActivity;
        oldestId = id;
      }
    }
    return oldestId;
  }

  private reapIdleAssemblers(now = Date.now()): void {
    for (const [id, entry] of this.assemblers) {
      if (now - entry.lastActivity > ASSEMBLER_IDLE_TTL_MS) {
        this.assemblers.delete(id);
        this.handlers.onLog(
          `file transfer ${id} timed out after ${ASSEMBLER_IDLE_TTL_MS / 1000}s idle`,
        );
      }
    }
  }

  private peerOnLan(peerId: string): boolean {
    if (this.connByDevice.has(peerId)) return true;
    // Single-peer sends can still use `ws_send` before the first inbound
    // frame maps a conn id. Multi-peer must not guess the newest socket.
    return this.peerMap.size === 1 && this.peerMap.has(peerId);
  }

  private peerReachable(peerId: string, lanOnly: boolean): boolean {
    if (this.peerOnLan(peerId)) return true;
    if (lanOnly) return false;
    return this.relaySenderFor(peerId) != null;
  }

  private async sendFileFrame(
    targetId: string,
    target: PeerPublicKeys,
    body: MessageBody,
    lanOnly: boolean,
  ): Promise<void> {
    if (lanOnly) {
      const connId = this.connByDevice.get(targetId);
      const raw = serializeFrame(encryptFrame(body, this.local, target));
      if (connId !== undefined) {
        try {
          await invoke("ws_send_to", { connId, message: raw });
        } catch (e) {
          this.connByDevice.delete(targetId);
          throw e instanceof Error ? e : new Error(String(e));
        }
        return;
      }
      if (this.peerMap.size === 1 && this.peerMap.has(targetId)) {
        try {
          await invoke("ws_send", { message: raw });
          return;
        } catch (e) {
          throw e instanceof Error ? e : new Error(String(e));
        }
      }
      throw new Error("LAN only for files");
    }
    if (this.peer?.deviceId === targetId) {
      await this.sendBody(body);
      return;
    }
    await this.sendEncryptedTo(targetId, target, body);
  }

  private async sendFileAck(entry: AssemblerEntry, to: string): Promise<void> {
    const peer = this.peerMap.get(to);
    if (!peer) return;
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
    try {
      await this.sendEncryptedTo(to, peer, body);
    } catch {
      /* ACK is best-effort; resume re-offers later. */
    }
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
      if (this.peerReachable(peerId, lanOnly)) return;
      await sleep(FILE_RESUME_POLL_MS);
    }
    throw new Error("transfer resume timed out");
  }

  async sendNoteUpsert(note: {
    id: string;
    title: string;
    body: string;
    updatedAt: number;
  }): Promise<void> {
    if (!noteUpsertBody(this.local.deviceId, note)) {
      throw new Error("invalid note");
    }
    await this.fanOutShared((peerId) =>
      noteUpsertBody(this.local.deviceId, note, peerId),
    );
  }

  /** Deliver one note upsert to a single paired peer (catch-up). */
  async sendNoteUpsertTo(
    peerId: string,
    note: {
      id: string;
      title: string;
      body: string;
      updatedAt: number;
    },
  ): Promise<void> {
    const peer = this.peerMap.get(peerId);
    if (!peer) throw new Error(`host ${peerId} not paired`);
    const body = noteUpsertBody(this.local.deviceId, note, peerId);
    if (!body) throw new Error("invalid note");
    await this.sendEncryptedTo(peerId, peer, body);
  }

  async sendNoteDelete(note: { id: string; updatedAt: number }): Promise<void> {
    if (!noteDeleteBody(this.local.deviceId, note)) {
      throw new Error("invalid note delete");
    }
    await this.fanOutShared((peerId) =>
      noteDeleteBody(this.local.deviceId, note, peerId),
    );
  }

  async sendNoteDeleteTo(
    peerId: string,
    note: { id: string; updatedAt: number },
  ): Promise<void> {
    const peer = this.peerMap.get(peerId);
    if (!peer) throw new Error(`host ${peerId} not paired`);
    const body = noteDeleteBody(this.local.deviceId, note, peerId);
    if (!body) throw new Error("invalid note delete");
    await this.sendEncryptedTo(peerId, peer, body);
  }

  async sendSecretUpsert(secret: {
    id: string;
    updatedAt: number;
    ciphertext: string;
    nonce: string;
    meta: SecretUpsertPayload["meta"];
  }): Promise<void> {
    if (!secretUpsertBody(this.local.deviceId, secret)) {
      throw new Error("invalid secret");
    }
    await this.fanOutShared((peerId) =>
      secretUpsertBody(this.local.deviceId, secret, peerId),
    );
  }

  async sendSecretUpsertTo(
    peerId: string,
    secret: {
      id: string;
      updatedAt: number;
      ciphertext: string;
      nonce: string;
      meta: SecretUpsertPayload["meta"];
    },
  ): Promise<void> {
    const peer = this.peerMap.get(peerId);
    if (!peer) throw new Error(`host ${peerId} not paired`);
    const body = secretUpsertBody(this.local.deviceId, secret, peerId);
    if (!body) throw new Error("invalid secret");
    await this.sendEncryptedTo(peerId, peer, body);
  }

  async sendSecretDelete(secret: {
    id: string;
    updatedAt: number;
  }): Promise<void> {
    if (!secretDeleteBody(this.local.deviceId, secret)) {
      throw new Error("invalid secret delete");
    }
    await this.fanOutShared((peerId) =>
      secretDeleteBody(this.local.deviceId, secret, peerId),
    );
  }

  async sendSecretDeleteTo(
    peerId: string,
    secret: { id: string; updatedAt: number },
  ): Promise<void> {
    const peer = this.peerMap.get(peerId);
    if (!peer) throw new Error(`host ${peerId} not paired`);
    const body = secretDeleteBody(this.local.deviceId, secret, peerId);
    if (!body) throw new Error("invalid secret delete");
    await this.sendEncryptedTo(peerId, peer, body);
  }

  async sendVaultKeyShare(keyHex: string): Promise<void> {
    if (!vaultKeyShareBody(this.local.deviceId, keyHex)) {
      throw new Error("invalid vault key");
    }
    await this.fanOutShared((peerId) =>
      vaultKeyShareBody(this.local.deviceId, keyHex, peerId),
    );
  }

  async sendVaultKeyShareTo(peerId: string, keyHex: string): Promise<void> {
    const peer = this.peerMap.get(peerId);
    if (!peer) throw new Error(`host ${peerId} not paired`);
    const body = vaultKeyShareBody(this.local.deviceId, keyHex, peerId);
    if (!body) throw new Error("invalid vault key");
    await this.sendEncryptedTo(peerId, peer, body);
  }

  async sendClipboardHistoryUpsert(entry: {
    id: string;
    text: string;
    updatedAt: number;
  }): Promise<void> {
    if (!clipboardHistoryUpsertBody(this.local.deviceId, entry)) {
      throw new Error("invalid clipboard history");
    }
    await this.fanOutShared((peerId) =>
      clipboardHistoryUpsertBody(this.local.deviceId, entry, peerId),
    );
  }

  async sendClipboardHistoryUpsertTo(
    peerId: string,
    entry: { id: string; text: string; updatedAt: number },
  ): Promise<void> {
    const peer = this.peerMap.get(peerId);
    if (!peer) throw new Error(`host ${peerId} not paired`);
    const body = clipboardHistoryUpsertBody(this.local.deviceId, entry, peerId);
    if (!body) throw new Error("invalid clipboard history");
    await this.sendEncryptedTo(peerId, peer, body);
  }

  async sendClipboardHistoryDelete(entry: {
    id: string;
    updatedAt: number;
  }): Promise<void> {
    if (!clipboardHistoryDeleteBody(this.local.deviceId, entry)) {
      throw new Error("invalid clipboard history delete");
    }
    await this.fanOutShared((peerId) =>
      clipboardHistoryDeleteBody(this.local.deviceId, entry, peerId),
    );
  }

  async sendClipboardHistoryDeleteTo(
    peerId: string,
    entry: { id: string; updatedAt: number },
  ): Promise<void> {
    const peer = this.peerMap.get(peerId);
    if (!peer) throw new Error(`host ${peerId} not paired`);
    const body = clipboardHistoryDeleteBody(this.local.deviceId, entry, peerId);
    if (!body) throw new Error("invalid clipboard history delete");
    await this.sendEncryptedTo(peerId, peer, body);
  }
}
