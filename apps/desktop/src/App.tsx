import {
  DEFAULT_PORT,
  MAX_CHUNKED_FILE_BYTES,
  MAX_NOTIFICATION_REPLY_CHARS,
  buildPairingPayload,
  deviceFingerprint,
  flattenRelativePath,
  fromBase64,
  hashBytes,
  isFreshFolderSyncStatus,
  isMediaControlAction,
  isPhoneControlAction,
  pairingQrText,
  pairingSas,
  parseAllowedUrl,
  parsePairingQr,
  phoneControlNeedsPercent,
  planFolderSyncReceive,
  resolveFolderSyncMode,
  type MediaControlAction,
  type PairRequestPayload,
  type PhoneControlAction,
  type PhoneQuickStateFields,
  type PhotoAlbumRef,
  type PhotoItemRef,
  type PhotoStatusPayload,
  locationMapUrl,
  type MessageItemRef,
  type MessageStatusPayload,
  type CallLogRef,
  type CallStatePayload,
  type CallStatusPayload,
  type SecretKind,
} from "@involvex/protocol";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { enable as enableAutostart } from "@tauri-apps/plugin-autostart";
import {
  readImage,
  readText,
  writeText,
} from "@tauri-apps/plugin-clipboard-manager";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";

/** Put a local PNG/JPEG file on the OS clipboard (Rust decodes to RGBA). */
async function clipboardSetImageFromPath(path: string): Promise<void> {
  await invoke("clipboard_set_image_from_path", { path });
}
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import QRCode from "qrcode";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import {
  compressClipboardImageBytes,
  encodeRgbaClipboardImage,
} from "./services/clipboardImage";
import {
  dropResultMessage,
  sendFilesystemDrop,
  sendTextDrop,
} from "./services/dropSend";
import {
  appendClipboardHistory,
  applyPeerHistoryDelete,
  applyPeerHistoryUpsert,
  clearClipboardHistory,
  filterClipboardHistory,
  listSharedClipboardHistory,
  loadClipboardHistory,
  removeClipboardHistory,
  setClipboardHistoryMax,
  sortClipboardHistory,
  toggleClipboardHistoryPin,
  type ClipboardHistoryEntry,
} from "./services/clipboardHistory";
import {
  buildConnectionDoctorChecks,
  doctorOverall,
} from "./services/connectionDoctor";
import { buildTimeline, filterTimeline } from "./services/timeline";
import { parseShareControlPayload } from "./services/shareControl";
import {
  type ClipboardRule,
  createClipboardRule,
  evaluateClipboardRules,
  isInvalidClipboardPattern,
  loadClipboardRules,
  saveClipboardRules,
} from "./services/clipboardRules";
import {
  type StoredDeviceKeys,
  type StoredPeer,
  clearPeers,
  ensureLocalIdentity,
  loadPeers,
  removePeer,
  savePeer,
  toDeviceKeys,
  updatePeerDisplay,
} from "./services/identity";
import {
  PEER_COLOR_IDS,
  parsePeerColor,
  peerDisplayName,
  sanitizePeerLabel,
} from "./services/peerDisplay";
import {
  removeMirroredNotification,
  upsertMirroredNotification,
  type MirroredNotificationRow,
} from "./services/mirroredNotifications";
import {
  mergeInboxThreads,
  upsertIncomingMessage,
  type InboxThread,
} from "./services/messagesInbox";
import {
  formatCallHistoryLine,
  formatCallLabel,
  replaceCallHistory,
  upsertLiveCall,
} from "./services/callsInbox";
import { extractNotificationCode } from "./services/notificationOtp";
import { enqueueOutbox, listOutbox, removeOutboxItem } from "./services/outbox";
import { RelayClient } from "./services/relay";
import { SyncSession } from "./services/session";
import {
  baselineFor,
  isSynced,
  loadLedger,
  markSynced,
  type FolderSyncLedger,
} from "./services/folderSyncLedger";
import {
  isPhotoBackedUp,
  loadPhotoBackupLedger,
  markPhotoBackedUp,
  type PhotoBackupLedger,
} from "./services/photoBackupLedger";
import {
  hasDriveFileId,
  isDriveSynced,
  loadDriveLedger,
  markDriveSynced,
  type DriveSyncLedger,
} from "./services/driveSyncLedger";
import {
  DRIVE_PAGE_SIZE_DEFAULT,
  formatDriveSize,
  formatDriveTime,
  listDriveFiles,
  normalizeDriveFolderId,
  openDriveFile,
  probeGws,
  uploadFileToDrive,
  type DriveFileEntry,
} from "./services/gwsDrive";
import {
  loadSettings,
  parseClipboardHistoryMax,
  RELAY_FILE_RATE_PRESETS,
  resolveTheme,
  saveSettings,
  type DesktopSettings,
  type ThemePreference,
} from "./services/settings";
import { applyThemePalette } from "./services/themePalettes";
import {
  describeAdbError,
  describeResolution,
  deviceLabel,
  isUsableForCapture,
  loadAdbDevices,
  resolveSerial,
  type AdbDevice,
} from "./services/adbDevices";
import {
  describeMirrorError,
  parseScrcpyExtraArgs,
  type ScrcpyStatus,
} from "./services/scrcpy";
import { checkAndInstallUpdate, formatUpdateStatus } from "./services/updater";
import {
  applyPeerNoteDelete,
  applyPeerNoteUpsert,
  clearPendingNoteOps,
  deleteLocalNote,
  loadNotes,
  loadNotesRaw,
  loadPendingNoteOps,
  upsertLocalNote,
  type SyncNote,
} from "./services/notesStore";
import {
  acceptSharedVaultKey,
  applyPeerSecretDelete,
  applyPeerSecretUpsert,
  clearPendingSecretOps,
  deleteLocalSecret,
  ensureVaultKey,
  hasVaultKey,
  isVaultUnlocked,
  loadPendingSecretOps,
  loadSecrets,
  loadSecretsRaw,
  lockVault,
  peekVaultKeyHex,
  queueVaultKeyShare,
  revealSecretValue,
  scheduleSecretClipboardClear,
  SECRET_CLIPBOARD_CLEAR_MS,
  unlockVault,
  upsertLocalSecret,
  vaultMsUntilLock,
  type StoredSecret,
} from "./services/secretsStore";
import { NotesVaultPanel } from "./components/NotesVaultPanel";
import { TerminalPanel, type TerminalSink } from "./components/TerminalPanel";
import { ToggleSwitch } from "./components/ToggleSwitch";
import "./App.css";

type SyncFileInfo = {
  path: string;
  relativeName: string;
  relativePath: string;
  size: number;
  mtimeMs: number;
};

type SyncFilePayload = {
  name: string;
  mimeType: string;
  dataBase64: string;
  size: number;
  mtimeMs: number;
  relativeName: string;
  relativePath: string;
};

type FolderSyncReady = {
  path: string;
  relativeName: string;
  relativePath: string;
  size: number;
  mtimeMs: number;
};

type LanInfo = {
  ip: string | null;
  port: number;
  status: {
    listening: boolean;
    port: number;
    peerConnected: boolean;
    peerAddr: string | null;
  };
};

type NavTab =
  | "connection"
  | "send"
  | "files"
  | "photos"
  | "messages"
  | "calls"
  | "notes"
  | "commands"
  | "terminal"
  | "keyboard"
  | "history"
  | "settings";

type Toast = {
  id: number;
  kind: "ok" | "err" | "info";
  text: string;
};

type ShellResult = {
  ok: boolean;
  exitCode?: number | null;
  stdout: string;
  stderr: string;
};

/** Read-only Drive browser state (`gws drive files list`). */
type DriveBrowser = {
  /** Trail used by the "Up" button. Last entry is the current folder. */
  crumbs: Array<{ id?: string; name: string }>;
  /** Page token of the visible page (undefined = first page). */
  token?: string;
  /** Tokens of previous pages, for "Newer". */
  tokenStack: Array<string | undefined>;
  files: DriveFileEntry[];
  /** Drive ids already uploaded by folder sync, for the "synced" marker. */
  syncedIds: Set<string>;
  nextToken?: string;
  /** True once at least one page loaded successfully. */
  started: boolean;
  busy: boolean;
  error: string;
};

function emptyDriveBrowser(): DriveBrowser {
  return {
    crumbs: [],
    tokenStack: [],
    files: [],
    syncedIds: new Set(),
    started: false,
    busy: false,
    error: "",
  };
}

const NAV_LABELS: Record<NavTab, string> = {
  send: "Send",
  connection: "Connection",
  files: "Files",
  photos: "Photos",
  messages: "Messages",
  calls: "Calls",
  notes: "Notes & Vault",
  commands: "Commands",
  terminal: "Terminal",
  keyboard: "Keyboard",
  history: "History",
  settings: "Settings",
};

const NAV_ICONS: Record<NavTab, string> = {
  send: "send",
  connection: "hub",
  files: "folder_open",
  photos: "photo_library",
  messages: "sms",
  calls: "call",
  notes: "lock",
  commands: "terminal",
  terminal: "code",
  keyboard: "keyboard",
  history: "history",
  settings: "settings",
};

type RecentFileEvent = {
  id: string;
  name: string;
  sizeBytes?: number;
  direction: "in" | "out";
  at: number;
};

type RecentFilter = "all" | "link" | "clip" | "file";

function formatRelativeTime(at: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - at) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

function formatBytesCompact(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isHttpLink(text: string): boolean {
  const trimmed = text.trim();
  return /^https?:\/\/\S+$/i.test(trimmed);
}

function peerIconName(deviceType: string): string {
  if (deviceType === "desktop") return "desktop_windows";
  return "smartphone";
}

let toastSeq = 0;

const DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder";

function isDriveFolder(entry: DriveFileEntry): boolean {
  return entry.mimeType === DRIVE_FOLDER_MIME;
}

export default function App() {
  const [identity, setIdentity] = useState<StoredDeviceKeys | null>(null);
  const [peers, setPeers] = useState<StoredPeer[]>([]);
  const [activePeerId, setActivePeerId] = useState<string | null>(null);
  /** Active pairing — the send target for clipboard/files/keys/notes. */
  const peer = useMemo(
    () => peers.find((p) => p.deviceId === activePeerId) ?? null,
    [peers, activePeerId],
  );
  const [lan, setLan] = useState<LanInfo | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [pairPaste, setPairPaste] = useState("");
  const [sendUrl, setSendUrl] = useState("");
  const [sendAtSeconds, setSendAtSeconds] = useState("");
  const [speakText, setSpeakText] = useState("");
  const [mirroredNotifications, setMirroredNotifications] = useState<
    MirroredNotificationRow[]
  >([]);
  const [notificationReplyDrafts, setNotificationReplyDrafts] = useState<
    Record<string, string>
  >({});
  const [logs, setLogs] = useState<{ id: number; text: string }[]>([]);
  const logSeqRef = useRef(0);
  const secretUpsertBufRef = useRef<StoredSecret[]>([]);
  const secretUpsertTimerRef = useRef<number | null>(null);
  const [firewallMsg, setFirewallMsg] = useState<string>("");
  const [relayStatus, setRelayStatus] = useState<string>("off");
  const [activeRttMs, setActiveRttMs] = useState<number | null>(null);
  const [activeBattery, setActiveBattery] = useState<{
    batteryPercent: number;
    charging: boolean;
  } | null>(null);
  /** Bumps when any peer's battery reading changes so the snapshot effect re-runs. */
  const [deviceStatusEpoch, setDeviceStatusEpoch] = useState(0);
  const [activeMedia, setActiveMedia] = useState<{
    title: string;
    artist: string;
    album: string;
    playback: string;
    volumePercent?: number;
  } | null>(null);
  const [mediaEpoch, setMediaEpoch] = useState(0);
  const [activePhoneQuick, setActivePhoneQuick] =
    useState<PhoneQuickStateFields | null>(null);
  const [phoneQuickEpoch, setPhoneQuickEpoch] = useState(0);
  const [lastLocation, setLastLocation] = useState<{
    requestId: string;
    lat?: number;
    lon?: number;
    accuracyM?: number;
    timestampMs?: number;
    error?: string;
    ts: number;
  } | null>(null);
  const [lastCamera, setLastCamera] = useState<{
    requestId: string;
    ok?: boolean;
    error?: string;
    name?: string;
    path?: string;
    ts: number;
  } | null>(null);
  const [sensorEpoch, setSensorEpoch] = useState(0);
  const lastLocationRef = useRef(lastLocation);
  const lastCameraRef = useRef(lastCamera);
  const [photoAlbums, setPhotoAlbums] = useState<PhotoAlbumRef[]>([]);
  const [photoItems, setPhotoItems] = useState<PhotoItemRef[]>([]);
  const [photoAlbumId, setPhotoAlbumId] = useState("");
  const [photoTotal, setPhotoTotal] = useState(0);
  const [photoOffset, setPhotoOffset] = useState(0);
  const [photoThumbs, setPhotoThumbs] = useState<Record<string, string>>({});
  const [photoStatus, setPhotoStatus] = useState<PhotoStatusPayload | null>(
    null,
  );
  const [photoError, setPhotoError] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [messageThreads, setMessageThreads] = useState<InboxThread[]>([]);
  const [messageItems, setMessageItems] = useState<MessageItemRef[]>([]);
  const [messageStatus, setMessageStatus] =
    useState<MessageStatusPayload | null>(null);
  const [messageError, setMessageError] = useState("");
  const [messageBusy, setMessageBusy] = useState(false);
  const [selectedMessageThread, setSelectedMessageThread] =
    useState<InboxThread | null>(null);
  const [messageDraft, setMessageDraft] = useState("");
  const [messageComposeAddress, setMessageComposeAddress] = useState("");
  const [messageComposeBody, setMessageComposeBody] = useState("");
  const messageThreadsRef = useRef<InboxThread[]>([]);
  messageThreadsRef.current = messageThreads;
  const [callHistory, setCallHistory] = useState<CallLogRef[]>([]);
  const [callStatus, setCallStatus] = useState<CallStatusPayload | null>(null);
  const [liveCall, setLiveCall] = useState<CallStatePayload | null>(null);
  const [callError, setCallError] = useState("");
  const [callBusy, setCallBusy] = useState(false);
  const [callDialNumber, setCallDialNumber] = useState("");
  const callHistoryRef = useRef<CallLogRef[]>([]);
  callHistoryRef.current = callHistory;
  const liveCallRef = useRef<CallStatePayload | null>(null);
  liveCallRef.current = liveCall;
  const selectedMessageThreadRef = useRef<InboxThread | null>(null);
  selectedMessageThreadRef.current = selectedMessageThread;
  const photoBackupLedgerRef = useRef<PhotoBackupLedger>(
    loadPhotoBackupLedger(),
  );
  const pendingPhotoRef = useRef<{
    photoId: string;
    kind: "thumb" | "full" | "backup";
    size: number;
    takenAt: number;
  } | null>(null);
  const photoThumbQueueRef = useRef<PhotoItemRef[]>([]);
  const photoListIntentRef = useRef<"browse" | "backup">("browse");
  const photoBackupQueueRef = useRef<PhotoItemRef[]>([]);
  const [volumeDraft, setVolumeDraft] = useState(50);
  const [brightnessDraft, setBrightnessDraft] = useState(50);
  const phoneQuickRef = useRef<PhoneQuickStateFields | null>(null);
  const volumeTimerRef = useRef<number | null>(null);
  const brightnessTimerRef = useRef<number | null>(null);
  const [relayEnabled, setRelayEnabled] = useState(
    () => loadSettings().relayEnabled,
  );
  const [relays, setRelays] = useState<Map<string, RelayClient>>(
    () => new Map(),
  );
  const relaysRef = useRef<Map<string, RelayClient>>(new Map());
  const [transferProgress, setTransferProgress] = useState<{
    transferId: string;
    name: string;
    percent: number;
    direction: "in" | "out";
  } | null>(null);
  const [pendingPair, setPendingPair] = useState<PairRequestPayload | null>(
    null,
  );
  /** After "Codes match": accept sent, waiting for phone pair-confirm. */
  const [pairAwaitingPhone, setPairAwaitingPhone] = useState(false);
  const pendingPairRef = useRef<PairRequestPayload | null>(null);
  pendingPairRef.current = pendingPair;
  const [history, setHistory] = useState<ClipboardHistoryEntry[]>(() => {
    const initial = loadSettings();
    setClipboardHistoryMax(initial.clipboardHistoryMax);
    return loadClipboardHistory();
  });
  const [historyQuery, setHistoryQuery] = useState("");
  const [timelineQuery, setTimelineQuery] = useState("");
  const [settings, setSettings] = useState<DesktopSettings>(() =>
    loadSettings(),
  );
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [clipboardRules, setClipboardRules] = useState<ClipboardRule[]>(() =>
    loadClipboardRules(),
  );
  const clipboardRulesRef = useRef(clipboardRules);
  clipboardRulesRef.current = clipboardRules;
  const [keyboardText, setKeyboardText] = useState("");
  const [phoneKeyboardActive, setPhoneKeyboardActive] = useState(false);
  const [phoneKeyboardMode, setPhoneKeyboardMode] = useState<
    "ime" | "a11y" | "none"
  >("none");
  const [tab, setTab] = useState<NavTab>("connection");
  const autoSwitchedToSendRef = useRef(false);
  const [recentFilter, setRecentFilter] = useState<RecentFilter>("all");
  const [recentFiles, setRecentFiles] = useState<RecentFileEvent[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [defaultIncomingDir, setDefaultIncomingDir] = useState("");
  const [termuxCmd, setTermuxCmd] = useState("");
  const [adbCmd, setAdbCmd] = useState("");
  const [cmdOutput, setCmdOutput] = useState("");
  const [screenshotBusy, setScreenshotBusy] = useState(false);
  const [mirrorBusy, setMirrorBusy] = useState(false);
  const [mirrorRunning, setMirrorRunning] = useState(false);
  const [phoneScreenStream, setPhoneScreenStream] = useState<{
    listening: boolean;
    port: number;
    urls: string[];
    accessToken?: string;
  } | null>(null);
  const [adbDevices, setAdbDevices] = useState<AdbDevice[]>([]);
  const [adbDevicesBusy, setAdbDevicesBusy] = useState(false);
  const [adbDevicesError, setAdbDevicesError] = useState("");
  const [folderSyncStatus, setFolderSyncStatus] = useState("off");
  const [folderSyncLast, setFolderSyncLast] = useState("");
  /** Peer's two-way folder-sync opt-in from `folder_sync_status` (null = not reported). */
  const [peerFolderSyncTwoWay, setPeerFolderSyncTwoWay] = useState<
    boolean | null
  >(null);
  const peerFolderSyncRef = useRef<{
    twoWayEnabled: boolean;
    ts: number;
  } | null>(null);
  const [driveSyncStatus, setDriveSyncStatus] = useState("off");
  const [driveSyncLast, setDriveSyncLast] = useState("");
  const [driveBrowser, setDriveBrowser] =
    useState<DriveBrowser>(emptyDriveBrowser);
  const driveLoadSeqRef = useRef(0);
  const [notes, setNotes] = useState<SyncNote[]>(() => loadNotes());
  const [secrets, setSecrets] = useState<StoredSecret[]>(() => loadSecrets());
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  /** Bumps when unlock succeeds so the auto-lock timer reschedules. */
  const [vaultUnlockEpoch, setVaultUnlockEpoch] = useState(0);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | undefined>();
  const [secretLabel, setSecretLabel] = useState("");
  const [secretValue, setSecretValue] = useState("");
  const [secretKind, setSecretKind] = useState<SecretKind>("api_key");
  const [revealedSecrets, setRevealedSecrets] = useState<
    Record<string, string>
  >({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const onScreenshotRef = useRef<() => Promise<void>>(async () => {});
  const onStartMirrorRef = useRef<() => Promise<void>>(async () => {});
  const onStopMirrorRef = useRef<() => Promise<void>>(async () => {});
  const onOpenEscrcpyRef = useRef<() => Promise<void>>(async () => {});
  const onAdbScreencapRequestRef = useRef<(requestId: string) => Promise<void>>(
    async () => {},
  );
  const catchUpSharedToPeerRef = useRef<(deviceId: string) => Promise<void>>(
    async () => {},
  );
  const flushOutboxToPeerRef = useRef<(deviceId: string) => Promise<void>>(
    async () => {},
  );

  const sessionRef = useRef<SyncSession | null>(null);
  const requestLocationRef = useRef<() => Promise<void>>(async () => {});
  const requestCameraRef = useRef<() => Promise<void>>(async () => {});
  const terminalSinkRef = useRef<TerminalSink | null>(null);
  const peersRef = useRef<StoredPeer[]>([]);
  peersRef.current = peers;
  const lanRef = useRef<LanInfo | null>(null);
  lanRef.current = lan;
  const messageQueueRef = useRef<string[]>([]);
  const folderSyncLedgerRef = useRef<FolderSyncLedger>(loadLedger());
  const folderSyncQueueRef = useRef<FolderSyncReady[]>([]);
  const folderSyncBusyRef = useRef(false);
  const folderSyncRootRef = useRef(settings.folderSyncDir);
  const driveSyncLedgerRef = useRef<DriveSyncLedger>(loadDriveLedger());
  const driveSyncQueueRef = useRef<FolderSyncReady[]>([]);
  const driveSyncBusyRef = useRef(false);
  const adbLoadedRef = useRef(false);
  const sendClipboardRef = useRef<() => Promise<void>>(async () => {});
  const [dropActive, setDropActive] = useState(false);
  const [appVersion, setAppVersion] = useState("");
  const [updateStatus, setUpdateStatus] = useState("Idle");
  const [updateBusy, setUpdateBusy] = useState(false);
  const autoUpdateCheckedRef = useRef(false);

  useEffect(() => {
    const applyTheme = () => {
      const systemDark = window.matchMedia(
        "(prefers-color-scheme: dark)",
      ).matches;
      const mode = resolveTheme(settings.theme, systemDark);
      applyThemePalette(mode);
    };
    applyTheme();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (settings.theme === "system") applyTheme();
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [settings.theme]);

  const log = useCallback((line: string) => {
    if (
      !settingsRef.current.logKeepalive &&
      (line === "recv ping" || line === "recv pong")
    ) {
      return;
    }
    const stamp = new Date().toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    const id = ++logSeqRef.current;
    setLogs((prev) =>
      [{ id, text: `[${stamp}] ${line}` }, ...prev].slice(0, 80),
    );
  }, []);

  const flushSecretUpserts = useCallback(() => {
    secretUpsertTimerRef.current = null;
    const batch = secretUpsertBufRef.current.splice(0);
    if (batch.length === 0) return;
    let next: StoredSecret[] = [];
    for (const secret of batch) {
      next = applyPeerSecretUpsert(secret);
    }
    setSecrets(next);
    log(
      batch.length === 1
        ? "secret synced from phone"
        : `secrets synced (${batch.length})`,
    );
  }, [log]);

  const toast = useCallback((text: string, kind: Toast["kind"] = "info") => {
    const id = ++toastSeq;
    setToasts((prev) => [...prev, { id, kind, text }].slice(-5));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Flip UI lock when the in-memory unlock TTL expires (not only on next read).
  useEffect(() => {
    if (!vaultUnlocked) return;
    const remaining = vaultMsUntilLock();
    if (remaining <= 0) {
      lockVault();
      setVaultUnlocked(false);
      setRevealedSecrets({});
      return;
    }
    const id = window.setTimeout(() => {
      lockVault();
      setVaultUnlocked(false);
      setRevealedSecrets({});
      toast("Secrets vault locked", "info");
    }, remaining);
    return () => window.clearTimeout(id);
  }, [vaultUnlocked, vaultUnlockEpoch, toast]);

  const handleFilesystemDrop = useCallback(
    async (paths: string[]) => {
      for (const path of paths) {
        try {
          let urlFileContent: string | undefined;
          if (/\.url$/i.test(path)) {
            try {
              const dataBase64 = await invoke<string>("read_file_base64", {
                path,
              });
              urlFileContent = new TextDecoder().decode(fromBase64(dataBase64));
            } catch (readErr) {
              log(`drop .url read failed: ${String(readErr)}`);
              urlFileContent = "";
            }
          }
          const result = await sendFilesystemDrop(path, urlFileContent);
          const msg = dropResultMessage(result);
          toast(msg.text, msg.toastKind);
          if (result.ok) {
            if (result.route.kind === "share") {
              log(`drop → ${result.route.url}`);
            } else if (result.route.kind === "file") {
              log(`drop → ${result.route.path}`);
            }
          } else if (result.route.kind === "reject") {
            log(`drop rejected: ${result.route.reason}`);
          } else {
            log(`drop failed: ${result.detail}`);
          }
        } catch (err) {
          toast("Send failed", "err");
          log(`drop failed: ${String(err)}`);
        }
      }
    },
    [log, toast],
  );

  const handleTextDrop = useCallback(
    async (text: string) => {
      const result = await sendTextDrop(text);
      const msg = dropResultMessage(result);
      toast(msg.text, msg.toastKind);
      if (result.ok && result.route.kind === "share") {
        log(`drop → ${result.route.url}`);
      } else if (result.route.kind === "reject") {
        log(`drop rejected: ${result.route.reason}`);
      } else if (!result.ok) {
        log(`drop failed: ${result.detail}`);
      }
    },
    [log, toast],
  );

  useEffect(() => {
    let unlistenDrag: (() => void) | undefined;
    void getCurrentWindow()
      .onDragDropEvent((event) => {
        const payload = event.payload;
        if (payload.type === "over") {
          setDropActive(true);
        } else if (payload.type === "leave") {
          setDropActive(false);
        } else if (payload.type === "drop") {
          setDropActive(false);
          if (payload.paths.length > 0) {
            void handleFilesystemDrop(payload.paths);
          }
        }
      })
      .then((fn) => {
        unlistenDrag = fn;
      });
    return () => {
      unlistenDrag?.();
    };
  }, [handleFilesystemDrop]);

  const runUpdateCheck = useCallback(async () => {
    setUpdateBusy(true);
    setUpdateStatus("Checking…");
    const result = await checkAndInstallUpdate(check, relaunch);
    const status = formatUpdateStatus(result);
    setUpdateStatus(status);
    setUpdateBusy(false);
    if (result.kind === "upToDate") {
      log("updater: up to date");
    } else if (result.kind === "installed") {
      log(`updater: installed ${result.version}`);
      toast(`Update ${result.version} installed`, "ok");
    } else {
      log(`updater: ${result.message}`);
    }
  }, [log, toast]);

  useEffect(() => {
    void getVersion()
      .then((v) => setAppVersion(v))
      .catch(() => setAppVersion(""));
  }, []);

  // Packaged builds only — never replace a running `tauri dev` session.
  useEffect(() => {
    if (import.meta.env.DEV || autoUpdateCheckedRef.current) return;
    autoUpdateCheckedRef.current = true;
    void runUpdateCheck();
  }, [runUpdateCheck]);

  const pushHistory = useCallback(
    (
      text: string,
      direction: ClipboardHistoryEntry["direction"],
      opts?: { kind?: "text" | "image"; imagePath?: string; sync?: boolean },
    ) => {
      const { entries, entry } = appendClipboardHistory(text, direction, opts);
      setHistory(entries);
      const shouldSync =
        opts?.sync !== false &&
        direction !== "in" &&
        entry &&
        (entry.kind ?? "text") === "text";
      if (shouldSync) {
        void sessionRef.current
          ?.sendClipboardHistoryUpsert({
            id: entry.id,
            text: entry.text,
            updatedAt: entry.updatedAt,
          })
          .catch((e) =>
            log(`history sync: ${e instanceof Error ? e.message : String(e)}`),
          );
      }
    },
    [log],
  );

  const notifyPairRequest = useCallback(async (request: PairRequestPayload) => {
    try {
      await invoke("show_main_window_cmd");
    } catch {
      /* ignore if already visible */
    }
    try {
      let granted = await isPermissionGranted();
      if (!granted) {
        const perm = await requestPermission();
        granted = perm === "granted";
      }
      if (granted) {
        sendNotification({
          title: "Pair request",
          body: `${request.device.name} wants to pair with this PC`,
        });
      }
    } catch {
      /* notification optional */
    }
  }, []);

  const session = useMemo(() => {
    if (!identity) return null;
    return new SyncSession(identity, {
      onShareUrl: async (url) => {
        await invoke("open_allowed_url", { url });
        log(`opened ${url}`);
      },
      onClipboard: async (text) => {
        await writeText(text);
        pushHistory(text, "in");
        log("clipboard updated from peer");
      },
      onClipboardImage: async (file) => {
        try {
          const path = await invoke<string>("save_incoming_file", {
            name: file.name || `clipboard-${Date.now()}.jpg`,
            dataBase64: file.dataBase64,
            directory: null,
            relativePath: null,
          });
          await clipboardSetImageFromPath(path);
          pushHistory("[Image]", "in", { kind: "image", imagePath: path });
          log("clipboard image updated from peer");
        } catch (e) {
          log(`clipboard image apply failed: ${String(e)}`);
        }
      },
      onPhotoList: (list) => {
        if (photoListIntentRef.current === "backup") {
          photoListIntentRef.current = "browse";
          if (list.denied || list.error) {
            log(`photo backup list: ${list.error ?? "denied"}`);
            return;
          }
          photoBackupQueueRef.current = list.photos.filter(
            (photo) =>
              !isPhotoBackedUp(
                photoBackupLedgerRef.current,
                photo.id,
                photo.size,
                photo.takenAt,
              ),
          );
          return;
        }
        if (list.error) setPhotoError(list.error);
        else if (list.denied) {
          setPhotoError(
            "Photo access is off on the phone. Grant photo access, or use Files / the phone share sheet.",
          );
        } else setPhotoError("");
        setPhotoAlbums(list.albums);
        setPhotoItems(list.photos);
        setPhotoTotal(list.total);
        setPhotoBusy(false);
        photoThumbQueueRef.current = [...list.photos];
      },
      onPhotoStatus: (status) => {
        setPhotoStatus(status);
      },
      onLocationShare: (share) => {
        if (!settingsRef.current.showPhoneLocation) return;
        if (
          lastLocationRef.current?.requestId &&
          share.requestId !== lastLocationRef.current.requestId
        ) {
          return;
        }
        const next = {
          requestId: share.requestId,
          lat: share.lat,
          lon: share.lon,
          accuracyM: share.accuracyM,
          timestampMs: share.timestampMs,
          ts: Date.now(),
        };
        lastLocationRef.current = next;
        setLastLocation(next);
        setSensorEpoch((n) => n + 1);
        log(`location ${share.lat.toFixed(5)}, ${share.lon.toFixed(5)}`);
        toast("Phone location received", "ok");
      },
      onLocationStatus: (status) => {
        if (
          lastLocationRef.current?.requestId &&
          status.requestId !== lastLocationRef.current.requestId
        ) {
          return;
        }
        const next = {
          requestId: status.requestId,
          error: status.error,
          ts: Date.now(),
        };
        lastLocationRef.current = next;
        setLastLocation(next);
        setSensorEpoch((n) => n + 1);
        log(`location failed: ${status.error}`);
        toast(status.error, "err");
      },
      onCameraStatus: (status) => {
        if (
          lastCameraRef.current?.requestId &&
          status.requestId !== lastCameraRef.current.requestId
        ) {
          return;
        }
        const next = {
          requestId: status.requestId,
          ok: status.ok,
          error: status.error,
          name: status.name,
          path: lastCameraRef.current?.path,
          ts: Date.now(),
        };
        lastCameraRef.current = next;
        setLastCamera(next);
        setSensorEpoch((n) => n + 1);
        if (status.error) {
          log(`camera failed: ${status.error}`);
          toast(status.error, "err");
        } else if (status.ok) {
          log(`camera capture ${status.name ?? status.requestId}`);
        }
      },
      onMessageStatus: (status) => {
        setMessageStatus(status);
      },
      onMessageThread: (list) => {
        setMessageBusy(false);
        if (list.error) setMessageError(list.error);
        else if (list.denied) {
          setMessageError(
            "SMS access is off on the phone. Chat replies still use mirrored notifications.",
          );
        } else setMessageError("");
        setMessageThreads(
          mergeInboxThreads(list.threads, [], Boolean(list.denied)),
        );
      },
      onMessageIncoming: (incoming) => {
        if (incoming.requestId) {
          setMessageBusy(false);
          if (incoming.error) setMessageError(incoming.error);
          else if (incoming.denied) {
            setMessageError("SMS access is off on the phone.");
          }
          setMessageItems(incoming.messages);
          return;
        }
        const live = incoming.messages[0];
        if (!live) return;
        const selected = selectedMessageThreadRef.current;
        if (selected?.source === "sms" && selected.id === live.threadId) {
          setMessageItems((prev) => upsertIncomingMessage(prev, live));
        }
        setMessageThreads((prev) => {
          const sms = prev.filter((row) => row.source === "sms");
          const chat = prev.filter((row) => row.source === "chat");
          const nextSms = sms.some((row) => row.id === live.threadId)
            ? sms.map((row) =>
                row.id === live.threadId
                  ? {
                      ...row,
                      snippet: live.body.slice(0, 120),
                      date: live.date,
                      unread: row.unread + 1,
                    }
                  : row,
              )
            : [
                {
                  id: live.threadId,
                  address: live.address,
                  snippet: live.body.slice(0, 120),
                  date: live.date,
                  unread: 1,
                  kind: live.kind,
                  source: "sms" as const,
                },
                ...sms,
              ];
          return [...nextSms, ...chat].sort((a, b) => b.date - a.date);
        });
      },
      onMessageSendResult: (result) => {
        if (result.ok) {
          setMessageDraft("");
          log("sms sent");
        } else {
          setMessageError(result.error ?? "SMS send failed");
          log(`sms send failed: ${result.error ?? "unknown"}`);
        }
      },
      onCallStatus: (status) => {
        setCallStatus(status);
      },
      onCallHistory: (list) => {
        if (!settingsRef.current.showPhoneCalls) return;
        setCallBusy(false);
        if (list.error) setCallError(list.error);
        else if (list.denied) {
          setCallError(
            "Call log access is off on the phone. Incoming-call notice still works when phone state is granted.",
          );
        } else setCallError("");
        setCallHistory(replaceCallHistory(list.calls));
      },
      onCallState: (state) => {
        if (!settingsRef.current.showPhoneCalls) return;
        const next = upsertLiveCall(liveCallRef.current, state);
        setLiveCall(next);
        if (state.state === "ringing" || state.state === "offhook") {
          const label = formatCallLabel(state);
          toast(label, "info");
          void (async () => {
            try {
              let granted = await isPermissionGranted();
              if (!granted) {
                const perm = await requestPermission();
                granted = perm === "granted";
              }
              if (granted) {
                sendNotification({
                  title: "Phone call",
                  body: label,
                });
              }
            } catch {
              /* notification optional */
            }
          })();
          log("phone call state");
        } else {
          log("phone call ended");
        }
      },
      onCallDialResult: (result) => {
        if (result.ok) {
          toast("Dial started on phone", "ok");
          log("call dial started");
        } else {
          const err = result.error ?? "Call dial failed";
          setCallError(err);
          toast(err, "err");
          log("call dial failed");
        }
      },
      onFolderSyncStatus: (status) => {
        peerFolderSyncRef.current = {
          twoWayEnabled: status.enabled && status.twoWayEnabled,
          ts: status.ts,
        };
        setPeerFolderSyncTwoWay(status.enabled && status.twoWayEnabled);
      },
      onFileTransfer: async (file) => {
        try {
          if (file.purpose === "photo_thumb") {
            const photoId = file.name.replace(/\.jpg$/i, "");
            setPhotoThumbs((prev) => ({
              ...prev,
              [photoId]: `data:${file.mimeType || "image/jpeg"};base64,${file.dataBase64}`,
            }));
            pendingPhotoRef.current = null;
            log(`photo thumb ${photoId}`);
            return;
          }
          const backupDir =
            settingsRef.current.photoBackupDir.trim() ||
            settingsRef.current.incomingFilesDir.trim() ||
            null;
          const dir =
            file.purpose === "photo" || file.purpose === "photo_backup"
              ? backupDir
              : settingsRef.current.incomingFilesDir.trim() || null;
          // Two-way conflict planning (opt-in both sides). Any failure
          // falls through to the legacy save below — never blocks a file.
          let plannedSavePath: string | null = null;
          let plannedKind: string | null = null;
          let incomingHashForLedger: string | undefined;
          const isPlainFile = !file.purpose || file.purpose === "file";
          if (
            isPlainFile &&
            file.folderSyncMode === "two-way" &&
            settingsRef.current.folderSyncTwoWayEnabled &&
            file.relativePath &&
            dir
          ) {
            try {
              const relPath = file.relativePath;
              const incomingHash =
                file.hash ?? hashBytes(fromBase64(file.dataBase64));
              const flat = flattenRelativePath(relPath);
              const listed = await invoke<SyncFileInfo[]>("list_sync_files", {
                dir,
              });
              const found = listed.find(
                (f) =>
                  (f.relativePath || f.relativeName) === relPath ||
                  f.relativeName === flat,
              );
              let localRef: {
                size: number;
                mtimeMs: number;
                hash?: string;
              } | null = null;
              if (found) {
                const existing = await invoke<SyncFilePayload>(
                  "read_sync_file",
                  { path: found.path, root: dir },
                );
                localRef = {
                  size: found.size,
                  mtimeMs: found.mtimeMs,
                  hash: hashBytes(fromBase64(existing.dataBase64)),
                };
              }
              const baseline =
                baselineFor(folderSyncLedgerRef.current, flat) ??
                (file.syncBaseHash
                  ? { size: 0, mtimeMs: 0, hash: file.syncBaseHash }
                  : null);
              const plan = planFolderSyncReceive({
                mode: "two-way",
                baseline,
                local: localRef,
                incoming: {
                  size: file.size,
                  mtimeMs: file.mtimeMs ?? 0,
                  hash: incomingHash,
                },
                relativePath: relPath,
              });
              if (
                plan.kind === "keep-local" ||
                plan.kind === "already-in-sync"
              ) {
                log(
                  `folder sync ${plan.kind} ${relPath} (local kept, nothing saved)`,
                );
                return;
              }
              plannedSavePath = plan.saveRelativePath;
              plannedKind = plan.kind;
              incomingHashForLedger = incomingHash;
            } catch {
              plannedSavePath = null;
              plannedKind = null;
              incomingHashForLedger = undefined;
            }
          }
          if (
            file.purpose === "camera" &&
            !settingsRef.current.showPhoneCamera
          ) {
            log("camera capture ignored (show phone camera off)");
            return;
          }
          const path = await invoke<string>("save_incoming_file", {
            name: file.name,
            dataBase64: file.dataBase64,
            directory: dir,
            relativePath: plannedSavePath ?? file.relativePath ?? null,
          });
          if (plannedKind === "conflict") {
            log(`folder sync conflict copy → ${path}`);
            toast(`Conflict copy saved for ${file.name}`, "info");
          } else if (
            plannedKind === "accept-incoming" &&
            incomingHashForLedger &&
            file.relativePath &&
            file.mtimeMs != null
          ) {
            folderSyncLedgerRef.current = markSynced(
              folderSyncLedgerRef.current,
              flattenRelativePath(file.relativePath),
              file.size,
              file.mtimeMs,
              incomingHashForLedger,
            );
          }
          if (file.purpose === "photo_backup") {
            const pending = pendingPhotoRef.current;
            if (pending?.kind === "backup") {
              photoBackupLedgerRef.current = markPhotoBackedUp(
                photoBackupLedgerRef.current,
                pending.photoId,
                pending.size,
                pending.takenAt,
              );
            }
            pendingPhotoRef.current = null;
            log(`photo backup → ${path}`);
            return;
          }
          if (file.purpose === "photo") {
            pendingPhotoRef.current = null;
            log(`photo saved → ${path}`);
            toast(`Saved ${file.name}`, "ok");
            return;
          }
          if (file.purpose === "mms") {
            log(`mms attachment → ${path}`);
            toast(`Saved ${file.name}`, "ok");
            return;
          }
          if (file.purpose === "camera") {
            const requestId = file.name.replace(/\.jpg$/i, "");
            if (
              lastCameraRef.current?.requestId &&
              requestId !== lastCameraRef.current.requestId
            ) {
              log(`camera capture ignored (stale ${requestId})`);
              return;
            }
            const next = {
              requestId,
              ok: true,
              name: file.name,
              path,
              ts: Date.now(),
            };
            lastCameraRef.current = next;
            setLastCamera(next);
            setSensorEpoch((n) => n + 1);
            log(`camera capture → ${path}`);
            toast(`Saved ${file.name}`, "ok");
            return;
          }
          log(`saved file → ${path}`);
          setRecentFiles((prev) => [
            {
              id: `f-in-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
              name: file.name,
              direction: "in",
              at: Date.now(),
            },
            ...prev.slice(0, 19),
          ]);
          toast(`Saved ${file.name}`, "ok");
        } catch (e) {
          log(`file save failed: ${String(e)}`);
          toast("File save failed", "err");
        }
      },
      onRemoteCommand: async (request) => {
        if (request.shell !== "pwsh") {
          log(`remote cmd ignored (shell=${request.shell})`);
          await sessionRef.current?.sendRemoteCommandResult({
            requestId: request.requestId,
            ok: false,
            stderr: `desktop only runs pwsh (got ${request.shell})`,
            stdout: "",
          });
          return;
        }
        if (!settingsRef.current.allowRemotePwsh) {
          log("remote pwsh denied (enable in Settings)");
          toast("Remote PowerShell blocked — enable in Settings", "err");
          await sessionRef.current?.sendRemoteCommandResult({
            requestId: request.requestId,
            ok: false,
            stderr: "remote PowerShell disabled on PC",
            stdout: "",
          });
          return;
        }
        try {
          const result = await invoke<ShellResult>("run_pwsh", {
            command: request.command,
            timeoutMs: request.timeoutMs ?? 30_000,
          });
          log(
            `pwsh ${result.ok ? "ok" : "fail"} exit=${result.exitCode ?? "?"}`,
          );
          setCmdOutput(
            [result.stdout, result.stderr].filter(Boolean).join("\n") ||
              `(exit ${result.exitCode ?? "?"})`,
          );
          await sessionRef.current?.sendRemoteCommandResult({
            requestId: request.requestId,
            ok: result.ok,
            exitCode: result.exitCode ?? undefined,
            stdout: result.stdout,
            stderr: result.stderr,
          });
          toast(
            result.ok ? "Remote pwsh done" : "Remote pwsh failed",
            result.ok ? "ok" : "err",
          );
        } catch (e) {
          const msg = String(e);
          log(`pwsh error: ${msg}`);
          await sessionRef.current?.sendRemoteCommandResult({
            requestId: request.requestId,
            ok: false,
            stdout: "",
            stderr: msg,
          });
        }
      },
      onTerminalData: (data) => {
        terminalSinkRef.current?.onData(data);
      },
      onTerminalClose: (close) => {
        terminalSinkRef.current?.onClose(close);
      },
      onRemoteCommandResult: (result) => {
        const text = [
          result.ok ? "ok" : "fail",
          result.exitCode != null ? `exit ${result.exitCode}` : "",
          result.stdout,
          result.stderr,
        ]
          .filter(Boolean)
          .join("\n");
        setCmdOutput(text);
        log(`remote result ${result.requestId}: ${result.ok ? "ok" : "fail"}`);
        toast(
          result.ok ? "Phone command ok" : "Phone command failed",
          result.ok ? "ok" : "err",
        );
      },
      onAdbScreencapRequest: (requestId) =>
        onAdbScreencapRequestRef.current(requestId),
      onScreenStream: (info) => {
        setPhoneScreenStream(info.listening ? info : null);
        log(
          info.listening
            ? `phone screen stream ${info.urls[0] ?? `:${info.port}`}`
            : "phone screen stream stopped",
        );
      },
      onPeerOnline: (deviceId) => {
        void catchUpSharedToPeerRef.current(deviceId);
        void flushOutboxToPeerRef.current(deviceId);
      },
      onTransferProgress: (info) => {
        setTransferProgress(info);
      },
      onTransferComplete: (info) => {
        setTransferProgress(null);
        log(`transfer done ${info.name} (${info.direction})`);
      },
      onTransferFailed: (info) => {
        setTransferProgress(null);
        log(`transfer failed ${info.name ?? info.transferId}: ${info.reason}`);
        toast(`Transfer failed: ${info.reason}`, "err");
      },
      onRelayError: (error) => {
        toast(`Relay: ${error}`, "err");
      },
      onRtt: (deviceId, rttMs) => {
        if (sessionRef.current?.activeDeviceId === deviceId) {
          setActiveRttMs(rttMs);
        }
      },
      onDeviceStatus: (deviceId, status) => {
        setDeviceStatusEpoch((n) => n + 1);
        if (sessionRef.current?.activeDeviceId === deviceId) {
          setActiveBattery({
            batteryPercent: status.batteryPercent,
            charging: status.charging,
          });
        }
      },
      onMediaState: (deviceId, state) => {
        if (!settingsRef.current.showPhoneMedia) return;
        setMediaEpoch((n) => n + 1);
        if (sessionRef.current?.activeDeviceId === deviceId) {
          setActiveMedia({
            title: state.title,
            artist: state.artist,
            album: state.album,
            playback: state.playback,
            volumePercent: state.volumePercent,
          });
        }
      },
      onPhoneQuickState: (deviceId, state) => {
        setPhoneQuickEpoch((n) => n + 1);
        if (sessionRef.current?.activeDeviceId === deviceId) {
          phoneQuickRef.current = state;
          setActivePhoneQuick(state);
          if (state.volumePercent != null) setVolumeDraft(state.volumePercent);
          if (state.brightnessPercent != null) {
            setBrightnessDraft(state.brightnessPercent);
          }
        }
      },
      onNotificationMirror: async (note, from) => {
        if (!settingsRef.current.showPhoneNotifications) {
          log(`notif (ignored): ${note.title}`);
          return;
        }
        setMirroredNotifications((prev) =>
          upsertMirroredNotification(
            prev,
            {
              ...note,
              actions: note.actions ?? [],
            },
            from,
          ),
        );
        try {
          let granted = await isPermissionGranted();
          if (!granted) {
            const perm = await requestPermission();
            granted = perm === "granted";
          }
          if (granted) {
            sendNotification({
              title: note.title || "Phone",
              body: note.body || note.packageName || "",
            });
          }
          log(`notif: ${note.title}`);
        } catch (e) {
          log(`notif failed: ${String(e)}`);
        }
      },
      onNotificationDismissed: (dismissed, from) => {
        setMirroredNotifications((prev) =>
          removeMirroredNotification(prev, from, dismissed.notificationKey),
        );
        log("notif dismissed on phone");
      },
      onKeyboardStatus: (active, mode) => {
        const resolved =
          mode ?? (active ? ("ime" as const) : ("none" as const));
        setPhoneKeyboardActive(active);
        setPhoneKeyboardMode(resolved);
        log(
          active
            ? `phone keyboard ready (${resolved})`
            : "phone keyboard inactive",
        );
      },
      onPairRequest: (request) => {
        const deviceId = request.device.deviceId;
        const known = peersRef.current.find((p) => p.deviceId === deviceId);
        const keysUnchanged =
          !!known &&
          known.ed25519PublicKey === request.device.ed25519PublicKey &&
          known.x25519PublicKey === request.device.x25519PublicKey;
        if (keysUnchanged && known) {
          // Reconnect with the same keys — accept without SAS.
          void (async () => {
            const next: StoredPeer = {
              deviceId,
              name: request.device.name,
              deviceType: request.device.type,
              ed25519PublicKey: request.device.ed25519PublicKey,
              x25519PublicKey: request.device.x25519PublicKey,
            };
            try {
              await savePeer(next);
              await sessionRef.current?.acceptPair(
                request,
                lanRef.current?.ip ?? undefined,
                lanRef.current?.port || DEFAULT_PORT,
                { awaitConfirm: false },
              );
              setPeers((prev) => {
                const idx = prev.findIndex((p) => p.deviceId === deviceId);
                return idx >= 0
                  ? prev.map((p, i) => (i === idx ? { ...p, ...next } : p))
                  : [...prev, next];
              });
              setActivePeerId(deviceId);
              setPendingPair(null);
              setPairAwaitingPhone(false);
              log(
                `auto-accepted reconnect ${request.device.name} (${deviceFingerprint(request.device)})`,
              );
              toast(`Reconnected ${request.device.name}`, "ok");
            } catch (e) {
              log(`auto-accept failed: ${String(e)}`);
              setPendingPair(request);
              setPairAwaitingPhone(false);
              setTab("connection");
              toast(`${request.device.name} wants to pair`, "info");
            }
          })();
          return;
        }
        // New device or key change — require shared SAS on both sides.
        setPendingPair(request);
        setPairAwaitingPhone(false);
        setTab("connection");
        void notifyPairRequest(request);
        toast(`${request.device.name} wants to pair`, "info");
        log(
          `pair request from ${request.device.name} (${deviceFingerprint(request.device)})`,
        );
      },
      onPairConfirm: (confirm) => {
        const pending = pendingPairRef.current;
        if (!pending || pending.device.deviceId !== confirm.deviceId) {
          log(`pair-confirm ignored (no matching pending ${confirm.deviceId})`);
          return;
        }
        void (async () => {
          const deviceId = pending.device.deviceId;
          const next: StoredPeer = {
            deviceId,
            name: pending.device.name,
            deviceType: pending.device.type,
            ed25519PublicKey: pending.device.ed25519PublicKey,
            x25519PublicKey: pending.device.x25519PublicKey,
          };
          try {
            await savePeer(next);
          } catch (e) {
            log(`save peer failed: ${String(e)}`);
            toast("Could not save pairing", "err");
            return;
          }
          setPeers((prev) => {
            const idx = prev.findIndex((p) => p.deviceId === deviceId);
            return idx >= 0
              ? prev.map((p, i) => (i === idx ? { ...p, ...next } : p))
              : [...prev, next];
          });
          setActivePeerId(deviceId);
          setPendingPair(null);
          setPairAwaitingPhone(false);
          log(`paired ${next.name} (SAS confirmed)`);
          toast(`Paired with ${next.name}`, "ok");
        })();
      },
      onNoteUpsert: (note) => {
        setNotes(
          applyPeerNoteUpsert({
            id: note.id,
            title: note.title,
            body: note.body,
            updatedAt: note.updatedAt,
          }),
        );
        log("note synced from phone");
      },
      onNoteDelete: (note) => {
        setNotes(applyPeerNoteDelete(note.id, note.updatedAt));
        log("note deleted from phone");
      },
      onClipboardHistoryUpsert: (entry) => {
        setHistory(
          applyPeerHistoryUpsert({
            id: entry.id,
            text: entry.text,
            updatedAt: entry.updatedAt,
          }),
        );
        log("clipboard history synced");
      },
      onClipboardHistoryDelete: (entry) => {
        setHistory(applyPeerHistoryDelete(entry.id, entry.updatedAt));
        log("clipboard history deleted remotely");
      },
      onSecretUpsert: (secret) => {
        secretUpsertBufRef.current.push({
          id: secret.id,
          label: secret.meta.label,
          kind: secret.meta.kind,
          updatedAt: secret.updatedAt,
          nonce: secret.nonce,
          ciphertext: secret.ciphertext,
        });
        if (secretUpsertTimerRef.current != null) return;
        secretUpsertTimerRef.current = window.setTimeout(
          () => flushSecretUpserts(),
          50,
        );
      },
      onSecretDelete: (secret) => {
        setSecrets(applyPeerSecretDelete(secret.id, secret.updatedAt));
        log("secret deleted from phone");
      },
      onVaultKeyShare: async (keyHex) => {
        try {
          await acceptSharedVaultKey(keyHex);
          log("vault key received from phone");
        } catch (e) {
          log(`vault key share failed: ${String(e)}`);
        }
      },
      onLog: log,
    });
  }, [
    identity,
    log,
    flushSecretUpserts,
    notifyPairRequest,
    pushHistory,
    toast,
  ]);

  useEffect(() => {
    sessionRef.current = session;
    if (!session) return;
    const queued = messageQueueRef.current.splice(0);
    for (const raw of queued) {
      // Queued frames carry "<connId>\0<message>"; old plain entries still work.
      const sep = raw.indexOf("\u0000");
      if (sep > 0) {
        const connId = Number(raw.slice(0, sep));
        void session.handleIncomingRaw(
          raw.slice(sep + 1),
          Number.isFinite(connId) ? connId : undefined,
        );
      } else {
        void session.handleIncomingRaw(raw);
      }
    }
  }, [session]);

  useEffect(() => {
    session?.setFilePolicy({
      lanOnly: settings.fileLanOnly,
      relayBytesPerSec: settings.relayFileBytesPerSec,
    });
  }, [session, settings.fileLanOnly, settings.relayFileBytesPerSec]);

  useEffect(() => {
    if (!session) return;
    session.setPeers(peers);
    session.setActivePeer(activePeerId);
    if (activePeerId) {
      setActiveRttMs(session.rttFor(activePeerId) ?? null);
      const batt = session.deviceStatusFor(activePeerId);
      setActiveBattery(
        batt
          ? {
              batteryPercent: batt.batteryPercent,
              charging: batt.charging,
            }
          : null,
      );
      const media = settingsRef.current.showPhoneMedia
        ? session.mediaStateFor(activePeerId)
        : undefined;
      setActiveMedia(
        media
          ? {
              title: media.title,
              artist: media.artist,
              album: media.album,
              playback: media.playback,
              volumePercent: media.volumePercent,
            }
          : null,
      );
      const quick = session.phoneQuickStateFor(activePeerId);
      phoneQuickRef.current = quick ?? null;
      setActivePhoneQuick(quick ?? null);
      if (quick?.volumePercent != null) setVolumeDraft(quick.volumePercent);
      if (quick?.brightnessPercent != null) {
        setBrightnessDraft(quick.brightnessPercent);
      }
    } else {
      setActiveRttMs(null);
      setActiveBattery(null);
      setActiveMedia(null);
      phoneQuickRef.current = null;
      setActivePhoneQuick(null);
    }
  }, [
    session,
    peers,
    activePeerId,
    deviceStatusEpoch,
    mediaEpoch,
    phoneQuickEpoch,
  ]);

  useEffect(() => {
    if (!session) return;
    // Sample RTT about once a minute — enough for the badge, quiet for logs.
    void session.sendPing().catch(() => {});
    const id = window.setInterval(() => {
      void session.sendPing().catch(() => {});
    }, 60_000);
    return () => window.clearInterval(id);
  }, [session, activePeerId]);

  // Load the adb device list once when the user opens the commands tab.
  useEffect(() => {
    if (tab !== "commands" || adbLoadedRef.current) return;
    adbLoadedRef.current = true;
    void refreshAdbDevices();
  }, [tab]);

  useEffect(() => {
    if (tab !== "commands") return;
    void refreshMirrorStatus();
    const id = window.setInterval(() => void refreshMirrorStatus(), 5_000);
    return () => window.clearInterval(id);
  }, [tab]);

  // One Cloudflare room per paired device. Kept across peer-list edits.
  useEffect(() => {
    if (!relayEnabled || !identity) {
      for (const client of relaysRef.current.values()) client.disconnect();
      relaysRef.current = new Map();
      setRelays(new Map());
      setRelayStatus("off");
      sessionRef.current?.setRelaySenders(null);
      sessionRef.current?.setRelaySender(null);
      return;
    }
    const keys = toDeviceKeys(identity);
    const prev = relaysRef.current;
    const next = new Map<string, RelayClient>();
    const peerCount = peers.length;
    for (const p of peers) {
      const existing = prev.get(p.deviceId);
      if (existing) {
        next.set(p.deviceId, existing);
        continue;
      }
      const peerName = p.name;
      const peerId = p.deviceId;
      const client = new RelayClient(keys, peerId, {
        onMessage: (raw) => {
          void sessionRef.current?.handleIncomingRaw(raw);
        },
        onStatus: (s) => {
          const ready = [...relaysRef.current.values()].filter(
            (c) => c.isReady,
          ).length;
          setRelayStatus(
            ready > 0 ? `relay connected (${ready}/${peerCount})` : s,
          );
          log(`${peerName}: ${s}`);
          if (s === "relay connected") {
            if (sessionRef.current?.connIdFor(peerId) === undefined) {
              void catchUpSharedToPeerRef.current(peerId);
              void flushOutboxToPeerRef.current(peerId);
            }
          }
        },
        onError: (error) => {
          sessionRef.current?.reportRelayError(error);
          toast(`Relay: ${error}`, "err");
        },
      });
      client.connect();
      next.set(peerId, client);
    }
    for (const [id, client] of prev) {
      if (!next.has(id)) client.disconnect();
    }
    relaysRef.current = next;
    setRelays(next);
    const senders = new Map<string, (raw: string) => void>();
    for (const [id, client] of next) {
      senders.set(id, (raw) => client.send(raw));
    }
    sessionRef.current?.setRelaySenders(senders);
    sessionRef.current?.setRelaySender(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [relayEnabled, identity, peers.map((p) => p.deviceId).join(",")]);

  useEffect(() => {
    void (async () => {
      const id = await ensureLocalIdentity("Windows-PC");
      setIdentity(id);
      const storedPeers = await loadPeers();
      setPeers(storedPeers);
      if (storedPeers.length > 0) setActivePeerId(storedPeers[0].deviceId);
      const info = await invoke<LanInfo>("get_lan_info");
      setLan(info);
      try {
        const dir = await invoke<string>("default_incoming_dir");
        setDefaultIncomingDir(dir);
      } catch {
        /* ignore */
      }
      try {
        const mdns = await invoke<string>("start_mdns", {
          deviceName: id.name,
          deviceId: id.deviceId,
        });
        log(mdns);
      } catch (e) {
        log(`mdns: ${String(e)}`);
      }
    })();
  }, [log]);

  useEffect(() => {
    if (!identity || !lan) return;
    const payload = buildPairingPayload(
      {
        deviceId: identity.deviceId,
        ed25519: identity.ed25519,
        x25519: identity.x25519,
      },
      identity.name,
      "windows",
      lan.ip ?? undefined,
      lan.port || DEFAULT_PORT,
    );
    void QRCode.toDataURL(pairingQrText(payload), {
      width: 280,
      margin: 1,
    }).then(setQrDataUrl);
  }, [identity, lan]);

  const live = Boolean(peer && lan?.status.peerConnected);
  const liveRef = useRef(live);
  liveRef.current = live;

  useEffect(() => {
    if (pendingPhotoRef.current) return;
    let next = photoThumbQueueRef.current.shift();
    while (next && photoThumbs[next.id]) {
      next = photoThumbQueueRef.current.shift();
    }
    if (!next) return;
    void fetchPhonePhoto(next, "thumb");
  }, [photoItems, photoThumbs, transferProgress]);

  useEffect(() => {
    if (!settings.photoBackupEnabled || !settings.showPhonePhotos) return;
    const id = window.setInterval(() => {
      void runPhotoBackup();
    }, 60_000);
    void runPhotoBackup();
    return () => window.clearInterval(id);
  }, [settings.photoBackupEnabled, settings.showPhonePhotos, session, live]);

  useEffect(() => {
    if (!settings.photoBackupEnabled || pendingPhotoRef.current) return;
    const pending = photoBackupQueueRef.current.shift();
    if (!pending) return;
    void fetchPhonePhoto(pending, "backup");
  }, [settings.photoBackupEnabled, transferProgress, photoItems]);
  const activeOnLan = Boolean(
    activePeerId &&
    (session?.connIdFor(activePeerId) !== undefined ||
      (live && peer?.deviceId === activePeerId)),
  );
  const activeOnRelay = Boolean(
    activePeerId && relays.get(activePeerId)?.isReady,
  );
  const activePeerPath: "lan" | "relay" | null = activeOnLan
    ? "lan"
    : activeOnRelay
      ? "relay"
      : null;
  const peerReachable = activePeerPath != null;
  // Clipboard/link/file send work over LAN or relay (same as Send link/file).
  const canSend = live || relayEnabled;
  const doctorChecks = useMemo(
    () =>
      buildConnectionDoctorChecks({
        listening: Boolean(lan?.status.listening),
        lanPort: lan?.status.port ?? DEFAULT_PORT,
        peerCount: peers.length,
        activePeerId,
        activePeerPath,
        activePeerRttMs: activeRttMs,
        relayEnabled,
      }),
    [
      lan?.status.listening,
      lan?.status.port,
      peers.length,
      activePeerId,
      activePeerPath,
      activeRttMs,
      relayEnabled,
    ],
  );
  const doctorStatus = doctorOverall(doctorChecks);
  const timelineRows = useMemo(
    () =>
      filterTimeline(
        buildTimeline({
          clipboard: history,
          files: recentFiles,
          notifications: mirroredNotifications,
          messages: messageThreads,
          calls: callHistory,
        }),
        timelineQuery,
      ),
    [
      history,
      recentFiles,
      mirroredNotifications,
      messageThreads,
      callHistory,
      timelineQuery,
    ],
  );

  useEffect(() => {
    if (!peerReachable) {
      setActiveBattery(null);
      setActiveMedia(null);
      phoneQuickRef.current = null;
      setActivePhoneQuick(null);
    }
  }, [peerReachable]);

  useEffect(() => {
    if (autoSwitchedToSendRef.current) return;
    if (peers.length > 0) {
      autoSwitchedToSendRef.current = true;
      setTab((current) => (current === "connection" ? "send" : current));
    }
  }, [peers.length]);

  // Early ws-message queue so cold-start pair requests are not dropped.
  useEffect(() => {
    const unsubs: Array<() => void> = [];
    void (async () => {
      unsubs.push(
        await listen<{ connId: number; message: string }>(
          "ws-message",
          (event) => {
            const current = sessionRef.current;
            if (current) {
              void current.handleIncomingRaw(
                event.payload.message,
                event.payload.connId,
              );
            } else {
              // Cold-start queue keeps the raw socket id with the frame.
              messageQueueRef.current.push(
                `${event.payload.connId}\u0000${event.payload.message}`,
              );
              if (messageQueueRef.current.length > 40) {
                messageQueueRef.current.shift();
              }
            }
          },
        ),
      );
      unsubs.push(
        await listen<{
          connected: boolean;
          addr?: string;
          connId?: number;
        }>("ws-peer", (e) => {
          log(
            e.payload.connected
              ? `peer connected ${e.payload.addr ?? ""}`
              : "peer disconnected",
          );
          if (e.payload.connected) {
            toast("Phone connected", "ok");
          } else {
            toast("Phone disconnected", "info");
            // Drop socket→device mappings for the socket that just went away.
            if (e.payload.connId !== undefined) {
              sessionRef.current?.forgetConn(e.payload.connId);
              setDeviceStatusEpoch((n) => n + 1);
            }
          }
          void invoke<LanInfo>("get_lan_info").then(setLan);
        }),
      );
      unsubs.push(
        await listen<string>("isync-share", (e) => {
          void (async () => {
            const s = sessionRef.current;
            if (!s) return;
            try {
              const share = parseShareControlPayload(e.payload);
              if (!share) {
                log(`isync share rejected: ${e.payload}`);
                return;
              }
              await s.sendShareUrl(share.url, share.timestampSeconds);
              pushHistory(share.url, "out");
              log(
                share.timestampSeconds != null
                  ? `isync share → ${share.url} @ ${share.timestampSeconds}s`
                  : `isync share → ${share.url}`,
              );
            } catch (err) {
              log(`isync share failed: ${String(err)}`);
            }
          })();
        }),
      );
      unsubs.push(
        await listen<string>("isync-clipboard", (e) => {
          void (async () => {
            const s = sessionRef.current;
            if (!s) return;
            try {
              const text = e.payload;
              await writeText(text);
              // Clipboard path never auto-opens URLs.
              await s.sendClipboard(text, { force: true });
              pushHistory(text, "out");
              log("isync clipboard → phone");
            } catch (err) {
              log(`isync clipboard failed: ${String(err)}`);
            }
          })();
        }),
      );
      unsubs.push(
        await listen<string>("isync-clipboard-history-resend", (e) => {
          void (async () => {
            const s = sessionRef.current;
            if (!s) {
              log("isync history resend: not connected");
              return;
            }
            const id = (e.payload || "").trim();
            const entry = loadClipboardHistory().find((row) => row.id === id);
            if (!entry) {
              log(`isync history resend missing: ${id}`);
              return;
            }
            try {
              if (entry.kind === "image") {
                log("isync history resend: images are local-only");
                return;
              }
              await s.sendClipboard(entry.text, { force: true });
              pushHistory(entry.text, "out");
              log(`isync history resend → ${entry.id}`);
              toast("Resent", "ok");
            } catch (err) {
              log(`isync history resend failed: ${String(err)}`);
              toast("Resend failed", "err");
            }
          })();
        }),
      );
      unsubs.push(
        await listen("isync-find", () => {
          void sessionRef.current
            ?.sendFindPhone()
            .then(() => log("isync find phone"))
            .catch((err) => log(`isync find failed: ${String(err)}`));
        }),
      );
      unsubs.push(
        await listen("isync-location", () => {
          void requestLocationRef.current();
        }),
      );
      unsubs.push(
        await listen("isync-camera", () => {
          void requestCameraRef.current();
        }),
      );
      unsubs.push(
        await listen<string>("isync-phone", (e) => {
          const raw = (e.payload || "").trim();
          let action = "";
          let percent: number | undefined;
          try {
            const parsed = JSON.parse(raw) as {
              action?: string;
              percent?: number;
            };
            action = (parsed.action || "").trim();
            percent = parsed.percent;
          } catch {
            action = raw;
          }
          if (action === "dnd_toggle") {
            action = phoneQuickRef.current?.dnd ? "dnd_off" : "dnd_on";
          }
          if (!isPhoneControlAction(action)) {
            log(`isync phone ignored: bad action ${action}`);
            return;
          }
          if (phoneControlNeedsPercent(action) && percent == null) {
            log(`isync phone ignored: ${action} needs percent`);
            return;
          }
          void sessionRef.current
            ?.sendPhoneControl(action, percent)
            .then(() => log(`isync phone ${action}`))
            .catch((err) => log(`isync phone failed: ${String(err)}`));
        }),
      );
      unsubs.push(
        await listen<string>("isync-calls", () => {
          if (!settingsRef.current.showPhoneCalls) {
            log("isync calls ignored: show phone calls off");
            return;
          }
          void sessionRef.current
            ?.sendCallHistoryRequest({
              requestId: `ch-${Date.now()}`,
              offset: 0,
              limit: 12,
            })
            .then(() => log("isync calls refresh"))
            .catch((err) => log(`isync calls failed: ${String(err)}`));
        }),
      );
      unsubs.push(
        await listen<string>("isync-call", (e) => {
          if (!settingsRef.current.showPhoneCalls) {
            log("isync call ignored: show phone calls off");
            return;
          }
          try {
            const parsed = JSON.parse(e.payload || "{}") as { number?: string };
            const number = (parsed.number || "").trim();
            if (!number) {
              log("isync call ignored: number required");
              return;
            }
            void sessionRef.current
              ?.sendCallDial({
                requestId: `cd-${Date.now()}`,
                number,
              })
              .then(() => log("isync call requested"))
              .catch((err) => log(`isync call failed: ${String(err)}`));
          } catch {
            log("isync call ignored: bad JSON");
          }
        }),
      );
      unsubs.push(
        await listen<string>("isync-messages", (e) => {
          const raw = (e.payload || "").trim();
          if (!settingsRef.current.showPhoneMessages) {
            log("isync messages ignored: show phone messages off");
            return;
          }
          if (!raw) {
            void sessionRef.current
              ?.sendMessageThreadRequest({
                requestId: `mt-${Date.now()}`,
                offset: 0,
                limit: 8,
              })
              .then(() => log("isync messages refresh"))
              .catch((err) => log(`isync messages failed: ${String(err)}`));
            return;
          }
          try {
            const parsed = JSON.parse(raw) as {
              address?: string;
              body?: string;
              threadId?: string;
            };
            const address = (parsed.address || "").trim();
            const body = (parsed.body || "").trim();
            if (!address || !body) {
              log("isync messages ignored: address and body required");
              return;
            }
            void sessionRef.current
              ?.sendPhoneMessage({
                requestId: `ms-${Date.now()}`,
                address,
                body,
                threadId: parsed.threadId,
              })
              .then(() => log("isync sms sent"))
              .catch((err) => log(`isync sms failed: ${String(err)}`));
          } catch {
            log("isync messages ignored: bad JSON");
          }
        }),
      );
      unsubs.push(
        await listen<string>("isync-media", (e) => {
          const action = (e.payload || "").trim();
          if (!settingsRef.current.showPhoneMedia) {
            log("isync media ignored: show phone media off");
            return;
          }
          if (!isMediaControlAction(action)) {
            log(`isync media ignored: bad action ${action}`);
            return;
          }
          void sessionRef.current
            ?.sendMediaControl(action)
            .then(() => log(`isync media ${action}`))
            .catch((err) => log(`isync media failed: ${String(err)}`));
        }),
      );
      unsubs.push(
        await listen<string>("isync-speak", (e) => {
          const text = (e.payload || "").trim();
          if (!text) {
            log("isync speak ignored: empty text");
            return;
          }
          void sessionRef.current
            ?.sendSpeakText(text)
            .then(() => log(`isync speak (${text.length} chars)`))
            .catch((err) => log(`isync speak failed: ${String(err)}`));
        }),
      );
      unsubs.push(
        await listen<string>("isync-keyboard", (e) => {
          void (async () => {
            const s = sessionRef.current;
            if (!s) return;
            try {
              const raw = JSON.parse(e.payload) as {
                type?: string;
                text?: string;
                key?: string;
              };
              if (raw.type === "text" && raw.text) {
                await s.sendKeyboardText(raw.text);
                log(`isync keyboard text (${raw.text.length} chars)`);
                return;
              }
              if (raw.type === "key" && raw.key) {
                await s.sendKeyboardKey(
                  raw.key as
                    | "enter"
                    | "backspace"
                    | "tab"
                    | "escape"
                    | "arrow_left"
                    | "arrow_right"
                    | "arrow_up"
                    | "arrow_down"
                    | "delete",
                );
                log(`isync keyboard key ${raw.key}`);
                return;
              }
              log(`isync keyboard ignored: ${e.payload}`);
            } catch (err) {
              log(`isync keyboard failed: ${String(err)}`);
            }
          })();
        }),
      );
      unsubs.push(
        await listen("isync-screenshot", () => {
          void onScreenshotRef.current();
        }),
      );
      unsubs.push(
        await listen<string>("isync-mirror", (e) => {
          const action = (e.payload || "").trim().toLowerCase();
          if (action === "start") void onStartMirrorRef.current();
          else if (action === "stop") void onStopMirrorRef.current();
          else log(`isync mirror ignored: ${e.payload}`);
        }),
      );
      unsubs.push(
        await listen("isync-escrcpy", () => {
          void onOpenEscrcpyRef.current();
        }),
      );
      unsubs.push(
        await listen<string>("isync-peer", (e) => {
          const deviceId = (e.payload || "").trim();
          if (!deviceId) return;
          setActivePeerId(deviceId);
          sessionRef.current?.setActivePeer(deviceId);
          log(`isync peer → ${deviceId}`);
        }),
      );
      unsubs.push(
        await listen<string>("isync-notes", (e) => {
          void (async () => {
            try {
              const raw = JSON.parse(e.payload) as {
                title?: string;
                body?: string;
              };
              const title = (raw.title ?? "").trim();
              if (!title && !(raw.body ?? "").trim()) {
                log(`isync notes ignored: ${e.payload}`);
                return;
              }
              const {
                notes: next,
                note,
                pending,
              } = upsertLocalNote({
                title: title || "Untitled",
                body: raw.body ?? "",
              });
              setNotes(next);
              const s = sessionRef.current;
              if (s && liveRef.current) {
                try {
                  await s.sendNoteUpsert(note);
                  clearPendingNoteOps(
                    pending.filter(
                      (p) =>
                        !(p.op === "upsert" && p.note.id === note.id) &&
                        !(p.op === "delete" && p.id === note.id),
                    ),
                  );
                } catch (err) {
                  log(`isync notes sync queued: ${String(err)}`);
                }
              }
              log(`isync notes → ${note.title}`);
              toast(`Note saved: ${note.title}`, "ok");
            } catch (err) {
              log(`isync notes failed: ${String(err)}`);
            }
          })();
        }),
      );
      unsubs.push(
        await listen<string>("isync-file", (e) => {
          void (async () => {
            const s = sessionRef.current;
            if (!s) return;
            const path = (e.payload || "").trim();
            if (!path) return;
            try {
              const dataBase64 = await invoke<string>("read_file_base64", {
                path,
              });
              const data = fromBase64(dataBase64);
              if (data.byteLength > MAX_CHUNKED_FILE_BYTES) {
                log(`isync file too large: ${path}`);
                toast("File too large", "err");
                return;
              }
              const name =
                path.replace(/\\/g, "/").split("/").pop() || "file.bin";
              await s.sendFile({
                name,
                mimeType: "application/octet-stream",
                data,
              });
              log(`isync file → ${name} (${data.byteLength} B)`);
              toast(`Sent ${name}`, "ok");
            } catch (err) {
              log(`isync file failed: ${String(err)}`);
              toast("Send file failed", "err");
            }
          })();
        }),
      );
      unsubs.push(
        await listen<string>("isync-remote", (e) => {
          void (async () => {
            try {
              const raw = JSON.parse(e.payload) as {
                shell?: string;
                command?: string;
              };
              const shell = (raw.shell ?? "").trim();
              const command = (raw.command ?? "").trim();
              if (!command || (shell !== "termux" && shell !== "pwsh")) {
                log(`isync remote ignored: ${e.payload}`);
                return;
              }
              if (shell === "termux") {
                const s = sessionRef.current;
                if (!s || !liveRef.current) {
                  log("isync remote termux: phone not connected");
                  toast("Phone not connected", "err");
                  return;
                }
                const requestId = crypto
                  .randomUUID()
                  .replace(/-/g, "")
                  .slice(0, 16);
                await s.sendRemoteCommand({
                  requestId,
                  shell: "termux",
                  command,
                  timeoutMs: 30_000,
                });
                log(`isync remote termux → phone: ${command}`);
                toast("Termux command sent", "ok");
                return;
              }
              // pwsh: run locally (same path as inbound remote_command from phone)
              if (!settingsRef.current.allowRemotePwsh) {
                log("isync remote pwsh denied (enable in Settings)");
                toast("Remote PowerShell blocked — enable in Settings", "err");
                return;
              }
              const result = await invoke<ShellResult>("run_pwsh", {
                command,
                timeoutMs: 30_000,
              });
              log(
                `isync remote pwsh ${result.ok ? "ok" : "fail"} exit=${result.exitCode ?? "?"}`,
              );
              setCmdOutput(
                [result.stdout, result.stderr].filter(Boolean).join("\n") ||
                  `(exit ${result.exitCode ?? "?"})`,
              );
              toast(
                result.ok ? "PowerShell done" : "PowerShell failed",
                result.ok ? "ok" : "err",
              );
            } catch (err) {
              log(`isync remote failed: ${String(err)}`);
              toast("Remote command failed", "err");
            }
          })();
        }),
      );
    })();
    return () => {
      for (const u of unsubs) u();
    };
  }, [log, pushHistory, toast]);

  // Publish peers/notes snapshot for the loopback isync control plane.
  useEffect(() => {
    const s = sessionRef.current;
    const snap = {
      activePeerId,
      activePeerPath,
      relayEnabled,
      allowRemotePwsh: settingsRef.current.allowRemotePwsh,
      peers: peers.map((p) => {
        const batt = s?.deviceStatusFor(p.deviceId);
        return {
          deviceId: p.deviceId,
          name: p.name,
          label: p.label,
          color: p.color,
          connected:
            s?.connIdFor(p.deviceId) !== undefined ||
            (live && p.deviceId === activePeerId) ||
            Boolean(relays.get(p.deviceId)?.isReady),
          rttMs: s?.rttFor(p.deviceId) ?? null,
          batteryPercent: batt?.batteryPercent ?? null,
          charging: batt?.charging ?? null,
        };
      }),
      notes: notes.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        updatedAt: n.updatedAt,
      })),
      clipboardHistory: listSharedClipboardHistory().map((e) => ({
        id: e.id,
        text: e.text,
        updatedAt: e.updatedAt,
      })),
      media: (() => {
        if (!settings.showPhoneMedia || !activePeerId) return null;
        const reading = s?.mediaStateFor(activePeerId);
        if (!reading) return null;
        return {
          title: reading.title,
          artist: reading.artist,
          album: reading.album,
          playback: reading.playback,
          volumePercent: reading.volumePercent ?? null,
          ts: reading.ts,
        };
      })(),
      messages: settings.showPhoneMessages
        ? messageThreadsRef.current.map((row) => ({
            id: row.id,
            address: row.address,
            snippet: row.snippet,
            date: row.date,
            unread: row.unread,
            kind: row.kind,
            source: row.source,
          }))
        : [],
      calls: settings.showPhoneCalls
        ? callHistoryRef.current.map((row) => ({
            id: row.id,
            number: row.number,
            name: row.name,
            date: row.date,
            durationSec: row.durationSec,
            kind: row.kind,
          }))
        : [],
      lastLocation: settings.showPhoneLocation
        ? lastLocationRef.current
        : {
            requestId: lastLocationRef.current?.requestId ?? "",
            error: "show phone location is off",
            ts: lastLocationRef.current?.ts ?? 0,
          },
      lastCamera: settings.showPhoneCamera
        ? lastCameraRef.current
        : {
            requestId: lastCameraRef.current?.requestId ?? "",
            error: "show phone camera is off",
            ts: lastCameraRef.current?.ts ?? 0,
          },
      phoneQuickState: (() => {
        if (!activePeerId) return null;
        const reading = s?.phoneQuickStateFor(activePeerId);
        if (!reading) return null;
        return {
          torch: reading.torch,
          dnd: reading.dnd,
          ringerMode: reading.ringerMode,
          volumePercent: reading.volumePercent ?? null,
          brightnessPercent: reading.brightnessPercent ?? null,
          dndAvailable: reading.dndAvailable ?? null,
          brightnessAvailable: reading.brightnessAvailable ?? null,
          ts: reading.ts,
        };
      })(),
    };
    // Prefer the live active RTT so isync status does not lag the badge.
    if (activePeerId && activeRttMs != null) {
      const row = snap.peers.find((p) => p.deviceId === activePeerId);
      if (row) row.rttMs = activeRttMs;
    }
    if (activePeerId && activeBattery) {
      const row = snap.peers.find((p) => p.deviceId === activePeerId);
      if (row) {
        row.batteryPercent = activeBattery.batteryPercent;
        row.charging = activeBattery.charging;
      }
    }
    void invoke("control_publish_snapshot", { snap }).catch((err) =>
      log(`control snapshot: ${String(err)}`),
    );

    const activePeer = peers.find((p) => p.deviceId === activePeerId);
    const activeName = activePeer ? peerDisplayName(activePeer) : "peer";
    const battPart = activeBattery
      ? ` · ${activeBattery.batteryPercent}%${activeBattery.charging ? " ⚡" : ""}`
      : "";
    const tooltip = peerReachable
      ? `involvex Sync · ${activeName}${battPart}`
      : "involvex Sync";
    void invoke("set_tray_tooltip", { tooltip }).catch(() => {
      /* tray may not be ready yet */
    });
  }, [
    peers,
    activePeerId,
    activePeerPath,
    activeRttMs,
    activeBattery,
    deviceStatusEpoch,
    mediaEpoch,
    phoneQuickEpoch,
    sensorEpoch,
    lastLocation,
    lastCamera,
    settings.showPhoneLocation,
    settings.showPhoneCamera,
    settings.showPhoneMedia,
    settings.showPhoneMessages,
    settings.showPhoneCalls,
    settings.allowRemotePwsh,
    callHistory,
    notes,
    history,
    live,
    lan?.status.peerConnected,
    lan?.status.listening,
    relays,
    relayEnabled,
    relayStatus,
    peerReachable,
    log,
  ]);

  /**
   * Replay the full notes/secrets/vault snapshot to one peer that just came
   * online. Clears pending ops whose ids were included once that peer gets them.
   */
  const catchUpSharedToPeer = useCallback(
    async (deviceId: string) => {
      const s = sessionRef.current;
      if (!s) return;
      try {
        const notesRaw = loadNotesRaw();
        const secretsRaw = loadSecretsRaw();
        const noteIds = new Set(notesRaw.map((n) => n.id));
        const secretIds = new Set(secretsRaw.map((sec) => sec.id));

        const vaultKey = await peekVaultKeyHex();
        let vaultSent = false;
        if (vaultKey) {
          try {
            await s.sendVaultKeyShareTo(deviceId, vaultKey);
            vaultSent = true;
          } catch (e) {
            log(
              `catch-up vault → ${deviceId}: ${e instanceof Error ? e.message : String(e)}`,
            );
          }
        }

        for (const note of notesRaw) {
          try {
            if (note.deleted) {
              await s.sendNoteDeleteTo(deviceId, {
                id: note.id,
                updatedAt: note.updatedAt,
              });
            } else {
              await s.sendNoteUpsertTo(deviceId, {
                id: note.id,
                title: note.title,
                body: note.body,
                updatedAt: note.updatedAt,
              });
            }
          } catch (e) {
            log(
              `catch-up note ${note.id} → ${deviceId}: ${e instanceof Error ? e.message : String(e)}`,
            );
            noteIds.delete(note.id);
          }
        }

        for (const sec of secretsRaw) {
          try {
            if (sec.deleted) {
              await s.sendSecretDeleteTo(deviceId, {
                id: sec.id,
                updatedAt: sec.updatedAt,
              });
            } else {
              await s.sendSecretUpsertTo(deviceId, {
                id: sec.id,
                updatedAt: sec.updatedAt,
                ciphertext: sec.ciphertext,
                nonce: sec.nonce,
                meta: { label: sec.label, kind: sec.kind },
              });
            }
          } catch (e) {
            log(
              `catch-up secret ${sec.id} → ${deviceId}: ${e instanceof Error ? e.message : String(e)}`,
            );
            secretIds.delete(sec.id);
          }
        }

        const historyRows = listSharedClipboardHistory();
        for (const row of historyRows) {
          try {
            await s.sendClipboardHistoryUpsertTo(deviceId, {
              id: row.id,
              text: row.text,
              updatedAt: row.updatedAt,
            });
          } catch (e) {
            log(
              `catch-up history ${row.id} → ${deviceId}: ${e instanceof Error ? e.message : String(e)}`,
            );
          }
        }

        clearPendingNoteOps(
          loadPendingNoteOps().filter((op) => {
            const id = op.op === "upsert" ? op.note.id : op.id;
            return !noteIds.has(id);
          }),
        );
        clearPendingSecretOps(
          loadPendingSecretOps().filter((op) => {
            if (op.op === "vault_key_share") return !vaultSent;
            const id = op.op === "upsert" ? op.secret.id : op.id;
            return !secretIds.has(id);
          }),
        );
        if (
          notesRaw.length > 0 ||
          secretsRaw.length > 0 ||
          vaultKey ||
          historyRows.length > 0
        ) {
          log(`catch-up shared state → ${deviceId}`);
        }
      } catch (e) {
        log(`catch-up failed: ${String(e)}`);
      }
    },
    [log],
  );
  catchUpSharedToPeerRef.current = catchUpSharedToPeer;

  const flushNotesAndSecrets = useCallback(async () => {
    const s = sessionRef.current;
    if (!s || !liveRef.current) return;
    try {
      const notePending = loadPendingNoteOps();
      const noteLeft = [];
      for (const op of notePending) {
        try {
          if (op.op === "upsert") await s.sendNoteUpsert(op.note);
          else await s.sendNoteDelete({ id: op.id, updatedAt: op.updatedAt });
        } catch {
          noteLeft.push(op);
        }
      }
      clearPendingNoteOps(noteLeft);

      const secretPending = loadPendingSecretOps();
      const secretLeft = [];
      for (const op of secretPending) {
        try {
          if (op.op === "vault_key_share") {
            await s.sendVaultKeyShare(op.keyHex);
          } else if (op.op === "upsert") {
            await s.sendSecretUpsert({
              id: op.secret.id,
              updatedAt: op.secret.updatedAt,
              ciphertext: op.secret.ciphertext,
              nonce: op.secret.nonce,
              meta: { label: op.secret.label, kind: op.secret.kind },
            });
          } else {
            await s.sendSecretDelete({ id: op.id, updatedAt: op.updatedAt });
          }
        } catch {
          secretLeft.push(op);
        }
      }
      clearPendingSecretOps(secretLeft);
    } catch (e) {
      log(`notes/secrets flush failed: ${String(e)}`);
    }
  }, [log]);

  useEffect(() => {
    if (live) void flushNotesAndSecrets();
  }, [live, flushNotesAndSecrets]);

  const keyboardReady = settings.sendKeysToPhone && live && phoneKeyboardActive;

  const flushOutboxToPeer = useCallback(
    async (deviceId: string) => {
      const s = sessionRef.current;
      if (!s) return;
      // Temporarily select the outbox peer so sendShareUrl/sendClipboard target it.
      const prev = s.activeDeviceId;
      s.setActivePeer(deviceId);
      try {
        const items = listOutbox(deviceId);
        for (const item of items) {
          try {
            if (item.kind === "share_url") {
              await s.sendShareUrl(item.text);
            } else {
              await s.sendClipboard(item.text, { force: true });
            }
            removeOutboxItem(item.id);
            log(`outbox flushed ${item.kind} → ${deviceId}`);
          } catch (e) {
            log(`outbox keep ${item.id}: ${String(e)}`);
            break;
          }
        }
      } finally {
        if (prev) s.setActivePeer(prev);
      }
    },
    [log],
  );
  flushOutboxToPeerRef.current = flushOutboxToPeer;

  // Away-from-home: when any relay room reports connected and that peer has no
  // LAN socket, push shared state + flush the text outbox.
  useEffect(() => {
    if (!relayStatus.startsWith("relay connected")) return;
    for (const p of peers) {
      if (sessionRef.current?.connIdFor(p.deviceId) !== undefined) continue;
      const client = relays.get(p.deviceId);
      if (!client?.isReady) continue;
      void catchUpSharedToPeer(p.deviceId);
      void flushOutboxToPeer(p.deviceId);
    }
  }, [relayStatus, peers, relays, catchUpSharedToPeer, flushOutboxToPeer]);

  const pushQueueBounded = (
    q: FolderSyncReady[],
    item: FolderSyncReady,
  ): boolean => {
    if (
      q.some(
        (x) =>
          x.path === item.path &&
          x.size === item.size &&
          x.mtimeMs === item.mtimeMs,
      )
    ) {
      return false;
    }
    if (q.length >= 40) q.shift();
    q.push(item);
    return true;
  };

  const enqueueFolderSync = useCallback(
    (item: FolderSyncReady) => {
      if (!settingsRef.current.folderSyncEnabled) return;
      if (
        isSynced(
          folderSyncLedgerRef.current,
          item.relativeName,
          item.size,
          item.mtimeMs,
        )
      ) {
        return;
      }
      if (item.size > MAX_CHUNKED_FILE_BYTES) {
        log(`folder sync skip ${item.relativeName} (${item.size} B > cap)`);
        return;
      }
      if (pushQueueBounded(folderSyncQueueRef.current, item)) {
        setFolderSyncStatus(`queued ${folderSyncQueueRef.current.length}`);
      }
    },
    [log],
  );

  const enqueueDriveSync = useCallback((item: FolderSyncReady) => {
    if (!settingsRef.current.driveSyncEnabled) return;
    if (
      isDriveSynced(
        driveSyncLedgerRef.current,
        item.relativeName,
        item.size,
        item.mtimeMs,
      )
    ) {
      return;
    }
    if (pushQueueBounded(driveSyncQueueRef.current, item)) {
      setDriveSyncStatus(`queued ${driveSyncQueueRef.current.length}`);
    }
  }, []);

  const enqueueWatchItem = useCallback(
    (item: FolderSyncReady) => {
      enqueueFolderSync(item);
      enqueueDriveSync(item);
    },
    [enqueueDriveSync, enqueueFolderSync],
  );

  const drainFolderSyncQueue = useCallback(async () => {
    if (folderSyncBusyRef.current) return;
    if (!settingsRef.current.folderSyncEnabled) return;
    folderSyncBusyRef.current = true;
    try {
      while (folderSyncQueueRef.current.length > 0) {
        if (!liveRef.current || !sessionRef.current) {
          setFolderSyncStatus(
            `queued ${folderSyncQueueRef.current.length} (offline)`,
          );
          break;
        }
        const item = folderSyncQueueRef.current[0];
        if (
          isSynced(
            folderSyncLedgerRef.current,
            item.relativeName,
            item.size,
            item.mtimeMs,
          )
        ) {
          folderSyncQueueRef.current.shift();
          continue;
        }
        setFolderSyncStatus(`sending ${item.relativeName}`);
        try {
          const root = folderSyncRootRef.current;
          const payload = await invoke<SyncFilePayload>("read_sync_file", {
            path: item.path,
            root,
          });
          if (payload.size > MAX_CHUNKED_FILE_BYTES) {
            log(`folder sync skip ${payload.relativeName} (too large)`);
            folderSyncQueueRef.current.shift();
            continue;
          }
          const data = fromBase64(payload.dataBase64);
          const contentHash = hashBytes(data);
          const peerTwoWay =
            peerFolderSyncRef.current != null &&
            isFreshFolderSyncStatus(peerFolderSyncRef.current.ts) &&
            peerFolderSyncRef.current.twoWayEnabled;
          const syncMode = resolveFolderSyncMode({
            localEnabled: settingsRef.current.folderSyncEnabled,
            localTwoWayEnabled: settingsRef.current.folderSyncTwoWayEnabled,
            peerTwoWayEnabled: peerTwoWay,
          });
          const baseline =
            syncMode === "two-way"
              ? baselineFor(folderSyncLedgerRef.current, payload.relativeName)
              : null;
          await sessionRef.current.sendFile({
            name: payload.name,
            mimeType: payload.mimeType || "application/octet-stream",
            data,
            relativePath: payload.relativePath || payload.relativeName,
            ...(syncMode === "two-way"
              ? {
                  folderSyncMode: syncMode,
                  hash: contentHash,
                  syncBaseHash: baseline?.hash,
                  mtimeMs: payload.mtimeMs,
                }
              : {}),
          });
          folderSyncLedgerRef.current = markSynced(
            folderSyncLedgerRef.current,
            payload.relativeName,
            payload.size,
            payload.mtimeMs,
            syncMode === "two-way" ? contentHash : undefined,
          );
          folderSyncQueueRef.current.shift();
          setFolderSyncLast(payload.relativePath || payload.relativeName);
          log(
            `folder sync → ${payload.relativePath || payload.relativeName} (${payload.size} B)`,
          );
          toast(`Synced ${payload.relativePath || payload.relativeName}`, "ok");
        } catch (e) {
          log(`folder sync failed ${item.relativeName}: ${String(e)}`);
          setFolderSyncStatus(
            `error · queued ${folderSyncQueueRef.current.length}: ${String(e)}`,
          );
          break;
        }
      }
      if (folderSyncQueueRef.current.length === 0) {
        setFolderSyncStatus(
          settingsRef.current.folderSyncEnabled ? "watching" : "off",
        );
      }
    } finally {
      folderSyncBusyRef.current = false;
    }
  }, [log, toast]);

  const drainDriveSyncQueue = useCallback(async () => {
    if (driveSyncBusyRef.current) return;
    if (!settingsRef.current.driveSyncEnabled) return;
    driveSyncBusyRef.current = true;
    try {
      while (driveSyncQueueRef.current.length > 0) {
        const item = driveSyncQueueRef.current[0];
        if (
          isDriveSynced(
            driveSyncLedgerRef.current,
            item.relativeName,
            item.size,
            item.mtimeMs,
          )
        ) {
          driveSyncQueueRef.current.shift();
          continue;
        }
        setDriveSyncStatus(`uploading ${item.relativeName}`);
        try {
          const result = await uploadFileToDrive({
            path: item.path,
            name: item.relativeName,
            parentId: settingsRef.current.driveSyncFolderId,
          });
          if (!result.ok) {
            log(`drive sync failed ${item.relativeName}: ${result.detail}`);
            setDriveSyncStatus(
              `error · queued ${driveSyncQueueRef.current.length}`,
            );
            break;
          }
          driveSyncLedgerRef.current = markDriveSynced(
            driveSyncLedgerRef.current,
            item.relativeName,
            item.size,
            item.mtimeMs,
            result.fileId,
          );
          driveSyncQueueRef.current.shift();
          setDriveSyncLast(item.relativeName);
          log(`drive sync → ${item.relativeName}`);
          toast(`Drive: ${item.relativeName}`, "ok");
        } catch (e) {
          log(`drive sync failed ${item.relativeName}: ${String(e)}`);
          setDriveSyncStatus(
            `error · queued ${driveSyncQueueRef.current.length}`,
          );
          break;
        }
      }
      if (driveSyncQueueRef.current.length === 0) {
        setDriveSyncStatus(
          settingsRef.current.driveSyncEnabled ? "watching" : "off",
        );
      }
    } finally {
      driveSyncBusyRef.current = false;
    }
  }, [log, toast]);

  const scanFolderSync = useCallback(async () => {
    const dir = settingsRef.current.folderSyncDir.trim();
    if (!dir) return;
    try {
      const files = await invoke<SyncFileInfo[]>("list_sync_files", { dir });
      for (const f of files) {
        enqueueWatchItem({
          path: f.path,
          relativeName: f.relativeName,
          relativePath: f.relativePath || f.relativeName,
          size: f.size,
          mtimeMs: f.mtimeMs,
        });
      }
      void drainFolderSyncQueue();
      void drainDriveSyncQueue();
    } catch (e) {
      log(`folder sync scan: ${String(e)}`);
    }
  }, [drainDriveSyncQueue, drainFolderSyncQueue, enqueueWatchItem, log]);

  // Publish folder-sync opt-in so the peer can resolve two-way consent.
  useEffect(() => {
    if (!session || !live) return;
    const push = () => {
      void session
        .sendFolderSyncStatus({
          enabled: settingsRef.current.folderSyncEnabled,
          twoWayEnabled: settingsRef.current.folderSyncTwoWayEnabled,
        })
        .catch(() => {
          /* peer not paired yet */
        });
    };
    push();
    const id = window.setInterval(push, 60_000);
    return () => window.clearInterval(id);
  }, [
    session,
    live,
    settings.folderSyncEnabled,
    settings.folderSyncTwoWayEnabled,
  ]);

  const onProbeDrive = useCallback(async () => {
    setDriveSyncStatus("probing…");
    const probe = await probeGws();
    if (probe.status === "ok") {
      setDriveSyncStatus(
        settingsRef.current.driveSyncEnabled ? "watching" : "connected",
      );
      toast("gws Drive OK", "ok");
      log(`gws probe: ${probe.detail}`);
    } else if (probe.status === "missing") {
      setDriveSyncStatus("gws missing");
      toast("gws not on PATH", "err");
      log(`gws probe missing: ${probe.detail}`);
    } else if (probe.status === "auth") {
      setDriveSyncStatus("auth needed");
      toast("gws auth needed — run gws auth login -s drive", "err");
      log(`gws probe auth: ${probe.detail}`);
    } else {
      setDriveSyncStatus("error");
      toast(probe.detail, "err");
      log(`gws probe error: ${probe.detail}`);
    }
  }, [log, toast]);

  /**
   * Load one Drive listing page. `crumbs` is the folder path (last = current).
   * Overlapping calls are dropped so a slow response cannot overwrite a newer
   * one (folder drill-down and page flips race otherwise).
   */
  const loadDrivePage = useCallback(
    async (
      crumbs: DriveBrowser["crumbs"],
      token: string | undefined,
      tokenStack: Array<string | undefined>,
    ) => {
      const seq = ++driveLoadSeqRef.current;
      const folderId =
        crumbs.length > 0 ? crumbs[crumbs.length - 1].id : undefined;
      setDriveBrowser((prev) => ({ ...prev, busy: true, error: "" }));
      const result = await listDriveFiles({
        folderId,
        pageSize: DRIVE_PAGE_SIZE_DEFAULT,
        pageToken: token,
      });
      if (seq !== driveLoadSeqRef.current) return;
      if (!result.ok) {
        setDriveBrowser((prev) => ({
          ...prev,
          busy: false,
          error: result.detail,
        }));
        log(`drive list: ${result.detail}`);
        toast(result.detail.slice(0, 120), "err");
        return;
      }
      const syncedIds = new Set<string>();
      for (const entry of result.files) {
        if (hasDriveFileId(driveSyncLedgerRef.current, entry.id)) {
          syncedIds.add(entry.id);
        }
      }
      setDriveBrowser({
        crumbs,
        ...(token ? { token } : {}),
        tokenStack,
        files: result.files,
        syncedIds,
        ...(result.nextPageToken ? { nextToken: result.nextPageToken } : {}),
        started: true,
        busy: false,
        error: "",
      });
      log(`drive list ${folderId ?? "root"}: ${result.files.length} item(s)`);
    },
    [log, toast],
  );

  const onOpenDriveBrowser = useCallback(() => {
    const raw = settingsRef.current.driveSyncFolderId.trim();
    const folderId = normalizeDriveFolderId(raw);
    if (raw && !folderId) {
      toast("Invalid Drive folder id — showing My Drive root", "err");
      log(`drive folder id invalid: ${raw.slice(0, 60)}`);
      void loadDrivePage([], undefined, []);
      return;
    }
    void loadDrivePage(
      folderId ? [{ id: folderId, name: "sync folder" }] : [],
      undefined,
      [],
    );
  }, [loadDrivePage, log, toast]);

  const onDriveRoot = useCallback(() => {
    void loadDrivePage([], undefined, []);
  }, [loadDrivePage]);

  const onRefreshDriveBrowser = useCallback(() => {
    void loadDrivePage(
      driveBrowser.crumbs,
      driveBrowser.token,
      driveBrowser.tokenStack,
    );
  }, [
    driveBrowser.crumbs,
    driveBrowser.token,
    driveBrowser.tokenStack,
    loadDrivePage,
  ]);

  const onDriveListOrRefresh = useCallback(() => {
    if (driveBrowser.started) {
      onRefreshDriveBrowser();
      return;
    }
    onOpenDriveBrowser();
  }, [driveBrowser.started, onOpenDriveBrowser, onRefreshDriveBrowser]);

  const onDriveUp = useCallback(() => {
    void loadDrivePage(driveBrowser.crumbs.slice(0, -1), undefined, []);
  }, [driveBrowser.crumbs, loadDrivePage]);

  const onDriveEnter = useCallback(
    (entry: DriveFileEntry) => {
      void loadDrivePage(
        [...driveBrowser.crumbs, { id: entry.id, name: entry.name }],
        undefined,
        [],
      );
    },
    [driveBrowser.crumbs, loadDrivePage],
  );

  const onDriveNewer = useCallback(() => {
    if (driveBrowser.tokenStack.length === 0) return;
    const stack = driveBrowser.tokenStack.slice(0, -1);
    const token = driveBrowser.tokenStack[driveBrowser.tokenStack.length - 1];
    void loadDrivePage(driveBrowser.crumbs, token, stack);
  }, [driveBrowser.crumbs, driveBrowser.tokenStack, loadDrivePage]);

  const onDriveOlder = useCallback(() => {
    if (!driveBrowser.nextToken) return;
    void loadDrivePage(driveBrowser.crumbs, driveBrowser.nextToken, [
      ...driveBrowser.tokenStack,
      driveBrowser.token,
    ]);
  }, [
    driveBrowser.crumbs,
    driveBrowser.nextToken,
    driveBrowser.token,
    driveBrowser.tokenStack,
    loadDrivePage,
  ]);

  const onOpenDriveEntry = useCallback(
    async (entry: DriveFileEntry) => {
      try {
        await openDriveFile(entry.id);
        log(`opened drive file ${entry.name}`);
      } catch (e) {
        log(`open drive file failed: ${String(e)}`);
        toast("Could not open in browser", "err");
      }
    },
    [log, toast],
  );

  const onUseDriveFolderAsSync = useCallback(() => {
    const current = driveBrowser.crumbs[driveBrowser.crumbs.length - 1];
    const next = saveSettings({ driveSyncFolderId: current?.id ?? "" });
    setSettings(next);
    log(`drive sync folder → ${current?.id || "My Drive root"}`);
    toast(
      current?.id
        ? "Sync folder set to this Drive folder"
        : "Sync folder = My Drive root",
      "ok",
    );
  }, [driveBrowser.crumbs, log, toast]);

  useEffect(() => {
    let cancelled = false;
    const watchEnabled =
      settings.folderSyncEnabled || settings.driveSyncEnabled;
    void (async () => {
      if (!watchEnabled) {
        try {
          await invoke("stop_folder_sync");
        } catch {
          /* ignore */
        }
        if (!cancelled) {
          if (!settings.folderSyncEnabled) setFolderSyncStatus("off");
          if (!settings.driveSyncEnabled) setDriveSyncStatus("off");
        }
        return;
      }
      const dir =
        settings.folderSyncDir.trim() || "I:\\Downloads\\Involvex-Sync";
      folderSyncRootRef.current = dir;
      try {
        const root = await invoke<string>("start_folder_sync", { dir });
        if (cancelled) return;
        folderSyncRootRef.current = root;
        if (settings.folderSyncEnabled) setFolderSyncStatus("watching");
        if (settings.driveSyncEnabled) setDriveSyncStatus("watching");
        log(
          `folder watch ${root} (phone=${settings.folderSyncEnabled} drive=${settings.driveSyncEnabled})`,
        );
        await scanFolderSync();
      } catch (e) {
        if (!cancelled) {
          if (settings.folderSyncEnabled) setFolderSyncStatus("error");
          if (settings.driveSyncEnabled) setDriveSyncStatus("error");
          log(`folder sync start: ${String(e)}`);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    settings.folderSyncEnabled,
    settings.driveSyncEnabled,
    settings.folderSyncDir,
    log,
    scanFolderSync,
  ]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listen<FolderSyncReady>("folder-sync-ready", (e) => {
      enqueueWatchItem(e.payload);
      void drainFolderSyncQueue();
      void drainDriveSyncQueue();
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, [drainDriveSyncQueue, drainFolderSyncQueue, enqueueWatchItem]);

  useEffect(() => {
    if (!live) return;
    void drainFolderSyncQueue();
  }, [live, drainFolderSyncQueue]);

  useEffect(() => {
    if (!settings.driveSyncEnabled) return;
    void drainDriveSyncQueue();
  }, [settings.driveSyncEnabled, drainDriveSyncQueue]);

  async function onAcceptPair(): Promise<void> {
    if (!session || !pendingPair || pairAwaitingPhone) return;
    // Do not savePeer yet — wait for the phone's pair-confirm after SAS.
    try {
      await session.acceptPair(
        pendingPair,
        lan?.ip ?? undefined,
        lan?.port || DEFAULT_PORT,
        { awaitConfirm: true },
      );
    } catch (e) {
      log(`accept failed: ${String(e)}`);
      toast("Could not reach the device to accept", "err");
      return;
    }
    setPairAwaitingPhone(true);
    log(
      `SAS accepted for ${pendingPair.device.name} — waiting for phone confirm`,
    );
    toast("Waiting for phone to confirm the code…", "info");
  }

  async function onRejectPair(): Promise<void> {
    if (!session || !pendingPair) return;
    await session.rejectPair(pendingPair, "codes differ");
    setPendingPair(null);
    setPairAwaitingPhone(false);
    log("pair rejected (codes differ)");
    toast("Pair rejected", "info");
  }

  async function onPairPaste(): Promise<void> {
    const parsed = parsePairingQr(pairPaste.trim());
    if (!parsed) {
      log("invalid pairing payload");
      toast("Invalid pairing JSON", "err");
      return;
    }
    const next: StoredPeer = {
      deviceId: parsed.device.deviceId,
      name: parsed.device.name,
      deviceType: parsed.device.type,
      ed25519PublicKey: parsed.device.ed25519PublicKey,
      x25519PublicKey: parsed.device.x25519PublicKey,
    };
    await savePeer(next);
    upsertPeer(next, true);
    log(`paired with ${next.name} (${deviceFingerprint(parsed.device)})`);
    toast(`Paired with ${next.name} — wait for Connect on phone`, "ok");
  }

  async function onSendClipboard(): Promise<void> {
    if (!session) {
      toast("Phone not connected", "err");
      return;
    }
    try {
      const text = await readText();
      if (text) {
        // Clipboard sync never auto-opens URLs — peer clipboard + history only.
        // force: explicit Send must not be dropped by the echo LoopGuard.
        await session.sendClipboard(text, { force: true });
        pushHistory(text, "out");
        log("sent clipboard text");
        toast("Clipboard sent", "ok");
        return;
      }
      // Text empty — try image (matches phone Send clipboard behavior).
      try {
        const img = await readImage();
        const size = await img.size();
        const rgba = await img.rgba();
        const encoded = await encodeRgbaClipboardImage(
          rgba,
          size.width,
          size.height,
        );
        await session.sendClipboardImage(encoded, { force: true });
        pushHistory("[Image]", "out", { kind: "image" });
        log("sent clipboard image");
        toast("Clipboard image sent", "ok");
        return;
      } catch {
        /* no image either */
      }
      log("clipboard empty");
      toast("Clipboard empty", "err");
    } catch (e) {
      const peerId = session.activeDeviceId;
      if (peerId) {
        try {
          const text = await readText();
          if (text) {
            enqueueOutbox(peerId, "clipboard", text);
            log(`send clipboard: ${String(e)} — queued`);
            toast("Queued until phone reconnects", "info");
            return;
          }
        } catch {
          /* fall through */
        }
      }
      log(`send clipboard: ${String(e)}`);
      toast("Send failed", "err");
    }
  }
  sendClipboardRef.current = onSendClipboard;

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listen("tray-send-clipboard", () => {
      void sendClipboardRef.current();
    }).then((fn) => {
      unlisten = fn;
    });
    return () => unlisten?.();
  }, []);

  // Auto clipboard sync: poll OS clipboard while Live + setting on.
  // Text ~450ms; images ~2s and only call rgba() when size changes — a
  // full RGBA read every tick with a large screenshot held multi-GB in WebView2.
  useEffect(() => {
    if (!settings.autoClipboardSync) return;
    const MAX_RAW_RGBA_BYTES = 32 * 1024 * 1024;
    let lastText = "";
    let lastImageSizeKey = "";
    let seeded = false;
    let textBusy = false;
    let imageBusy = false;
    let stopped = false;
    let skippedHugeLogged = false;

    const sizeKey = (width: number, height: number) => `${width}x${height}`;

    const snapshotKeys = async (): Promise<void> => {
      try {
        lastText = (await readText()) ?? "";
      } catch {
        lastText = "";
      }
      if (settingsRef.current.autoClipboardImages) {
        try {
          const img = await readImage();
          const size = await img.size();
          const rawBytes = size.width * size.height * 4;
          if (rawBytes > MAX_RAW_RGBA_BYTES) {
            lastImageSizeKey = sizeKey(size.width, size.height);
            if (!skippedHugeLogged) {
              log(
                `auto clipboard image skip: ${size.width}x${size.height} exceeds ${MAX_RAW_RGBA_BYTES} raw bytes`,
              );
              skippedHugeLogged = true;
            }
          } else {
            lastImageSizeKey = sizeKey(size.width, size.height);
          }
        } catch {
          lastImageSizeKey = "";
        }
      }
      seeded = true;
    };

    const tickText = async () => {
      if (stopped || textBusy) return;
      if (!liveRef.current || !sessionRef.current) return;
      const cfg = settingsRef.current;
      if (!cfg.autoClipboardSync) return;
      if (!seeded) {
        await snapshotKeys();
        return;
      }
      textBusy = true;
      try {
        let text = "";
        try {
          text = (await readText()) ?? "";
        } catch {
          text = "";
        }
        if (text && text !== lastText) {
          lastText = text;
          lastImageSizeKey = "";
          // Local OTP copies are remembered on the loop guard so they are
          // neither sent to the phone nor written into shared history.
          if (
            sessionRef.current.loop.shouldSkipOutbound(
              text,
              sessionRef.current.local.deviceId,
            )
          ) {
            log("auto clipboard skip (local copy)");
            return;
          }
          // Clipboard sync never auto-opens URLs — rules may skip or route only.
          const decision = evaluateClipboardRules(clipboardRulesRef.current, {
            kind: "text",
            text,
          });
          if (decision.action === "skip") {
            log(`auto clipboard skip (${decision.reason})`);
            if (
              decision.reason === "invalid clipboard rule regex" ||
              decision.reason === "clipboard rule has no target peer"
            ) {
              toast(`Clipboard not sent: ${decision.reason}`, "err");
            }
            return;
          }
          if (decision.action === "route") {
            try {
              await sessionRef.current.sendClipboardTo(
                decision.targetPeerId,
                text,
              );
              pushHistory(text, "out");
              log(`auto clipboard text → ${decision.targetPeerId}`);
            } catch (e) {
              log(`auto clipboard route failed: ${String(e)}`);
              toast(`Clipboard not sent: ${String(e)}`, "err");
            }
            return;
          }
          await sessionRef.current.sendClipboard(text);
          pushHistory(text, "out");
          log("auto clipboard text → phone");
        }
      } catch (e) {
        log(`auto clipboard: ${String(e)}`);
      } finally {
        textBusy = false;
      }
    };

    const tickImage = async () => {
      if (stopped || imageBusy) return;
      if (!liveRef.current || !sessionRef.current) return;
      const cfg = settingsRef.current;
      if (!cfg.autoClipboardSync || !cfg.autoClipboardImages) return;
      if (!seeded) return;
      imageBusy = true;
      try {
        const img = await readImage();
        const size = await img.size();
        const key = sizeKey(size.width, size.height);
        if (key === lastImageSizeKey) return;
        const rawBytes = size.width * size.height * 4;
        if (rawBytes > MAX_RAW_RGBA_BYTES) {
          lastImageSizeKey = key;
          if (!skippedHugeLogged) {
            log(
              `auto clipboard image skip: ${size.width}x${size.height} exceeds ${MAX_RAW_RGBA_BYTES} raw bytes`,
            );
            skippedHugeLogged = true;
          }
          return;
        }
        const ruleDecision = evaluateClipboardRules(clipboardRulesRef.current, {
          kind: "image",
          rawBytes,
        });
        if (ruleDecision.action === "skip") {
          lastImageSizeKey = key;
          log(`auto clipboard image skip (${ruleDecision.reason})`);
          if (ruleDecision.reason === "clipboard rule has no target peer") {
            toast(`Clipboard not sent: ${ruleDecision.reason}`, "err");
          }
          return;
        }
        const rgba = await img.rgba();
        lastImageSizeKey = key;
        lastText = "";
        skippedHugeLogged = false;
        const encoded = await encodeRgbaClipboardImage(
          rgba,
          size.width,
          size.height,
        );
        if (ruleDecision.action === "route") {
          try {
            await sessionRef.current.sendClipboardImage(encoded, {
              toPeerId: ruleDecision.targetPeerId,
            });
            pushHistory("[Image]", "out", { kind: "image" });
            log(`auto clipboard image → ${ruleDecision.targetPeerId}`);
          } catch (e) {
            log(`auto clipboard image route failed: ${String(e)}`);
            toast(`Clipboard image not sent: ${String(e)}`, "err");
          }
          return;
        }
        await sessionRef.current.sendClipboardImage(encoded);
        pushHistory("[Image]", "out", { kind: "image" });
        log("auto clipboard image → phone");
      } catch {
        /* no image on clipboard */
      } finally {
        imageBusy = false;
      }
    };

    void snapshotKeys();
    const textId = window.setInterval(() => {
      void tickText();
    }, 450);
    const imageId = window.setInterval(() => {
      void tickImage();
    }, 2_000);
    return () => {
      stopped = true;
      window.clearInterval(textId);
      window.clearInterval(imageId);
    };
  }, [
    settings.autoClipboardSync,
    settings.autoClipboardImages,
    log,
    pushHistory,
    toast,
  ]);

  /** Add or refresh one pairing in the list; `active` makes it the send target. */
  function upsertPeer(next: StoredPeer, active = true): void {
    setPeers((prev) => {
      const idx = prev.findIndex((p) => p.deviceId === next.deviceId);
      const list =
        idx >= 0
          ? prev.map((p, i) => (i === idx ? { ...p, ...next } : p))
          : [...prev, next];
      return list;
    });
    if (active) setActivePeerId(next.deviceId);
  }

  async function onUnpair(deviceId?: string): Promise<void> {
    const target = deviceId ?? activePeerId;
    if (!target) return;
    // Look up the socket before removing the peer — that drops the mapping.
    const connId = session?.connIdFor(target);
    await removePeer(target);
    if (connId !== undefined) {
      try {
        await invoke("ws_close", { connId });
      } catch (e) {
        log(`close socket: ${String(e)}`);
      }
    }
    setPeers((prev) => {
      const list = prev.filter((p) => p.deviceId !== target);
      setActivePeerId((current) =>
        current === target ? (list[0]?.deviceId ?? null) : current,
      );
      return list;
    });
    session?.removePeer(target);
    log(`unpaired ${target}`);
    toast("Device removed", "info");
  }

  async function onUnpairAll(): Promise<void> {
    await clearPeers();
    try {
      const conns = await invoke<Array<{ connId: number }>>("ws_conns");
      for (const c of conns) {
        try {
          await invoke("ws_close", { connId: c.connId });
        } catch {
          /* already gone */
        }
      }
    } catch (e) {
      log(`close sockets: ${String(e)}`);
    }
    setPeers([]);
    setActivePeerId(null);
    session?.clearPeer();
    log("all peers cleared");
    toast("All devices removed", "info");
  }

  async function onFirewall(): Promise<void> {
    try {
      const msg = await invoke<string>("ensure_firewall_rule");
      setFirewallMsg(msg);
      log(msg);
      toast(msg, "ok");
    } catch (e) {
      const msg = String(e);
      setFirewallMsg(msg);
      log(msg);
      toast(msg, "err");
    }
  }

  function onRelayToggle(): void {
    const next = !relayEnabled;
    setRelayEnabled(next);
    saveSettings({ relayEnabled: next });
    log(next ? "relay starting…" : "relay stopped");
  }

  async function onSendLinkRelayAware(): Promise<void> {
    if (!session) return;
    const url = parseAllowedUrl(sendUrl);
    if (!url) {
      log("url not allowed");
      toast("URL not allowed", "err");
      return;
    }
    const atRaw = sendAtSeconds.trim();
    let timestampSeconds: number | undefined;
    if (atRaw) {
      const parsed = Number(atRaw);
      if (!Number.isFinite(parsed) || parsed < 0) {
        log("timestamp not allowed");
        toast("Start-at seconds must be 0 or more", "err");
        return;
      }
      timestampSeconds = Math.floor(parsed);
    }
    // sendBody already falls back to the relay when LAN is down.
    try {
      await session.sendShareUrl(url, timestampSeconds);
      pushHistory(url, "out");
      log(
        timestampSeconds != null
          ? `sent link ${url} @ ${timestampSeconds}s`
          : `sent link ${url}`,
      );
      toast("Link sent", "ok");
    } catch (e) {
      const peerId = session.activeDeviceId;
      if (peerId) {
        enqueueOutbox(peerId, "share_url", url);
        log(`send failed: ${String(e)} — queued`);
        toast("Queued until phone reconnects", "info");
      } else {
        log(`send failed: ${String(e)}`);
        toast("Send failed — phone not connected", "err");
      }
    }
  }

  async function onFindPhone(): Promise<void> {
    if (!session || !live) {
      toast("Phone not connected", "err");
      return;
    }
    try {
      await session.sendFindPhone();
      log("find phone sent");
      toast("Find phone sent", "ok");
    } catch (e) {
      log(`find phone: ${String(e)}`);
      toast("Find phone failed", "err");
    }
  }

  async function onPhoneControl(
    action: PhoneControlAction,
    percent?: number,
  ): Promise<void> {
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    try {
      await session.sendPhoneControl(action, percent);
      log(
        percent != null
          ? `phone ${action} ${percent}% → phone`
          : `phone ${action} → phone`,
      );
    } catch (e) {
      log(`phone control: ${String(e)}`);
      toast("Phone control failed", "err");
    }
  }

  function schedulePhonePercent(
    action: "volume_set" | "brightness_set",
    percent: number,
    timerRef: { current: number | null },
  ): void {
    if (timerRef.current != null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void onPhoneControl(action, percent);
    }, 180);
  }

  requestLocationRef.current = onRequestLocation;
  requestCameraRef.current = onRequestCamera;

  async function onRequestLocation(): Promise<void> {
    if (!settings.showPhoneLocation) {
      toast("Turn on Show phone location in Settings", "err");
      return;
    }
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    const requestId = `loc${Date.now().toString(16)}`.slice(0, 32);
    const pending = { requestId, ts: Date.now() };
    lastLocationRef.current = pending;
    setLastLocation(pending);
    setSensorEpoch((n) => n + 1);
    try {
      await session.sendLocationRequest({ requestId });
      log("location request → phone");
    } catch (e) {
      const next = {
        requestId,
        error: String(e),
        ts: Date.now(),
      };
      lastLocationRef.current = next;
      setLastLocation(next);
      setSensorEpoch((n) => n + 1);
      log(`location request: ${String(e)}`);
      toast("Location request failed", "err");
    }
  }

  async function onOpenLocationMap(): Promise<void> {
    const reading = lastLocationRef.current;
    if (reading?.lat == null || reading.lon == null) return;
    const raw = locationMapUrl(reading.lat, reading.lon);
    const url = parseAllowedUrl(raw);
    if (!url) {
      toast("Map URL rejected", "err");
      return;
    }
    try {
      await invoke("open_allowed_url", { url });
    } catch (e) {
      log(`open map: ${String(e)}`);
      toast("Could not open map", "err");
    }
  }

  async function onRequestCamera(): Promise<void> {
    if (!settings.showPhoneCamera) {
      toast("Turn on Show phone camera in Settings", "err");
      return;
    }
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    const requestId = `cam${Date.now().toString(16)}`.slice(0, 32);
    const pending = { requestId, ts: Date.now() };
    lastCameraRef.current = pending;
    setLastCamera(pending);
    setSensorEpoch((n) => n + 1);
    try {
      await session.sendCameraCapture({ requestId });
      log("camera capture → phone (prefers LAN)");
    } catch (e) {
      const next = {
        requestId,
        error: String(e),
        ts: Date.now(),
      };
      lastCameraRef.current = next;
      setLastCamera(next);
      setSensorEpoch((n) => n + 1);
      log(`camera request: ${String(e)}`);
      toast("Camera request failed", "err");
    }
  }

  async function onMediaControl(action: MediaControlAction): Promise<void> {
    if (!settings.showPhoneMedia) {
      toast("Turn on Show phone media in Settings", "err");
      return;
    }
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    try {
      await session.sendMediaControl(action);
      log(`media ${action} → phone`);
    } catch (e) {
      log(`media: ${String(e)}`);
      toast("Media control failed", "err");
    }
  }

  async function onSpeakPhone(): Promise<void> {
    const text = speakText.trim();
    if (!text) return;
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    try {
      await session.sendSpeakText(text);
      setSpeakText("");
      log(`speak → phone (${text.length} chars)`);
      toast("Speak sent", "ok");
    } catch (e) {
      log(`speak: ${String(e)}`);
      toast("Speak failed", "err");
    }
  }

  async function onNotificationReply(
    row: MirroredNotificationRow,
  ): Promise<void> {
    const text = (notificationReplyDrafts[row.id] ?? "").trim();
    if (!text || !row.notificationKey || !row.canReply) return;
    if (!settings.showPhoneNotifications) {
      toast("Phone notifications are off", "err");
      return;
    }
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    try {
      await session.sendNotificationReply(
        {
          notificationKey: row.notificationKey,
          text,
          packageName: row.packageName,
        },
        row.from,
      );
      setNotificationReplyDrafts((prev) => ({ ...prev, [row.id]: "" }));
      log(`notif reply → phone (${text.length} chars)`);
      toast("Reply sent", "ok");
    } catch (e) {
      log(`notif reply: ${String(e)}`);
      toast("Reply failed", "err");
    }
  }

  async function onNotificationAction(
    row: MirroredNotificationRow,
    action: { index: number; label: string },
  ): Promise<void> {
    if (!row.notificationKey) return;
    if (!settings.showPhoneNotifications) {
      toast("Phone notifications are off", "err");
      return;
    }
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    try {
      await session.sendNotificationAction(
        {
          notificationKey: row.notificationKey,
          actionIndex: action.index,
          label: action.label,
          packageName: row.packageName,
        },
        row.from,
      );
      log(`notif action → phone (${action.label})`);
      toast(`Action sent: ${action.label}`, "ok");
    } catch (e) {
      log(`notif action: ${String(e)}`);
      toast("Action failed", "err");
    }
  }

  async function onNotificationDismiss(
    row: MirroredNotificationRow,
  ): Promise<void> {
    if (!row.notificationKey) return;
    if (!settings.showPhoneNotifications) {
      toast("Phone notifications are off", "err");
      return;
    }
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    setMirroredNotifications((prev) =>
      removeMirroredNotification(prev, row.from, row.notificationKey ?? ""),
    );
    try {
      await session.sendNotificationDismiss(
        {
          notificationKey: row.notificationKey,
          packageName: row.packageName,
        },
        row.from,
      );
      log("notif dismiss → phone");
    } catch (e) {
      log(`notif dismiss: ${String(e)}`);
      toast("Dismiss failed", "err");
    }
  }

  async function onCopyNotificationCode(
    row: MirroredNotificationRow,
    code: string,
  ): Promise<void> {
    try {
      session?.loop.remember(code, row.from);
      await writeText(code);
      log("notif code copied");
      toast("Code copied", "ok");
    } catch (e) {
      log(`notif code copy: ${String(e)}`);
      toast("Copy failed", "err");
    }
  }

  async function refreshPhoneCalls(): Promise<void> {
    if (!settings.showPhoneCalls) {
      toast("Phone calls are off", "err");
      return;
    }
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    setCallBusy(true);
    try {
      await session.sendCallHistoryRequest({
        requestId: `ch-${Date.now()}`,
        offset: 0,
        limit: 12,
      });
    } catch (e) {
      setCallBusy(false);
      log(`call history: ${String(e)}`);
      toast("Call list failed", "err");
    }
  }

  async function dialPhoneFromPc(): Promise<void> {
    const number = callDialNumber.trim();
    if (!number) return;
    if (!settings.showPhoneCalls) {
      toast("Phone calls are off", "err");
      return;
    }
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    try {
      await session.sendCallDial({
        requestId: `cd-${Date.now()}`,
        number,
      });
      log("call dial requested");
    } catch (e) {
      log(`call dial: ${String(e)}`);
      toast("Call dial failed", "err");
    }
  }

  async function refreshPhoneMessages(): Promise<void> {
    if (!settings.showPhoneMessages) {
      toast("Phone messages are off", "err");
      return;
    }
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    setMessageBusy(true);
    try {
      await session.sendMessageThreadRequest({
        requestId: `mt-${Date.now()}`,
        offset: 0,
        limit: 8,
      });
    } catch (e) {
      setMessageBusy(false);
      log(`message threads: ${String(e)}`);
      toast("Message list failed", "err");
    }
  }

  async function openMessageThread(thread: InboxThread): Promise<void> {
    setSelectedMessageThread(thread);
    setMessageItems([]);
    if (thread.source === "chat") {
      setMessageItems([
        {
          id: thread.notificationKey || thread.id,
          threadId: "0",
          address:
            thread.address.replace(/[^0-9A-Za-z+]/g, "").slice(0, 32) || "chat",
          body: thread.snippet,
          date: thread.date,
          direction: "in",
          kind: "sms",
        },
      ]);
      return;
    }
    if (!session || (!live && !relayEnabled)) return;
    setMessageBusy(true);
    try {
      await session.sendMessageListRequest({
        requestId: `ml-${Date.now()}`,
        threadId: thread.id,
        offset: 0,
        limit: 12,
      });
    } catch (e) {
      setMessageBusy(false);
      log(`message list: ${String(e)}`);
    }
  }

  async function sendSelectedMessage(): Promise<void> {
    const thread = selectedMessageThread;
    const text = messageDraft.trim();
    if (!thread || !text) return;
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    try {
      if (thread.source === "chat") {
        if (!thread.notificationKey || !thread.canReply) {
          toast("This chat cannot be replied to from here", "err");
          return;
        }
        await session.sendNotificationReply(
          {
            notificationKey: thread.notificationKey,
            text,
            packageName: thread.packageName,
          },
          thread.from,
        );
        setMessageDraft("");
        toast("Reply sent", "ok");
        return;
      }
      await session.sendPhoneMessage({
        requestId: `ms-${Date.now()}`,
        address: thread.address,
        body: text,
        threadId: thread.id,
      });
    } catch (e) {
      log(`message send: ${String(e)}`);
      toast("Send failed", "err");
    }
  }

  async function fetchMmsAttachments(item: MessageItemRef): Promise<void> {
    if (item.kind !== "mms" || !item.attachmentCount) return;
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    try {
      await session.sendMessageMmsFetch({
        requestId: `mf-${Date.now()}`,
        messageId: item.id,
      });
      toast("Fetching MMS attachments", "ok");
    } catch (e) {
      log(`mms fetch: ${String(e)}`);
      toast("MMS fetch failed", "err");
    }
  }

  async function sendNewSms(): Promise<void> {
    const address = messageComposeAddress.trim();
    const text = messageComposeBody.trim();
    if (!address || !text) return;
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    try {
      await session.sendPhoneMessage({
        requestId: `ms-${Date.now()}`,
        address,
        body: text,
      });
      setMessageComposeBody("");
    } catch (e) {
      log(`sms compose: ${String(e)}`);
      toast("Send failed", "err");
    }
  }

  async function refreshPhonePhotos(
    offset = 0,
    albumId = photoAlbumId,
  ): Promise<void> {
    if (!settings.showPhonePhotos) {
      toast("Phone photos are off", "err");
      return;
    }
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    setPhotoBusy(true);
    setPhotoOffset(offset);
    photoListIntentRef.current = "browse";
    try {
      await session.sendPhotoListRequest({
        requestId: `pl-${Date.now()}`,
        albumId: albumId || undefined,
        offset,
        limit: 20,
      });
    } catch (e) {
      setPhotoBusy(false);
      log(`photo list: ${String(e)}`);
      toast("Photo list failed", "err");
    }
  }

  async function fetchPhonePhoto(
    photo: PhotoItemRef,
    kind: "thumb" | "full" | "backup",
  ): Promise<void> {
    if (!session || (!live && !relayEnabled)) return;
    pendingPhotoRef.current = {
      photoId: photo.id,
      kind,
      size: photo.size,
      takenAt: photo.takenAt,
    };
    try {
      await session.sendPhotoFetch({
        requestId: `pf-${photo.id}-${kind}`,
        photoId: photo.id,
        kind,
      });
    } catch (e) {
      pendingPhotoRef.current = null;
      log(`photo fetch: ${String(e)}`);
      if (kind !== "thumb") toast("Photo fetch failed", "err");
    }
  }

  async function runPhotoBackup(): Promise<void> {
    if (!settingsRef.current.photoBackupEnabled) return;
    if (!settingsRef.current.showPhonePhotos) return;
    if (!sessionRef.current || (!liveRef.current && !relayEnabled)) return;
    if (photoStatus && !photoStatus.backupEnabled) {
      log("photo backup skipped (phone backup off)");
      return;
    }
    photoListIntentRef.current = "backup";
    try {
      await sessionRef.current.sendPhotoListRequest({
        requestId: `pb-${Date.now()}`,
        offset: 0,
        limit: 20,
      });
    } catch (e) {
      log(`photo backup list: ${String(e)}`);
    }
  }

  async function sendKeyboardText(): Promise<void> {
    if (!session || !keyboardReady || !keyboardText) return;
    const text = keyboardText;
    try {
      await session.sendKeyboardText(text);
      setKeyboardText("");
      log(`keys → phone (${text.length} chars)`);
      toast("Typed on phone", "ok");
    } catch (e) {
      log(`keyboard: ${String(e)}`);
      toast("Keyboard send failed", "err");
    }
  }

  async function resendHistory(entry: ClipboardHistoryEntry): Promise<void> {
    if (!session || (!live && !relayEnabled)) {
      toast("Phone not connected", "err");
      return;
    }
    try {
      if (entry.kind === "image" && entry.imagePath) {
        const dataBase64 = await invoke<string>("read_file_base64", {
          path: entry.imagePath,
        });
        const encoded = await compressClipboardImageBytes(
          fromBase64(dataBase64),
          entry.imagePath.toLowerCase().endsWith(".png")
            ? "image/png"
            : "image/jpeg",
        );
        await session.sendClipboardImage(encoded, { force: true });
        pushHistory("[Image]", "out", {
          kind: "image",
          imagePath: entry.imagePath,
        });
        log("resent clipboard image");
        toast("Image resent", "ok");
        return;
      }
      await session.sendClipboard(entry.text, { force: true });
      pushHistory(entry.text, "out");
      log("resent from history");
      toast("Resent", "ok");
    } catch (e) {
      log(`resend failed: ${String(e)}`);
      toast("Resend failed", "err");
    }
  }

  async function copyHistoryEntry(entry: ClipboardHistoryEntry): Promise<void> {
    try {
      if (entry.kind === "image" && entry.imagePath) {
        await clipboardSetImageFromPath(entry.imagePath);
        toast("Image copied", "ok");
        return;
      }
      await writeText(entry.text);
      toast("Copied", "ok");
    } catch (e) {
      log(`copy history: ${String(e)}`);
      toast("Copy failed", "err");
    }
  }

  async function copyPairingJson(): Promise<void> {
    if (!identity || !lan) return;
    const payload = buildPairingPayload(
      {
        deviceId: identity.deviceId,
        ed25519: identity.ed25519,
        x25519: identity.x25519,
      },
      identity.name,
      "windows",
      lan.ip ?? undefined,
      lan.port || DEFAULT_PORT,
    );
    await writeText(pairingQrText(payload));
    toast("Pairing JSON copied", "ok");
    log("pairing JSON copied");
  }

  async function onPickAndSendFile(
    event: ChangeEvent<HTMLInputElement>,
  ): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !session || !live) {
      if (!live) toast("Phone not connected", "err");
      return;
    }
    if (file.size > MAX_CHUNKED_FILE_BYTES) {
      toast(
        `File too large (max ${Math.floor(MAX_CHUNKED_FILE_BYTES / (1024 * 1024))} MiB)`,
        "err",
      );
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast("Large file — sending in chunks…", "info");
    }
    try {
      // Keep raw bytes only; session streams base64 per chunk (no giant string).
      const data = new Uint8Array(await file.arrayBuffer());
      await session.sendFile({
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        data,
      });
      log(`sent file ${file.name} (${file.size} B)`);
      setRecentFiles((prev) => [
        {
          id: `f-out-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          name: file.name,
          sizeBytes: file.size,
          direction: "out",
          at: Date.now(),
        },
        ...prev.slice(0, 19),
      ]);
      toast(`Sent ${file.name}`, "ok");
    } catch (e) {
      log(`send file: ${String(e)}`);
      toast("Send file failed", "err");
    }
  }

  async function onRunTermux(): Promise<void> {
    if (!session || !live || !termuxCmd.trim()) {
      toast("Phone not connected or empty command", "err");
      return;
    }
    const requestId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    try {
      await session.sendRemoteCommand({
        requestId,
        shell: "termux",
        command: termuxCmd.trim(),
        timeoutMs: 30_000,
      });
      log(`termux → phone: ${termuxCmd.trim()}`);
      toast("Termux command sent", "ok");
    } catch (e) {
      log(`termux send: ${String(e)}`);
      toast("Termux send failed", "err");
    }
  }

  /**
   * Snapshot the adb device list and pick the serial to target. Precedence:
   * saved setting → single connected device → explicit pick required.
   */
  async function resolveAdbTarget(): Promise<{
    serial: string | null;
    message: string;
    stale: boolean;
  }> {
    let devices: AdbDevice[];
    try {
      devices = await loadAdbDevices();
    } catch (e) {
      return { serial: null, message: describeAdbError(e), stale: false };
    }
    setAdbDevices(devices);
    const res = resolveSerial(devices, {
      preferred: settingsRef.current.adbSerial,
    });
    if (res.staleSetting) {
      log("adb: saved serial unavailable — re-resolving device");
    }
    return {
      serial: res.serial,
      message: describeResolution(res),
      stale: res.staleSetting,
    };
  }

  async function refreshAdbDevices(): Promise<void> {
    setAdbDevicesBusy(true);
    try {
      const devices = await loadAdbDevices();
      setAdbDevices(devices);
      setAdbDevicesError("");
    } catch (e) {
      setAdbDevices([]);
      setAdbDevicesError(describeAdbError(e));
    } finally {
      setAdbDevicesBusy(false);
    }
  }

  async function onRunAdb(): Promise<void> {
    if (!adbCmd.trim()) {
      toast("Empty adb command", "err");
      return;
    }
    const target = await resolveAdbTarget();
    if (!target.serial) {
      setCmdOutput(target.message);
      toast(target.message, "err");
      return;
    }
    try {
      const result = await invoke<ShellResult>("run_adb_shell", {
        command: adbCmd.trim(),
        timeoutMs: 30_000,
        serial: target.serial,
      });
      setCmdOutput(
        [result.stdout, result.stderr].filter(Boolean).join("\n") ||
          `(exit ${result.exitCode ?? "?"})`,
      );
      log(`adb ${result.ok ? "ok" : "fail"} -s ${target.serial}`);
      toast(result.ok ? "ADB ok" : "ADB failed", result.ok ? "ok" : "err");
    } catch (e) {
      const msg = describeAdbError(e);
      setCmdOutput(msg);
      log(`adb: ${msg}`);
      toast(msg, "err");
    }
  }

  async function onScreenshot(): Promise<void> {
    if (screenshotBusy) return;
    setScreenshotBusy(true);
    try {
      const target = await resolveAdbTarget();
      if (!target.serial) {
        throw new Error(target.message || "no adb device");
      }
      const path = await invoke<string>("adb_screencap", {
        timeoutMs: 20_000,
        serial: target.serial,
      });
      // adb_screencap already puts the PNG on the clipboard as RGBA.
      log(`screenshot → clipboard (${path})`);
      toast("Screenshot copied to clipboard", "ok");
      const cfg = settingsRef.current;
      if (
        liveRef.current &&
        sessionRef.current &&
        cfg.autoClipboardSync &&
        cfg.autoClipboardImages
      ) {
        try {
          const dataBase64 = await invoke<string>("read_file_base64", {
            path,
          });
          const encoded = await compressClipboardImageBytes(
            fromBase64(dataBase64),
            "image/png",
          );
          await sessionRef.current.sendClipboardImage(encoded);
          pushHistory("[Image]", "out", { kind: "image", imagePath: path });
          log("screenshot → phone clipboard");
        } catch (e) {
          log(`screenshot sync: ${String(e)}`);
        }
      }
    } catch (e) {
      const msg = describeAdbError(e);
      log(`screenshot: ${msg}`);
      toast(msg, "err");
      setCmdOutput(msg);
    } finally {
      setScreenshotBusy(false);
    }
  }

  async function refreshMirrorStatus(): Promise<void> {
    try {
      const st = await invoke<ScrcpyStatus>("scrcpy_status");
      setMirrorRunning(st.running);
    } catch {
      setMirrorRunning(false);
    }
  }

  async function onStartMirror(): Promise<void> {
    if (mirrorBusy) return;
    setMirrorBusy(true);
    try {
      const target = await resolveAdbTarget();
      if (!target.serial) {
        throw new Error(target.message || "no adb device");
      }
      const cfg = settingsRef.current;
      const extraArgs = parseScrcpyExtraArgs(cfg.scrcpyExtraArgs);
      const st = await invoke<ScrcpyStatus>("start_scrcpy", {
        serial: target.serial,
        scrcpyPath: cfg.scrcpyPath.trim() || null,
        extraArgs,
      });
      setMirrorRunning(st.running);
      log(`mirror start -s ${target.serial}${st.pid ? ` pid=${st.pid}` : ""}`);
      toast("Mirror started", "ok");
    } catch (e) {
      const msg = describeMirrorError(e);
      log(`mirror: ${msg}`);
      toast(msg, "err");
      setCmdOutput(msg);
      await refreshMirrorStatus();
    } finally {
      setMirrorBusy(false);
    }
  }

  async function onStopMirror(): Promise<void> {
    if (mirrorBusy) return;
    setMirrorBusy(true);
    try {
      await invoke<ScrcpyStatus>("stop_scrcpy");
      setMirrorRunning(false);
      log("mirror stopped");
      toast("Mirror stopped", "ok");
    } catch (e) {
      const msg = describeMirrorError(e);
      log(`mirror stop: ${msg}`);
      toast(msg, "err");
    } finally {
      setMirrorBusy(false);
    }
  }

  async function onOpenPhoneScreenStream(): Promise<void> {
    const info = phoneScreenStream;
    if (!info?.listening) {
      toast("Phone screen stream is not listening", "err");
      return;
    }
    const base = info.urls[0]?.replace(/\?.*$/, "") ?? "";
    if (!base) {
      toast("No LAN URL from phone", "err");
      return;
    }
    const normalized = base.endsWith("/") ? base : `${base}/`;
    const openUrl = info.accessToken
      ? `${normalized}?token=${encodeURIComponent(info.accessToken)}`
      : normalized;
    try {
      await invoke("open_allowed_url", { url: openUrl });
      log(`opened phone screen stream ${openUrl}`);
    } catch (e) {
      log(`open screen stream: ${String(e)}`);
      toast(String(e), "err");
    }
  }

  async function onOpenEscrcpy(): Promise<void> {
    if (mirrorBusy) return;
    setMirrorBusy(true);
    try {
      const target = await resolveAdbTarget();
      if (!target.serial) {
        throw new Error(target.message || "no adb device");
      }
      const cfg = settingsRef.current;
      await invoke("open_escrcpy", {
        serial: target.serial,
        exePath: cfg.escrcpyExePath.trim() || null,
      });
      log(`escrcpy open --device-id=${target.serial}`);
      toast("Escrcpy opened", "ok");
    } catch (e) {
      const msg = describeMirrorError(e);
      log(`escrcpy: ${msg}`);
      toast(msg, "err");
      setCmdOutput(msg);
    } finally {
      setMirrorBusy(false);
    }
  }

  async function onAdbInputPreset(
    kind: "home" | "back" | "recents",
  ): Promise<void> {
    const keyevent = kind === "home" ? "3" : kind === "back" ? "4" : "187";
    const label =
      kind === "home" ? "Home" : kind === "back" ? "Back" : "Recents";
    const target = await resolveAdbTarget();
    if (!target.serial) {
      setCmdOutput(target.message);
      toast(target.message, "err");
      return;
    }
    try {
      const result = await invoke<ShellResult>("run_adb_shell", {
        command: `input keyevent ${keyevent}`,
        timeoutMs: 10_000,
        serial: target.serial,
      });
      setCmdOutput(
        [result.stdout, result.stderr].filter(Boolean).join("\n") ||
          `(${label} exit ${result.exitCode ?? "?"})`,
      );
      toast(
        result.ok ? `${label} sent` : `${label} failed`,
        result.ok ? "ok" : "err",
      );
    } catch (e) {
      const msg = describeAdbError(e);
      setCmdOutput(msg);
      toast(msg, "err");
    }
  }

  onScreenshotRef.current = onScreenshot;
  onStartMirrorRef.current = onStartMirror;
  onStopMirrorRef.current = onStopMirror;
  onOpenEscrcpyRef.current = onOpenEscrcpy;
  onAdbScreencapRequestRef.current = async (requestId) => {
    if (!settingsRef.current.allowRemoteAdbScreencap) {
      log(`adb screencap request denied (${requestId})`);
      toast("Remote ADB screenshot blocked — enable in Settings", "err");
      return;
    }
    try {
      const target = await resolveAdbTarget();
      if (!target.serial) {
        log(`adb screencap request: ${target.message}`);
        toast(target.message, "err");
        return;
      }
      const path = await invoke<string>("adb_screencap", {
        timeoutMs: 20_000,
        serial: target.serial,
      });
      // adb_screencap already puts the PNG on the clipboard as RGBA.
      const dataBase64 = await invoke<string>("read_file_base64", {
        path,
      });
      const encoded = await compressClipboardImageBytes(
        fromBase64(dataBase64),
        "image/png",
      );
      await sessionRef.current?.sendClipboardImage(encoded);
      pushHistory("[Image]", "out", { kind: "image", imagePath: path });
      log(`adb screencap request ${requestId} → phone`);
      toast("Screenshot sent to phone", "ok");
    } catch (e) {
      const msg = describeAdbError(e);
      log(`adb screencap request: ${msg}`);
      toast(msg, "err");
    }
  };

  /** Select value: fall back to Auto when the saved serial isn't connected. */
  const adbSelectedSerial =
    settings.adbSerial &&
    adbDevices.some((d) => d.serial === settings.adbSerial)
      ? settings.adbSerial
      : "";
  const adbStaleSetting =
    Boolean(settings.adbSerial) &&
    !adbDevicesBusy &&
    adbDevices.length > 0 &&
    !adbDevices.some((d) => d.serial === settings.adbSerial);

  const offlineHint =
    "Phone not connected — open Sync on the phone and tap Connect.";
  const incomingDirDisplay =
    settings.incomingFilesDir.trim() ||
    defaultIncomingDir ||
    "Downloads/involvex-Sync";

  const recentSyncs = useMemo(() => {
    const items: Array<{
      id: string;
      kind: "link" | "clip" | "file";
      label: string;
      meta: string;
      at: number;
      copyText?: string;
      entry?: ClipboardHistoryEntry;
    }> = [];

    for (const entry of history.slice(0, 12)) {
      const link = entry.kind !== "image" && isHttpLink(entry.text);
      const dirLabel =
        entry.direction === "out"
          ? `To ${peer?.name ?? "peer"}`
          : `From ${peer?.name ?? "peer"}`;
      items.push({
        id: `h-${entry.id}`,
        kind: link ? "link" : "clip",
        label: entry.kind === "image" ? "[Image]" : entry.text,
        meta: `${dirLabel} · ${formatRelativeTime(entry.ts)}`,
        at: entry.ts,
        copyText: entry.kind === "image" ? undefined : entry.text,
        entry,
      });
    }

    for (const fileEv of recentFiles) {
      const sizeStr = formatBytesCompact(fileEv.sizeBytes);
      items.push({
        id: fileEv.id,
        kind: "file",
        label: fileEv.name,
        meta: `${sizeStr ? `${sizeStr} · ` : ""}${fileEv.direction === "out" ? "Sent" : "Saved"} · ${formatRelativeTime(fileEv.at)}`,
        at: fileEv.at,
        copyText: fileEv.name,
      });
    }

    return items
      .sort((a, b) => b.at - a.at)
      .filter((item) => recentFilter === "all" || item.kind === recentFilter)
      .slice(0, 8);
  }, [history, recentFiles, recentFilter, peer?.name]);

  const themeOptions: ReadonlyArray<readonly [ThemePreference, string]> = [
    ["system", "System"],
    ["light", "Light"],
    ["dark", "Dark"],
    ["amoled", "AMOLED"],
    ["hacker", "Hacker"],
    ["monokai", "Monokai"],
    ["github", "GitHub"],
  ];

  const desktopPeerStateFor = (deviceId: string): "lan" | "relay" | null => {
    if (
      sessionRef.current?.connIdFor(deviceId) !== undefined ||
      (live && peer?.deviceId === deviceId)
    ) {
      return "lan";
    }
    if (relays.get(deviceId)?.isReady) return "relay";
    return null;
  };

  return (
    <div
      className={dropActive ? "app-shell drop-active" : "app-shell"}
      onDragEnter={(e) => {
        if (e.dataTransfer?.types.includes("Files")) return;
        if (
          e.dataTransfer?.types.includes("text/uri-list") ||
          e.dataTransfer?.types.includes("text/plain")
        ) {
          setDropActive(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setDropActive(false);
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDropActive(false);
        if (e.dataTransfer?.files?.length) {
          return;
        }
        const text =
          e.dataTransfer?.getData("text/uri-list") ||
          e.dataTransfer?.getData("text/plain") ||
          "";
        if (text.trim()) {
          void handleTextDrop(text);
        }
      }}
    >
      {dropActive ? (
        <div className="drop-overlay" aria-hidden>
          <p>Send to phone</p>
          <span className="muted small">Drop a file or link to send</span>
        </div>
      ) : null}
      <aside className="nav">
        <div className="nav-top">
          <div className="nav-brand-block">
            <div className="nav-brand-row">
              <span
                className="material-symbols-outlined ms-24 filled text-primary"
                aria-hidden
              >
                sync_lock
              </span>
              <span className="nav-title">involvex-sync</span>
            </div>
            <div className="nav-crypto-badge">
              <span
                className="material-symbols-outlined ms-14 text-primary"
                aria-hidden
              >
                verified_user
              </span>
              <span>E2E · X25519</span>
            </div>
          </div>

          <nav aria-label="Desktop navigation" className="nav-links">
            {(Object.keys(NAV_LABELS) as NavTab[]).map((id) => (
              <button
                key={id}
                type="button"
                aria-current={tab === id ? "page" : undefined}
                className={`nav-item${tab === id ? " active" : ""}`}
                onClick={() => setTab(id)}
              >
                <span
                  className={`material-symbols-outlined${tab === id ? " filled" : ""}`}
                  aria-hidden
                >
                  {NAV_ICONS[id]}
                </span>
                <span>{NAV_LABELS[id]}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="nav-daemon-card">
          <div className="nav-daemon-row">
            <span className="nav-daemon-label">LAN listener</span>
            <span
              className={`nav-daemon-state${lan?.status.listening ? "" : " warn"}`}
            >
              {lan?.status.listening ? "Live" : "Starting"}
            </span>
          </div>
          <span className="nav-daemon-addr">
            {lan?.ip ? `${lan.ip}:${lan.port}` : "Waiting for socket…"}
          </span>
        </div>
      </aside>

      <div className="main">
        <input
          ref={fileInputRef}
          type="file"
          style={{ display: "none" }}
          onChange={(e) => void onPickAndSendFile(e)}
        />
        <div className="toasts" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.kind}`}>
              {t.text}
            </div>
          ))}
        </div>

        <header className="topbar">
          <div className="topbar-title-group">
            <h1>{tab === "send" ? "Send to phone" : NAV_LABELS[tab]}</h1>
            {tab === "send" ? (
              <p className="topbar-subtitle">
                Push links, clipboard text, or files over encrypted LAN or
                Cloudflare relay.
              </p>
            ) : tab === "settings" ? (
              <p className="topbar-subtitle mono-line">
                Version {appVersion || "…"} · {updateStatus}
                {import.meta.env.DEV ? " (dev)" : ""}
              </p>
            ) : null}
          </div>

          {tab === "send" && peers.length > 0 ? (
            <div className="status-strip" aria-label="Active peer switcher">
              {peers.map((p) => {
                const isActive = p.deviceId === peer?.deviceId;
                const path = desktopPeerStateFor(p.deviceId);
                return (
                  <button
                    key={p.deviceId}
                    type="button"
                    aria-pressed={isActive}
                    className={`peer-chip${isActive ? " active" : ""}`}
                    onClick={() => setActivePeerId(p.deviceId)}
                  >
                    <span
                      className={`material-symbols-outlined ms-16${
                        !isActive && path === "relay" ? " text-secondary" : ""
                      }`}
                      aria-hidden
                    >
                      {peerIconName(p.deviceType)}
                    </span>
                    <span
                      className={`peer-swatch${p.color ? ` peer-color-${parsePeerColor(p.color) ?? ""}` : ""}`}
                      aria-hidden
                    />
                    <span>
                      {peerDisplayName(p)}
                      {path ? ` · ${path === "lan" ? "LAN" : "Relay"}` : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : tab === "settings" ? (
            <button
              type="button"
              className="ghost"
              disabled={updateBusy || import.meta.env.DEV}
              onClick={() => void runUpdateCheck()}
              title={
                import.meta.env.DEV
                  ? "Updates only run in packaged builds"
                  : "Check GitHub Releases for a newer build"
              }
            >
              <span
                className="material-symbols-outlined ms-18 text-primary"
                aria-hidden
              >
                system_update_alt
              </span>
              {updateBusy ? "Checking…" : "Check for updates"}
            </button>
          ) : (
            <div className="status-strip">
              <span
                className={`pill ${lan?.status.listening ? "live" : "warn"}`}
              >
                <span className="dot" />
                {lan?.status.listening ? "LAN up" : "LAN…"}
                {lan?.ip ? ` · ${lan.ip}:${lan.port}` : ""}
              </span>
              <span className={`pill ${peerReachable ? "live" : ""}`}>
                <span className="dot" />
                {activePeerPath === "lan"
                  ? `Live · ${lan?.status.peerAddr ?? (peer ? peerDisplayName(peer) : "peer")}`
                  : activePeerPath === "relay"
                    ? `Relay · ${peer ? peerDisplayName(peer) : "peer"}`
                    : peers.length > 1
                      ? `${peers.length} devices · offline`
                      : peer
                        ? "Paired · offline"
                        : "No peer"}
              </span>
              {peerReachable && activeRttMs != null ? (
                <span className={`pill ${activeRttMs < 200 ? "live" : "warn"}`}>
                  {activeRttMs}ms · {activePeerPath}
                </span>
              ) : null}
              {activeBattery ? (
                <span
                  className={`pill ${activeBattery.batteryPercent <= 20 && !activeBattery.charging ? "warn" : "live"}`}
                >
                  {activeBattery.batteryPercent}%
                  {activeBattery.charging ? " charging" : ""}
                </span>
              ) : null}
            </div>
          )}
        </header>

        {pendingPair ? (
          <section className="card pair-banner">
            <h2>Pair request</h2>
            <p>
              <strong>{pendingPair.device.name}</strong> wants to pair
            </p>
            <p className="mono small">
              Code{" "}
              {identity
                ? pairingSas(
                    identity.ed25519.publicKey,
                    pendingPair.device.ed25519PublicKey,
                  )
                : "······"}
            </p>
            <p className="mono small muted">
              fp {deviceFingerprint(pendingPair.device)}
            </p>
            {pairAwaitingPhone ? (
              <p className="small">
                Waiting for the phone to confirm the same code…
              </p>
            ) : (
              <div className="row">
                <button type="button" onClick={() => void onAcceptPair()}>
                  Codes match
                </button>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => void onRejectPair()}
                >
                  Codes differ
                </button>
              </div>
            )}
          </section>
        ) : null}

        {tab === "connection" ? (
          <div className="panel-grid">
            <article className="card">
              <h2>This PC</h2>
              {identity ? (
                <>
                  <p>
                    <strong>{identity.name}</strong>
                  </p>
                  <p className="mono small">
                    fp{" "}
                    {deviceFingerprint({
                      deviceId: identity.deviceId,
                      name: identity.name,
                      type: "windows",
                      ed25519PublicKey: identity.ed25519.publicKey,
                      x25519PublicKey: identity.x25519.publicKey,
                    })}
                  </p>
                  {qrDataUrl ? (
                    <img className="qr" src={qrDataUrl} alt="Pairing QR code" />
                  ) : null}
                  <div className="row">
                    <button
                      type="button"
                      onClick={() => void copyPairingJson()}
                    >
                      Copy pairing JSON
                    </button>
                  </div>
                  <p className="muted small">
                    Phone: Nearby Pair, or Scan PC QR.
                  </p>
                </>
              ) : (
                <p>Loading identity…</p>
              )}
            </article>

            <article className="card">
              <h2>Paired devices</h2>
              {peers.length === 0 ? (
                <p className="muted">
                  No devices yet — wait for a LAN pair request or paste JSON.
                </p>
              ) : (
                <>
                  <label className="stack">
                    Active device
                    <select
                      value={activePeerId ?? ""}
                      onChange={(e) => {
                        const id = e.target.value;
                        setActivePeerId(id || null);
                        const chosen = peers.find((p) => p.deviceId === id);
                        if (chosen) log(`target ${peerDisplayName(chosen)}`);
                      }}
                    >
                      {peers.map((p) => (
                        <option key={p.deviceId} value={p.deviceId}>
                          {peerDisplayName(p)} ({p.deviceType})
                        </option>
                      ))}
                    </select>
                  </label>
                  <ul className="peer-list">
                    {peers.map((p) => {
                      const isActive = p.deviceId === activePeerId;
                      const batt = sessionRef.current?.deviceStatusFor(
                        p.deviceId,
                      );
                      const connected =
                        sessionRef.current?.connIdFor(p.deviceId) !==
                          undefined ||
                        (live && isActive) ||
                        Boolean(relays.get(p.deviceId)?.isReady);
                      return (
                        <li
                          key={p.deviceId}
                          className={isActive ? "on" : undefined}
                        >
                          <div>
                            <strong>
                              <span
                                className={`peer-swatch${p.color ? ` peer-color-${parsePeerColor(p.color) ?? ""}` : ""}`}
                                aria-hidden
                              />{" "}
                              {peerDisplayName(p)}
                            </strong>{" "}
                            ({p.deviceType})
                            {isActive ? (
                              <span className="tag">active</span>
                            ) : null}
                            {p.label ? (
                              <p className="muted small">Paired as {p.name}</p>
                            ) : null}
                            <p className="mono small">{p.deviceId}</p>
                            <label className="stack peer-display-edit">
                              Nickname
                              <input
                                value={p.label ?? ""}
                                maxLength={40}
                                placeholder={p.name}
                                aria-label={`Nickname for ${p.name}`}
                                onChange={(e) => {
                                  const label = e.target.value;
                                  setPeers((prev) =>
                                    prev.map((row) =>
                                      row.deviceId === p.deviceId
                                        ? { ...row, label }
                                        : row,
                                    ),
                                  );
                                }}
                                onBlur={(e) => {
                                  const label = sanitizePeerLabel(
                                    e.target.value,
                                  );
                                  void updatePeerDisplay(p.deviceId, {
                                    label,
                                    color: parsePeerColor(p.color),
                                  }).then((list) => setPeers(list));
                                }}
                              />
                            </label>
                            <div
                              className="peer-color-row"
                              role="group"
                              aria-label={`Colour for ${peerDisplayName(p)}`}
                            >
                              {PEER_COLOR_IDS.map((id) => (
                                <button
                                  key={id}
                                  type="button"
                                  className={`peer-color-btn peer-color-${id}${parsePeerColor(p.color) === id ? " on" : ""}`}
                                  aria-pressed={parsePeerColor(p.color) === id}
                                  aria-label={id}
                                  onClick={() => {
                                    const color =
                                      parsePeerColor(p.color) === id
                                        ? undefined
                                        : id;
                                    void updatePeerDisplay(p.deviceId, {
                                      label: sanitizePeerLabel(p.label),
                                      color,
                                    }).then((list) => setPeers(list));
                                  }}
                                />
                              ))}
                            </div>
                            <p className="muted small">
                              {connected
                                ? "Connected"
                                : "Offline — Connect on this device"}
                              {batt
                                ? ` · ${batt.batteryPercent}%${batt.charging ? " charging" : ""}`
                                : ""}
                            </p>
                          </div>
                          <div className="row">
                            {!isActive ? (
                              <button
                                type="button"
                                className="ghost"
                                onClick={() => setActivePeerId(p.deviceId)}
                              >
                                Use
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="ghost"
                              onClick={() => void onUnpair(p.deviceId)}
                            >
                              Remove
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => void onUnpairAll()}
                  >
                    Forget all devices
                  </button>
                </>
              )}
              <details>
                <summary>Manual JSON pair</summary>
                <label className="stack">
                  Paste phone pairing JSON
                  <textarea
                    value={pairPaste}
                    onChange={(e) => setPairPaste(e.target.value)}
                    rows={5}
                    placeholder='{"kind":"involvex-sync-pair",...}'
                  />
                </label>
                <button type="button" onClick={() => void onPairPaste()}>
                  Pair
                </button>
              </details>
            </article>

            <article className="card">
              <div className="card-header">
                <h2>Phone quick controls</h2>
              </div>
              <p className="hint">
                Enable Phone quick controls on the phone. DND and ringer need
                notification-policy access; brightness needs Modify system
                settings.
              </p>
              {!activePhoneQuick ? (
                <p className="hint">No phone quick-control state yet.</p>
              ) : null}
              <div className="row">
                <button
                  type="button"
                  className="ghost"
                  disabled={!live && !relayEnabled}
                  onClick={() => void onPhoneControl("torch_toggle")}
                >
                  {activePhoneQuick?.torch ? "Torch on" : "Torch"}
                </button>
                <button
                  type="button"
                  className="ghost"
                  disabled={!live && !relayEnabled}
                  onClick={() =>
                    void onPhoneControl(
                      activePhoneQuick?.dnd ? "dnd_off" : "dnd_on",
                    )
                  }
                >
                  {activePhoneQuick?.dnd ? "DND on" : "DND"}
                </button>
              </div>
              {activePhoneQuick?.dndAvailable === false ? (
                <p className="hint">
                  Grant notification-policy access on the phone for DND and
                  ringer.
                </p>
              ) : null}
              <div className="row" role="group" aria-label="Ringer mode">
                {(
                  [
                    ["ringer_silent", "Silent"],
                    ["ringer_vibrate", "Vibrate"],
                    ["ringer_normal", "Normal"],
                  ] as const
                ).map(([action, label]) => (
                  <button
                    key={action}
                    type="button"
                    className="ghost"
                    disabled={!live && !relayEnabled}
                    aria-pressed={
                      activePhoneQuick?.ringerMode ===
                      action.replace("ringer_", "")
                    }
                    onClick={() => void onPhoneControl(action)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="stack">
                Volume
                {activePhoneQuick?.volumePercent != null
                  ? ` · ${activePhoneQuick.volumePercent}%`
                  : ""}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={volumeDraft}
                  disabled={!live && !relayEnabled}
                  aria-label="Phone volume"
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setVolumeDraft(next);
                    schedulePhonePercent("volume_set", next, volumeTimerRef);
                  }}
                />
              </label>
              {activePhoneQuick?.brightnessAvailable === false ? (
                <p className="hint">
                  Grant Modify system settings on the phone for brightness.
                </p>
              ) : null}
              <label className="stack">
                Brightness
                {activePhoneQuick?.brightnessPercent != null
                  ? ` · ${activePhoneQuick.brightnessPercent}%`
                  : ""}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={brightnessDraft}
                  disabled={
                    (!live && !relayEnabled) ||
                    activePhoneQuick?.brightnessAvailable === false
                  }
                  aria-label="Phone brightness"
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setBrightnessDraft(next);
                    schedulePhonePercent(
                      "brightness_set",
                      next,
                      brightnessTimerRef,
                    );
                  }}
                />
              </label>
            </article>

            <article className="card">
              <div className="card-header">
                <h2>Phone location</h2>
              </div>
              <p className="hint">
                One-shot current location. Needs Share location with PC on the
                phone. Never tracks continuously.
              </p>
              {!settings.showPhoneLocation ? (
                <p className="hint">
                  Turn on Show phone location in Settings to request a fix.
                </p>
              ) : (
                <>
                  <div className="row">
                    <button
                      type="button"
                      className="ghost"
                      disabled={!live && !relayEnabled}
                      onClick={() => void onRequestLocation()}
                    >
                      Request location
                    </button>
                    <button
                      type="button"
                      className="ghost"
                      disabled={
                        lastLocation?.lat == null || lastLocation.lon == null
                      }
                      onClick={() => void onOpenLocationMap()}
                    >
                      Open map
                    </button>
                  </div>
                  {lastLocation?.error ? (
                    <p className="hint">{lastLocation.error}</p>
                  ) : lastLocation?.lat != null && lastLocation.lon != null ? (
                    <p>
                      {lastLocation.lat.toFixed(5)},{" "}
                      {lastLocation.lon.toFixed(5)}
                      {lastLocation.accuracyM != null
                        ? ` · ±${Math.round(lastLocation.accuracyM)} m`
                        : ""}
                    </p>
                  ) : (
                    <p className="hint">No location yet.</p>
                  )}
                </>
              )}
            </article>

            <article className="card">
              <div className="card-header">
                <h2>Phone camera</h2>
              </div>
              <p className="hint">
                Asks the phone to take one still after you approve it there.
                Large photos prefer LAN.
              </p>
              {!settings.showPhoneCamera ? (
                <p className="hint">
                  Turn on Show phone camera in Settings to request a capture.
                </p>
              ) : (
                <>
                  <div className="row">
                    <button
                      type="button"
                      className="ghost"
                      disabled={!live && !relayEnabled}
                      onClick={() => void onRequestCamera()}
                    >
                      Request photo
                    </button>
                  </div>
                  {lastCamera?.error ? (
                    <p className="hint">{lastCamera.error}</p>
                  ) : lastCamera?.path ? (
                    <p className="hint">Saved {lastCamera.path}</p>
                  ) : lastCamera?.ok ? (
                    <p className="hint">
                      Capture sent
                      {lastCamera.name ? ` · ${lastCamera.name}` : ""}
                    </p>
                  ) : (
                    <p className="hint">No capture yet.</p>
                  )}
                </>
              )}
            </article>

            <article className="card">
              <div className="card-header">
                <h2>Connection Doctor</h2>
                <span
                  className={`pill ${doctorStatus === "ok" ? "live" : "warn"}`}
                >
                  {doctorStatus}
                </span>
              </div>
              <p className="hint">
                Read-only checks from the current LAN, relay, RTT, and firewall
                state. Nothing is changed automatically. If a check fails, see
                the troubleshooting guide for firewall and Wi-Fi notes.
              </p>
              <ul className="history">
                {doctorChecks.map((check) => (
                  <li key={check.id}>
                    <strong>
                      {check.severity.toUpperCase()} · {check.title}
                    </strong>
                    <span className="muted small">{check.detail}</span>
                  </li>
                ))}
              </ul>
            </article>
          </div>
        ) : null}

        {tab === "send" ? (
          <div className="workspace-grid">
            <div className="col-7">
              <article className="card">
                <div className="card-header">
                  <h2>Quick send</h2>
                  <span className="target-badge">
                    {peer ? `→ ${peerDisplayName(peer)}` : "No active peer"}
                  </span>
                </div>
                {!live && !relayEnabled ? (
                  <p className="hint">{offlineHint}</p>
                ) : null}
                <input
                  value={sendUrl}
                  onChange={(e) => setSendUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (live || relayEnabled)) {
                      void onSendLinkRelayAware();
                    }
                  }}
                  placeholder={
                    peer
                      ? `https://… or paste a link to open on ${peerDisplayName(peer)}`
                      : "https://… or paste a link to send"
                  }
                  aria-label="URL to send"
                  disabled={!live && !relayEnabled}
                />
                <label className="stack">
                  Start at (seconds, optional)
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={sendAtSeconds}
                    onChange={(e) => setSendAtSeconds(e.target.value)}
                    placeholder="YouTube / Vimeo offset"
                    aria-label="Video start offset in seconds"
                    disabled={!live && !relayEnabled}
                  />
                </label>
                <div className="drop-zone">
                  <div className="drop-zone-left">
                    <span
                      className="material-symbols-outlined text-primary"
                      aria-hidden
                    >
                      upload_file
                    </span>
                    <span className="muted small">
                      Drop files or .url shortcuts here to send immediately
                    </span>
                  </div>
                  <button
                    type="button"
                    className="ghost btn-sm"
                    disabled={!live && !relayEnabled}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Browse
                  </button>
                </div>
                <div className="row-between">
                  <div className="row">
                    <button
                      type="button"
                      className="ghost"
                      disabled={!canSend}
                      onClick={() => void onSendClipboard()}
                    >
                      <span
                        className="material-symbols-outlined ms-18"
                        aria-hidden
                      >
                        content_paste_go
                      </span>
                      Send clipboard
                    </button>
                    <button
                      type="button"
                      className="ghost"
                      disabled={!live}
                      onClick={() => void onFindPhone()}
                    >
                      <span
                        className="material-symbols-outlined ms-18 text-secondary"
                        aria-hidden
                      >
                        notifications_active
                      </span>
                      Find phone
                    </button>
                    <button
                      type="button"
                      className="ghost"
                      disabled={screenshotBusy}
                      onClick={() => void onScreenshot()}
                      title="adb screencap → PC clipboard (USB debugging)"
                    >
                      <span
                        className="material-symbols-outlined ms-18"
                        aria-hidden
                      >
                        screenshot
                      </span>
                      {screenshotBusy ? "Capturing…" : "Screenshot"}
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={!live && !relayEnabled}
                    onClick={() => void onSendLinkRelayAware()}
                  >
                    <span
                      className="material-symbols-outlined ms-18"
                      aria-hidden
                    >
                      send
                    </span>
                    Send link
                  </button>
                </div>
                <div className="row">
                  <input
                    value={speakText}
                    onChange={(e) => setSpeakText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (live || relayEnabled)) {
                        void onSpeakPhone();
                      }
                    }}
                    placeholder="Text to speak on the phone"
                    aria-label="Text to speak on the phone"
                    disabled={!live && !relayEnabled}
                  />
                  <button
                    type="button"
                    className="ghost"
                    disabled={(!live && !relayEnabled) || !speakText.trim()}
                    onClick={() => void onSpeakPhone()}
                  >
                    <span
                      className="material-symbols-outlined ms-18"
                      aria-hidden
                    >
                      record_voice_over
                    </span>
                    Speak
                  </button>
                </div>
              </article>

              <article className="card">
                <div className="card-header">
                  <h2>Phone notifications</h2>
                </div>
                {!settings.showPhoneNotifications ? (
                  <p className="hint">
                    Turn on Show phone notifications in Settings to list
                    mirrored alerts, reply, run actions, and dismiss.
                  </p>
                ) : mirroredNotifications.length === 0 ? (
                  <p className="hint">No recent phone notifications.</p>
                ) : (
                  <ul className="notif-list">
                    {mirroredNotifications.map((row) => {
                      const draft = notificationReplyDrafts[row.id] ?? "";
                      const canSend =
                        row.canReply &&
                        Boolean(row.notificationKey) &&
                        Boolean(draft.trim()) &&
                        (live || relayEnabled);
                      const canAct =
                        Boolean(row.notificationKey) && (live || relayEnabled);
                      const code = extractNotificationCode(row.title, row.body);
                      return (
                        <li key={row.id} className="notif-row">
                          <div className="notif-copy">
                            <strong>{row.title || "Phone"}</strong>
                            {row.body ? <p>{row.body}</p> : null}
                            {row.packageName ? (
                              <span className="hint">{row.packageName}</span>
                            ) : null}
                          </div>
                          {row.actions.length > 0 ||
                          row.notificationKey ||
                          code ? (
                            <div className="row notif-actions">
                              {row.actions.map((action) => (
                                <button
                                  key={`${row.id}:${action.index}`}
                                  type="button"
                                  className="ghost"
                                  disabled={!canAct}
                                  onClick={() =>
                                    void onNotificationAction(row, action)
                                  }
                                >
                                  {action.label}
                                </button>
                              ))}
                              {code ? (
                                <button
                                  type="button"
                                  className="ghost"
                                  onClick={() =>
                                    void onCopyNotificationCode(row, code)
                                  }
                                >
                                  Copy code
                                </button>
                              ) : null}
                              {row.notificationKey ? (
                                <button
                                  type="button"
                                  className="ghost"
                                  disabled={!canAct}
                                  onClick={() =>
                                    void onNotificationDismiss(row)
                                  }
                                >
                                  Dismiss
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                          {row.canReply && row.notificationKey ? (
                            <div className="row">
                              <input
                                value={draft}
                                maxLength={MAX_NOTIFICATION_REPLY_CHARS}
                                onChange={(e) =>
                                  setNotificationReplyDrafts((prev) => ({
                                    ...prev,
                                    [row.id]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && canSend) {
                                    void onNotificationReply(row);
                                  }
                                }}
                                placeholder="Reply"
                                aria-label={`Reply to ${row.title || "notification"}`}
                                disabled={!live && !relayEnabled}
                              />
                              <button
                                type="button"
                                className="ghost"
                                disabled={!canSend}
                                onClick={() => void onNotificationReply(row)}
                              >
                                Reply
                              </button>
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </article>

              <article className="card">
                <div className="card-header">
                  <h2>Phone media</h2>
                </div>
                {!settings.showPhoneMedia ? (
                  <p className="hint">
                    Turn on Show phone media in Settings to see now playing and
                    send play / pause / skip.
                  </p>
                ) : !activeMedia || activeMedia.playback === "none" ? (
                  <p className="hint">No active media session on the phone.</p>
                ) : (
                  <>
                    <p>
                      <strong>{activeMedia.title || "Unknown title"}</strong>
                      {activeMedia.artist ? ` · ${activeMedia.artist}` : ""}
                    </p>
                    <p className="hint">
                      {activeMedia.playback}
                      {activeMedia.album ? ` · ${activeMedia.album}` : ""}
                      {activeMedia.volumePercent != null
                        ? ` · vol ${activeMedia.volumePercent}%`
                        : ""}
                    </p>
                    <div className="row">
                      <button
                        type="button"
                        className="ghost"
                        disabled={!live && !relayEnabled}
                        onClick={() => void onMediaControl("prev")}
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={!live && !relayEnabled}
                        onClick={() => void onMediaControl("play_pause")}
                      >
                        {activeMedia.playback === "playing" ? "Pause" : "Play"}
                      </button>
                      <button
                        type="button"
                        className="ghost"
                        disabled={!live && !relayEnabled}
                        onClick={() => void onMediaControl("next")}
                      >
                        Next
                      </button>
                      <button
                        type="button"
                        className="ghost"
                        disabled={!live && !relayEnabled}
                        onClick={() => void onMediaControl("volume_down")}
                      >
                        Vol −
                      </button>
                      <button
                        type="button"
                        className="ghost"
                        disabled={!live && !relayEnabled}
                        onClick={() => void onMediaControl("volume_up")}
                      >
                        Vol +
                      </button>
                    </div>
                  </>
                )}
              </article>

              <section aria-label="Recent syncs" className="section-block">
                <div className="row-between">
                  <h2 className="section-title">Recent syncs</h2>
                  <div className="filter-row">
                    {(
                      [
                        ["all", "All"],
                        ["link", "Links"],
                        ["clip", "Clips"],
                        ["file", "Files"],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={recentFilter === id}
                        className={`filter-chip${recentFilter === id ? " active" : ""}`}
                        onClick={() => setRecentFilter(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {recentSyncs.length === 0 ? (
                  <article className="card">
                    <p className="muted small">No recent syncs yet.</p>
                  </article>
                ) : (
                  <ul className="recent-list">
                    {recentSyncs.map((item) => (
                      <li key={item.id}>
                        <div className="recent-left">
                          <span
                            className={`material-symbols-outlined${
                              item.kind === "file"
                                ? " text-secondary"
                                : " text-primary"
                            }`}
                            aria-hidden
                          >
                            {item.kind === "link"
                              ? "link"
                              : item.kind === "file"
                                ? "description"
                                : "content_paste"}
                          </span>
                          <div className="recent-text">
                            <span
                              className={`recent-primary${
                                item.kind === "clip" ? " mono" : ""
                              }`}
                            >
                              {item.label}
                            </span>
                            <span className="recent-meta">{item.meta}</span>
                          </div>
                        </div>
                        {item.entry ? (
                          <button
                            type="button"
                            className="btn-icon"
                            aria-label="Copy entry"
                            onClick={() => {
                              if (item.entry) void copyHistoryEntry(item.entry);
                            }}
                          >
                            <span
                              className="material-symbols-outlined ms-18"
                              aria-hidden
                            >
                              content_copy
                            </span>
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <div className="col-5">
              <article className="card">
                <div className="card-header">
                  <div className="row" style={{ flexWrap: "nowrap" }}>
                    <div className="peer-avatar">
                      <span className="material-symbols-outlined" aria-hidden>
                        {peer ? peerIconName(peer.deviceType) : "devices"}
                      </span>
                    </div>
                    <div className="recent-text">
                      <h2>{peer?.name ?? "No peer paired"}</h2>
                      <span
                        className={`kv-val${
                          activePeerPath === "lan"
                            ? " live"
                            : activePeerPath === "relay"
                              ? " warn"
                              : ""
                        }`}
                      >
                        {activePeerPath === "lan"
                          ? `LAN${activeRttMs != null ? ` · ${activeRttMs}ms` : ""} · X25519`
                          : activePeerPath === "relay"
                            ? `Relay${activeRttMs != null ? ` · ${activeRttMs}ms` : ""} · X25519`
                            : peer
                              ? "Offline"
                              : "Pair in Connection"}
                      </span>
                    </div>
                  </div>
                  {activeBattery ? (
                    <span className="kv-val">
                      {activeBattery.batteryPercent}%
                      {activeBattery.charging ? " · Charging" : ""}
                    </span>
                  ) : null}
                </div>

                <div className="peer-health-grid">
                  <button
                    type="button"
                    className={`action-tile${mirrorRunning ? " active" : ""}`}
                    disabled={mirrorBusy}
                    onClick={() =>
                      void (mirrorRunning ? onStopMirror() : onStartMirror())
                    }
                  >
                    <span
                      className={`material-symbols-outlined${
                        mirrorRunning ? "" : " text-primary"
                      }`}
                      aria-hidden
                    >
                      cast
                    </span>
                    <span className="action-tile-title">
                      {mirrorRunning ? "Stop mirror" : "Start mirror"}
                    </span>
                    <span className="action-tile-meta">scrcpy · ADB</span>
                  </button>

                  <button
                    type="button"
                    className={`action-tile${
                      phoneScreenStream?.listening ? " active" : ""
                    }`}
                    disabled={!phoneScreenStream?.listening}
                    onClick={() => void onOpenPhoneScreenStream()}
                  >
                    <span
                      className={`material-symbols-outlined${
                        phoneScreenStream?.listening ? "" : " text-primary"
                      }`}
                      aria-hidden
                    >
                      live_tv
                    </span>
                    <span className="action-tile-title">Screen stream</span>
                    <span className="action-tile-meta">
                      {phoneScreenStream?.listening
                        ? `LAN · :${phoneScreenStream.port}`
                        : "Idle · :17393"}
                    </span>
                  </button>
                </div>
              </article>

              <article className="card">
                <h2>Transports &amp; CLI</h2>
                <div className="kv-list">
                  <div className="kv-row">
                    <span className="kv-label">Cloudflare relay</span>
                    <span
                      className={`kv-val${
                        relayEnabled && relayStatus !== "off" ? " live" : ""
                      }`}
                    >
                      {relayEnabled ? relayStatus : "Off"}
                    </span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-label">Loopback control API</span>
                    <span className="kv-val">127.0.0.1:17392</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-label">Folder sync → Drive</span>
                    <span
                      className={`kv-val${
                        driveSyncStatus.startsWith("error")
                          ? " warn"
                          : driveSyncStatus === "off"
                            ? ""
                            : " live"
                      }`}
                    >
                      {driveSyncStatus}
                    </span>
                  </div>
                </div>
              </article>
            </div>
          </div>
        ) : null}

        {tab === "photos" ? (
          <article className="card">
            <h2>Phone photos</h2>
            {!settings.showPhonePhotos ? (
              <p className="hint">
                Turn on Show phone photos in Settings. The phone must also
                enable Share photos with PC.
              </p>
            ) : (
              <>
                <p className="muted small">
                  Large photos prefer LAN. Relay can carry thumbnails and small
                  images; full copies follow the file transfer policy.
                  {settings.fileLanOnly ? " LAN only for files is on." : ""}
                </p>
                {photoStatus?.partial ? (
                  <p className="hint">
                    The phone granted partial photo access. Only selected photos
                    are listed.
                  </p>
                ) : null}
                {photoError ? <p className="hint">{photoError}</p> : null}
                {!live && !relayEnabled ? (
                  <p className="hint">{offlineHint}</p>
                ) : null}
                <div className="row">
                  <button
                    type="button"
                    disabled={photoBusy || (!live && !relayEnabled)}
                    onClick={() => void refreshPhonePhotos(0)}
                  >
                    Refresh
                  </button>
                  <select
                    value={photoAlbumId}
                    onChange={(e) => {
                      setPhotoAlbumId(e.target.value);
                      void refreshPhonePhotos(0, e.target.value);
                    }}
                    aria-label="Photo album"
                  >
                    <option value="">All photos</option>
                    {photoAlbums.map((album) => (
                      <option key={album.id} value={album.id}>
                        {album.name} ({album.count})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="ghost"
                    disabled={photoOffset <= 0 || photoBusy}
                    onClick={() =>
                      void refreshPhonePhotos(Math.max(0, photoOffset - 20))
                    }
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="ghost"
                    disabled={photoOffset + photoItems.length >= photoTotal}
                    onClick={() => void refreshPhonePhotos(photoOffset + 20)}
                  >
                    Next
                  </button>
                </div>
                <p className="muted small">
                  {photoItems.length} of {photoTotal}
                  {photoStatus?.backupEnabled
                    ? " · phone backup allowed"
                    : " · phone backup off"}
                </p>
                <div className="photo-grid">
                  {photoItems.map((photo) => (
                    <figure key={photo.id} className="photo-tile">
                      {photoThumbs[photo.id] ? (
                        <img src={photoThumbs[photo.id]} alt={photo.name} />
                      ) : (
                        <div className="photo-placeholder">{photo.name}</div>
                      )}
                      <figcaption>
                        <span>{photo.name}</span>
                        <button
                          type="button"
                          className="ghost"
                          onClick={() => void fetchPhonePhoto(photo, "full")}
                        >
                          Save
                        </button>
                      </figcaption>
                    </figure>
                  ))}
                </div>
                <hr className="divider" />
                <h3>Photo backup</h3>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={settings.photoBackupEnabled}
                    onChange={(e) => {
                      const next = saveSettings({
                        photoBackupEnabled: e.target.checked,
                      });
                      setSettings(next);
                    }}
                  />
                  Copy new camera-roll photos into a PC folder by year/month.
                  Never deletes.
                </label>
                <label className="stack">
                  Backup folder
                  <input
                    value={settings.photoBackupDir}
                    onChange={(e) => {
                      const next = saveSettings({
                        photoBackupDir: e.target.value,
                      });
                      setSettings(next);
                    }}
                    placeholder="Empty = incoming files folder"
                  />
                </label>
                <button
                  type="button"
                  className="ghost"
                  disabled={!settings.photoBackupEnabled || photoBusy}
                  onClick={() => void runPhotoBackup()}
                >
                  Back up now
                </button>
              </>
            )}
          </article>
        ) : null}

        {tab === "messages" ? (
          <article className="card">
            <h2>Phone messages</h2>
            {!settings.showPhoneMessages ? (
              <p className="hint">
                Turn on Show phone messages in Settings. The phone must also
                enable Share messages with PC.
              </p>
            ) : (
              <>
                <p className="muted small">
                  SMS/MMS threads come from the phone. Chat apps appear as
                  mirrored notifications and reply through the existing
                  notification path. Chat databases are never read. MMS
                  attachments save to the incoming-files folder and prefer LAN.
                </p>
                {messageStatus?.denied ? (
                  <p className="hint">
                    SMS permission is missing on the phone. Showing replyable
                    notifications only.
                  </p>
                ) : null}
                {messageError ? <p className="hint">{messageError}</p> : null}
                {!live && !relayEnabled ? (
                  <p className="hint">{offlineHint}</p>
                ) : null}
                <div className="row">
                  <button
                    type="button"
                    disabled={messageBusy || (!live && !relayEnabled)}
                    onClick={() => void refreshPhoneMessages()}
                  >
                    Refresh
                  </button>
                </div>
                <div className="row">
                  <div className="stack">
                    {mergeInboxThreads(
                      messageThreads
                        .filter((row) => row.source === "sms")
                        .map((row) => ({
                          id: row.id,
                          address: row.address,
                          snippet: row.snippet,
                          date: row.date,
                          unread: row.unread,
                          kind: row.kind,
                        })),
                      mirroredNotifications,
                      Boolean(messageStatus?.denied),
                    ).map((thread) => (
                      <button
                        key={`${thread.source}:${thread.id}:${thread.notificationKey ?? ""}`}
                        type="button"
                        className={
                          selectedMessageThread?.id === thread.id &&
                          selectedMessageThread.source === thread.source
                            ? ""
                            : "ghost"
                        }
                        onClick={() => void openMessageThread(thread)}
                      >
                        {thread.address} · {thread.snippet || "(empty)"}
                      </button>
                    ))}
                  </div>
                  <div className="stack">
                    {messageItems.map((item) => (
                      <p
                        key={`${item.kind}:${item.id}`}
                        className="muted small"
                      >
                        {item.direction === "out" ? "You" : item.address}:{" "}
                        {item.body}
                        {item.attachmentCount
                          ? ` · ${item.attachmentCount} attachment(s)`
                          : ""}
                        {item.kind === "mms" && item.attachmentCount ? (
                          <>
                            {" "}
                            <button
                              type="button"
                              className="ghost"
                              onClick={() => void fetchMmsAttachments(item)}
                            >
                              Save attachments
                            </button>
                          </>
                        ) : null}
                      </p>
                    ))}
                    {selectedMessageThread ? (
                      <>
                        <textarea
                          value={messageDraft}
                          onChange={(e) => setMessageDraft(e.target.value)}
                          placeholder="Reply"
                          rows={3}
                        />
                        <button
                          type="button"
                          disabled={!messageDraft.trim()}
                          onClick={() => void sendSelectedMessage()}
                        >
                          Send
                        </button>
                      </>
                    ) : null}
                    <hr className="divider" />
                    <h3>New SMS</h3>
                    <input
                      value={messageComposeAddress}
                      onChange={(e) => setMessageComposeAddress(e.target.value)}
                      placeholder="Phone number"
                    />
                    <textarea
                      value={messageComposeBody}
                      onChange={(e) => setMessageComposeBody(e.target.value)}
                      placeholder="Message"
                      rows={3}
                    />
                    <button
                      type="button"
                      disabled={
                        !messageComposeAddress.trim() ||
                        !messageComposeBody.trim()
                      }
                      onClick={() => void sendNewSms()}
                    >
                      Send SMS
                    </button>
                  </div>
                </div>
              </>
            )}
          </article>
        ) : null}

        {tab === "calls" ? (
          <article className="card">
            <h2>Phone calls</h2>
            {!settings.showPhoneCalls ? (
              <p className="hint">
                Turn on Show phone calls in Settings. The phone must also enable
                Share calls with PC.
              </p>
            ) : (
              <>
                <p className="muted small">
                  Incoming and active calls are mirrored as a notice. Dial-out
                  uses the phone. Answer and decline stay on the phone — this
                  app is not the default dialer. No call audio is sent.
                </p>
                {callStatus?.denied ? (
                  <p className="hint">
                    Call log permission is missing on the phone. History is
                    hidden; ringing notice still works if phone state is
                    granted.
                  </p>
                ) : null}
                {callError ? <p className="hint">{callError}</p> : null}
                {!live && !relayEnabled ? (
                  <p className="hint">{offlineHint}</p>
                ) : null}
                {liveCall && liveCall.state !== "idle" ? (
                  <p className="hint">{formatCallLabel(liveCall)}</p>
                ) : null}
                <div className="row">
                  <button
                    type="button"
                    disabled={callBusy || (!live && !relayEnabled)}
                    onClick={() => void refreshPhoneCalls()}
                  >
                    Refresh
                  </button>
                </div>
                <div className="stack">
                  {callHistory.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      className="ghost"
                      onClick={() => setCallDialNumber(row.number)}
                    >
                      {formatCallHistoryLine(row)}
                    </button>
                  ))}
                </div>
                <hr className="divider" />
                <h3>Dial on phone</h3>
                <input
                  value={callDialNumber}
                  onChange={(e) => setCallDialNumber(e.target.value)}
                  placeholder="Phone number"
                />
                <button
                  type="button"
                  disabled={!callDialNumber.trim() || (!live && !relayEnabled)}
                  onClick={() => void dialPhoneFromPc()}
                >
                  Call
                </button>
              </>
            )}
          </article>
        ) : null}

        {tab === "files" ? (
          <article className="card">
            <h2>Files</h2>
            {!live ? <p className="hint">{offlineHint}</p> : null}
            <p className="muted small">
              Incoming saves to <code>{incomingDirDisplay}</code>
            </p>
            <div className="row">
              <button
                type="button"
                disabled={!live && !relayEnabled}
                onClick={() => fileInputRef.current?.click()}
              >
                Send file to phone
              </button>
              {transferProgress ? (
                <button
                  type="button"
                  className="ghost"
                  onClick={() =>
                    session?.abortTransfer(
                      transferProgress.transferId,
                      "cancelled",
                    )
                  }
                >
                  Cancel transfer
                </button>
              ) : null}
            </div>
            {transferProgress ? (
              <p className="muted small">
                {transferProgress.direction === "out" ? "Sending" : "Receiving"}{" "}
                {transferProgress.name}: {transferProgress.percent}%
              </p>
            ) : null}
            <hr className="divider" />
            <h3>Folder sync → phone</h3>
            <label className="check">
              <input
                type="checkbox"
                checked={settings.folderSyncEnabled}
                onChange={(e) => {
                  const next = saveSettings({
                    folderSyncEnabled: e.target.checked,
                  });
                  setSettings(next);
                  log(
                    next.folderSyncEnabled
                      ? "folder sync on"
                      : "folder sync off",
                  );
                }}
              />
              Watch PC folder and auto-send new files
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={settings.folderSyncTwoWayEnabled}
                disabled={!settings.folderSyncEnabled}
                onChange={(e) => {
                  const next = saveSettings({
                    folderSyncTwoWayEnabled: e.target.checked,
                  });
                  setSettings(next);
                  log(
                    next.folderSyncTwoWayEnabled
                      ? "folder sync two-way on (needs phone opt-in too)"
                      : "folder sync two-way off",
                  );
                }}
              />
              Two-way sync with conflict copies (peer must opt in too)
            </label>
            <label className="stack">
              Sync folder
              <input
                value={settings.folderSyncDir}
                onChange={(e) => {
                  const next = saveSettings({
                    folderSyncDir: e.target.value,
                  });
                  setSettings(next);
                }}
                placeholder="I:\Downloads\Involvex-Sync"
                disabled={!settings.folderSyncEnabled}
              />
            </label>
            <p className="muted small">
              Status: {folderSyncStatus}
              {folderSyncLast ? ` · last ${folderSyncLast}` : ""}
            </p>
            <div className="row">
              <button
                type="button"
                className="ghost"
                disabled={!settings.folderSyncEnabled}
                onClick={() => void scanFolderSync()}
              >
                Scan now
              </button>
            </div>
            <p className="muted small">
              One-way PC → phone unless two-way is on here AND on the phone.
              Phone must have a save folder picked (SAF). Subfolders recreate on
              the phone (<code>notes/a.pdf</code>). Ledger keys stay flattened (
              <code>notes__a.pdf</code>) so already-synced files are not
              re-sent. Max {Math.floor(MAX_CHUNKED_FILE_BYTES / (1024 * 1024))}{" "}
              MiB per file. Two-way: files changed on both sides keep the
              original plus a <code>.conflict-…</code> copy; deletions are never
              synced; two-way bytes stay on LAN. Peer two-way:{" "}
              {peerFolderSyncTwoWay == null
                ? "not reported"
                : peerFolderSyncTwoWay
                  ? "on"
                  : "off"}
              .
            </p>
            <hr className="divider" />
            <h3>Folder sync → Google Drive</h3>
            <label className="check">
              <input
                type="checkbox"
                checked={settings.driveSyncEnabled}
                onChange={(e) => {
                  const next = saveSettings({
                    driveSyncEnabled: e.target.checked,
                  });
                  setSettings(next);
                  log(
                    next.driveSyncEnabled ? "drive sync on" : "drive sync off",
                  );
                }}
              />
              Upload new files from the sync folder via gws
            </label>
            <label className="stack">
              Drive folder ID (optional)
              <input
                value={settings.driveSyncFolderId}
                onChange={(e) => {
                  const next = saveSettings({
                    driveSyncFolderId: e.target.value,
                  });
                  setSettings(next);
                }}
                onBlur={(e) => {
                  // Accept a pasted Drive URL; keep free-text entry as-is.
                  const id = normalizeDriveFolderId(e.target.value);
                  const next = saveSettings({ driveSyncFolderId: id });
                  setSettings(next);
                }}
                placeholder="Leave empty for My Drive root"
                disabled={!settings.driveSyncEnabled}
              />
            </label>
            <p className="muted small">
              Status: {driveSyncStatus}
              {driveSyncLast ? ` · last ${driveSyncLast}` : ""}
            </p>
            <div className="row">
              <button
                type="button"
                className="ghost"
                onClick={() => void onProbeDrive()}
              >
                Test gws connection
              </button>
              <button
                type="button"
                className="ghost"
                disabled={!settings.driveSyncEnabled}
                onClick={() => void scanFolderSync()}
              >
                Scan now
              </button>
            </div>
            <p className="muted small">
              Requires <code>gws</code> on PATH and{" "}
              <code>gws auth login -s drive</code>. Uses the same sync folder as
              phone sync; either sink can run alone or together.
            </p>
            <hr className="divider" />
            <h3>Drive files</h3>
            <p className="muted small">
              Read-only listing of My Drive via{" "}
              <code>gws drive files list</code>.{" "}
              {driveBrowser.crumbs.length > 0
                ? `In: ${driveBrowser.crumbs[driveBrowser.crumbs.length - 1].name}`
                : "My Drive root"}
            </p>
            <div className="row">
              <button
                type="button"
                className="ghost"
                disabled={driveBrowser.busy}
                onClick={onDriveListOrRefresh}
              >
                {driveBrowser.busy ? "Loading…" : "List / refresh"}
              </button>
              <button
                type="button"
                className="ghost"
                disabled={driveBrowser.busy || driveBrowser.crumbs.length === 0}
                onClick={onDriveUp}
              >
                Up
              </button>
              <button
                type="button"
                className="ghost"
                disabled={driveBrowser.busy}
                onClick={onDriveRoot}
              >
                Root
              </button>
              {driveBrowser.tokenStack.length > 0 ? (
                <button
                  type="button"
                  className="ghost"
                  disabled={driveBrowser.busy}
                  onClick={onDriveNewer}
                >
                  Newer
                </button>
              ) : null}
              {driveBrowser.nextToken ? (
                <button
                  type="button"
                  className="ghost"
                  disabled={driveBrowser.busy}
                  onClick={onDriveOlder}
                >
                  Older
                </button>
              ) : null}
              <button
                type="button"
                className="ghost"
                disabled={driveBrowser.busy}
                onClick={onUseDriveFolderAsSync}
              >
                Use as sync folder
              </button>
            </div>
            {driveBrowser.error ? (
              <p className="muted small">Error: {driveBrowser.error}</p>
            ) : null}
            {driveBrowser.files.length > 0 ? (
              <ul className="history" aria-busy={driveBrowser.busy}>
                {driveBrowser.files.map((entry) => {
                  const folder = isDriveFolder(entry);
                  const meta = [
                    folder ? "folder" : formatDriveSize(entry.size),
                    formatDriveTime(entry.modifiedTime),
                    driveBrowser.syncedIds.has(entry.id) ? "synced" : "",
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        className="linkish"
                        title={entry.id}
                        disabled={driveBrowser.busy}
                        onClick={() =>
                          folder
                            ? onDriveEnter(entry)
                            : void onOpenDriveEntry(entry)
                        }
                      >
                        {entry.name}
                      </button>
                      <span className="muted small drive-meta">{meta}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="muted small">
                {driveBrowser.busy
                  ? "Fetching…"
                  : driveBrowser.started
                    ? "This folder is empty."
                    : "No files listed yet — press “List / refresh”."}
              </p>
            )}
            <p className="muted small">
              Read-only: opens files in the Drive web UI. Folder rows drill in;
              page size {DRIVE_PAGE_SIZE_DEFAULT}.
            </p>
          </article>
        ) : null}

        {tab === "notes" ? (
          <NotesVaultPanel
            live={live}
            notes={notes}
            noteTitle={noteTitle}
            noteBody={noteBody}
            editingNoteId={editingNoteId}
            onNoteTitle={setNoteTitle}
            onNoteBody={setNoteBody}
            onSaveNote={() => {
              if (!noteTitle.trim() && !noteBody.trim()) return;
              const {
                notes: next,
                note,
                pending,
              } = upsertLocalNote({
                id: editingNoteId,
                title: noteTitle.trim() || "Untitled",
                body: noteBody,
              });
              setNotes(next);
              setNoteTitle("");
              setNoteBody("");
              setEditingNoteId(undefined);
              const s = sessionRef.current;
              if (s && live) {
                void s
                  .sendNoteUpsert(note)
                  .then(() =>
                    clearPendingNoteOps(
                      pending.filter(
                        (p) =>
                          !(p.op === "upsert" && p.note.id === note.id) &&
                          !(p.op === "delete" && p.id === note.id),
                      ),
                    ),
                  )
                  .catch((e) => log(`note sync queued: ${String(e)}`));
              }
            }}
            onCancelEdit={() => {
              setEditingNoteId(undefined);
              setNoteTitle("");
              setNoteBody("");
            }}
            onEditNote={(n) => {
              setEditingNoteId(n.id);
              setNoteTitle(n.title);
              setNoteBody(n.body);
            }}
            onDeleteNote={(n) => {
              const { notes: next, pending } = deleteLocalNote(n.id);
              setNotes(next);
              const del = pending.find(
                (p) => p.op === "delete" && p.id === n.id,
              );
              const s = sessionRef.current;
              if (s && live && del && del.op === "delete") {
                void s
                  .sendNoteDelete({
                    id: del.id,
                    updatedAt: del.updatedAt,
                  })
                  .then(() =>
                    clearPendingNoteOps(
                      pending.filter(
                        (p) => !(p.op === "delete" && p.id === n.id),
                      ),
                    ),
                  )
                  .catch((e) => log(`note delete queued: ${String(e)}`));
              }
            }}
            vaultUnlocked={vaultUnlocked}
            secrets={secrets}
            secretLabel={secretLabel}
            secretKind={secretKind}
            secretValue={secretValue}
            revealedSecrets={revealedSecrets}
            onSecretLabel={setSecretLabel}
            onSecretKind={setSecretKind}
            onSecretValue={setSecretValue}
            onLockVault={() => {
              lockVault();
              setVaultUnlocked(false);
              setRevealedSecrets({});
            }}
            onUnlockVault={() => {
              void (async () => {
                const ok = await unlockVault();
                const unlocked = ok && isVaultUnlocked();
                setVaultUnlocked(unlocked);
                if (unlocked) setVaultUnlockEpoch((n) => n + 1);
                if (!ok) toast("Could not unlock vault", "err");
              })();
            }}
            onEnableVault={() => {
              void (async () => {
                try {
                  const { keyHex, created } = await ensureVaultKey();
                  setVaultUnlocked(true);
                  setVaultUnlockEpoch((n) => n + 1);
                  if (created) {
                    queueVaultKeyShare(keyHex);
                    const s = sessionRef.current;
                    if (s && live) {
                      await s.sendVaultKeyShare(keyHex);
                      clearPendingSecretOps(
                        loadPendingSecretOps().filter(
                          (p) => p.op !== "vault_key_share",
                        ),
                      );
                    }
                  }
                  toast("Vault ready", "ok");
                } catch (e) {
                  toast(`Vault: ${String(e)}`, "err");
                }
              })();
            }}
            onSaveSecret={() => {
              void (async () => {
                if (!secretLabel.trim() || !secretValue.trim()) return;
                try {
                  if (!(await hasVaultKey())) {
                    const { keyHex, created } = await ensureVaultKey();
                    if (created) queueVaultKeyShare(keyHex);
                  } else if (!isVaultUnlocked()) {
                    const ok = await unlockVault();
                    if (!ok) throw new Error("vault locked");
                  }
                  setVaultUnlocked(true);
                  setVaultUnlockEpoch((n) => n + 1);
                  const {
                    secrets: next,
                    secret,
                    pending,
                  } = upsertLocalSecret({
                    label: secretLabel.trim(),
                    kind: secretKind,
                    value: secretValue,
                  });
                  setSecrets(next);
                  setSecretLabel("");
                  setSecretValue("");
                  const s = sessionRef.current;
                  if (s && live) {
                    const keyPending = pending.find(
                      (p) => p.op === "vault_key_share",
                    );
                    if (keyPending && keyPending.op === "vault_key_share") {
                      await s.sendVaultKeyShare(keyPending.keyHex);
                    }
                    await s.sendSecretUpsert({
                      id: secret.id,
                      updatedAt: secret.updatedAt,
                      ciphertext: secret.ciphertext,
                      nonce: secret.nonce,
                      meta: {
                        label: secret.label,
                        kind: secret.kind,
                      },
                    });
                    clearPendingSecretOps(
                      pending.filter(
                        (p) =>
                          !(
                            p.op === "vault_key_share" ||
                            (p.op === "upsert" && p.secret.id === secret.id) ||
                            (p.op === "delete" && p.id === secret.id)
                          ),
                      ),
                    );
                  }
                } catch (e) {
                  toast(String(e), "err");
                }
              })();
            }}
            onRevealSecret={(sec) => {
              void (async () => {
                try {
                  if (!isVaultUnlocked()) {
                    const ok = await unlockVault();
                    if (!ok) throw new Error("vault locked");
                    setVaultUnlocked(true);
                    setVaultUnlockEpoch((n) => n + 1);
                  }
                  const value = revealSecretValue(sec);
                  setRevealedSecrets((prev) => ({
                    ...prev,
                    [sec.id]: value,
                  }));
                } catch (e) {
                  toast(String(e), "err");
                }
              })();
            }}
            onCopySecret={(secretId) => {
              const value = revealedSecrets[secretId];
              if (!value) return;
              void (async () => {
                await writeText(value);
                scheduleSecretClipboardClear(value, {
                  read: () => readText(),
                  write: (next) => writeText(next),
                });
                toast(
                  `Copied — clears in ${SECRET_CLIPBOARD_CLEAR_MS / 1000}s`,
                  "ok",
                );
              })();
            }}
            onDeleteSecret={(sec) => {
              const { secrets: next, pending } = deleteLocalSecret(sec.id);
              setSecrets(next);
              setRevealedSecrets((prev) => {
                const n = { ...prev };
                delete n[sec.id];
                return n;
              });
              const del = pending.find(
                (p) => p.op === "delete" && p.id === sec.id,
              );
              const s = sessionRef.current;
              if (s && live && del && del.op === "delete") {
                void s
                  .sendSecretDelete({
                    id: del.id,
                    updatedAt: del.updatedAt,
                  })
                  .then(() =>
                    clearPendingSecretOps(
                      pending.filter(
                        (p) => !(p.op === "delete" && p.id === sec.id),
                      ),
                    ),
                  )
                  .catch((e) => log(`secret delete queued: ${String(e)}`));
              }
            }}
          />
        ) : null}

        {tab === "commands" ? (
          <div className="panel-grid">
            <article className="card">
              <h2>Termux on phone</h2>
              {!live ? <p className="hint">{offlineHint}</p> : null}
              <p className="muted small">
                Runs via InVx Termux when the phone allows remote Termux.
              </p>
              <label className="stack">
                Command
                <textarea
                  value={termuxCmd}
                  onChange={(e) => setTermuxCmd(e.target.value)}
                  rows={3}
                  placeholder="echo hello"
                  disabled={!live}
                />
              </label>
              <button
                type="button"
                disabled={!live || !termuxCmd.trim()}
                onClick={() => void onRunTermux()}
              >
                Run on phone
              </button>
            </article>
            <article className="card">
              <h2>ADB (local)</h2>
              <p className="muted small">
                Runs <code>adb shell …</code> on this PC (USB/Wi‑Fi debugging).
              </p>
              <label className="stack">
                Device
                <div className="row">
                  <select
                    value={adbSelectedSerial}
                    onChange={(e) => {
                      const serial = e.target.value;
                      const next = saveSettings({ adbSerial: serial });
                      setSettings(next);
                    }}
                    disabled={adbDevicesBusy}
                  >
                    <option value="">Auto (single connected device)</option>
                    {adbDevices.map((d) => (
                      <option key={d.serial} value={d.serial}>
                        {deviceLabel(d)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="ghost"
                    disabled={adbDevicesBusy}
                    onClick={() => void refreshAdbDevices()}
                  >
                    {adbDevicesBusy ? "…" : "Refresh"}
                  </button>
                </div>
              </label>
              {adbDevicesError ? (
                <p className="status-err small">{adbDevicesError}</p>
              ) : adbStaleSetting ? (
                <p className="muted small">
                  Saved serial {settings.adbSerial} is not connected — using
                  auto-detection.
                </p>
              ) : null}
              {adbDevices.length > 0 && !adbDevicesBusy ? (
                <p className="muted small">
                  {adbDevices.filter(isUsableForCapture).length} of{" "}
                  {adbDevices.length} device(s) ready
                </p>
              ) : null}
              <div className="row">
                <button
                  type="button"
                  disabled={screenshotBusy}
                  onClick={() => void onScreenshot()}
                >
                  {screenshotBusy ? "Capturing…" : "Screenshot → clipboard"}
                </button>
                <button
                  type="button"
                  disabled={mirrorBusy || mirrorRunning}
                  onClick={() => void onStartMirror()}
                >
                  {mirrorBusy && !mirrorRunning ? "Starting…" : "Start Mirror"}
                </button>
                <button
                  type="button"
                  className="ghost"
                  disabled={mirrorBusy || !mirrorRunning}
                  onClick={() => void onStopMirror()}
                >
                  Stop Mirror
                </button>
                <button
                  type="button"
                  className="ghost"
                  disabled={mirrorBusy}
                  onClick={() => void onOpenEscrcpy()}
                >
                  Open in Escrcpy
                </button>
                <button
                  type="button"
                  className="ghost"
                  disabled={!phoneScreenStream?.listening}
                  onClick={() => void onOpenPhoneScreenStream()}
                  title="Open the phone’s LAN HTTP watch page in the browser"
                >
                  Open screen stream
                </button>
              </div>
              {mirrorRunning ? (
                <p className="status-ok small">Mirror running (local scrcpy)</p>
              ) : (
                <p className="muted small">
                  Mirror needs USB/Wi‑Fi ADB — independent of Sync Live/relay.
                </p>
              )}
              {phoneScreenStream?.listening ? (
                <p className="status-ok small">
                  Phone LAN stream ready —{" "}
                  {phoneScreenStream.urls[0] ??
                    `port ${phoneScreenStream.port}`}
                </p>
              ) : (
                <p className="muted small">
                  Phone HTTP screen stream: start it on the phone Home card
                  (same Wi‑Fi). Frames never use the relay.
                </p>
              )}
              <p className="muted small">Input presets</p>
              <div className="row">
                <button
                  type="button"
                  className="ghost"
                  onClick={() => void onAdbInputPreset("home")}
                >
                  Home
                </button>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => void onAdbInputPreset("back")}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => void onAdbInputPreset("recents")}
                >
                  Recents
                </button>
              </div>
              <label className="stack">
                Shell command
                <textarea
                  value={adbCmd}
                  onChange={(e) => setAdbCmd(e.target.value)}
                  rows={3}
                  placeholder="pm list packages -3"
                />
              </label>
              <button
                type="button"
                disabled={!adbCmd.trim()}
                onClick={() => void onRunAdb()}
              >
                Run adb shell
              </button>
            </article>
            <article className="card">
              <h2>Output</h2>
              <pre className="mono small cmd-out">
                {cmdOutput || "No output yet."}
              </pre>
            </article>
          </div>
        ) : null}

        {settings.showPhoneTerminal ? (
          <div className="terminal-tab" hidden={tab !== "terminal"}>
            <TerminalPanel
              live={live}
              peerName={peer?.name ?? "phone"}
              session={session}
              sinkRef={terminalSinkRef}
            />
          </div>
        ) : tab === "terminal" ? (
          <article className="card">
            <h2>Phone terminal</h2>
            <p className="hint">
              Turn on Show phone terminal in Settings. The phone must also
              enable Allow remote terminal from PC. LAN only.
            </p>
          </article>
        ) : null}

        {tab === "keyboard" ? (
          <article className="card">
            <h2>Sync Keyboard</h2>
            <div className="lights">
              <span className={`light ${settings.sendKeysToPhone ? "on" : ""}`}>
                <span className="dot" /> Setting
              </span>
              <span className={`light ${live ? "on" : ""}`}>
                <span className="dot" /> WS live
              </span>
              <span className={`light ${phoneKeyboardActive ? "on" : ""}`}>
                <span className="dot" />{" "}
                {phoneKeyboardMode === "a11y"
                  ? "Phone a11y"
                  : phoneKeyboardMode === "ime"
                    ? "Phone IME"
                    : "Phone recv"}
              </span>
            </div>
            {keyboardReady ? (
              <p className="status-ok">
                Typing to phone via{" "}
                {phoneKeyboardMode === "a11y" ? "accessibility" : "IME"}
              </p>
            ) : (
              <p className="muted small">
                {!settings.sendKeysToPhone
                  ? "Enable “Send keys to phone” in Settings."
                  : !live
                    ? offlineHint
                    : "On the phone: select Sync Keyboard IME, or enable accessibility receive."}
              </p>
            )}
            <label className="stack">
              Text
              <textarea
                value={keyboardText}
                onChange={(e) => setKeyboardText(e.target.value)}
                rows={3}
                placeholder="Type here, then Send…"
                disabled={!keyboardReady}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.shiftKey) return;
                  e.preventDefault();
                  void sendKeyboardText();
                }}
              />
            </label>
            <div className="row">
              <button
                type="button"
                disabled={!keyboardReady || !keyboardText}
                onClick={() => void sendKeyboardText()}
              >
                Send
              </button>
              <button
                type="button"
                disabled={!keyboardReady}
                onClick={() => {
                  void session
                    ?.sendKeyboardKey("backspace")
                    .then(() => {
                      log("backspace → phone");
                      toast("Backspace", "ok");
                    })
                    .catch((e) => {
                      log(`keyboard: ${String(e)}`);
                      toast("Keyboard failed", "err");
                    });
                }}
              >
                Backspace
              </button>
              <button
                type="button"
                disabled={!keyboardReady}
                onClick={() => {
                  void session
                    ?.sendKeyboardKey("enter")
                    .then(() => {
                      log("enter → phone");
                      toast("Enter", "ok");
                    })
                    .catch((e) => {
                      log(`keyboard: ${String(e)}`);
                      toast("Keyboard failed", "err");
                    });
                }}
              >
                Enter
              </button>
            </div>
          </article>
        ) : null}

        {tab === "history" ? (
          <div className="stack">
            <article className="card">
              <h2>Timeline</h2>
              <p className="hint">
                Local activity from clipboard, files, notifications, messages,
                and calls. Search stays on this PC.
              </p>
              <input
                type="search"
                placeholder="Search timeline…"
                value={timelineQuery}
                onChange={(e) => setTimelineQuery(e.target.value)}
                aria-label="Search timeline"
              />
              {timelineRows.length === 0 ? (
                <p className="muted small">
                  {timelineQuery.trim()
                    ? "No matches for that query."
                    : "Nothing yet."}
                </p>
              ) : (
                <ul className="history">
                  {timelineRows.slice(0, 50).map((row) => (
                    <li key={row.id}>
                      <strong>
                        {row.kind} · {row.title}
                      </strong>
                      <span className="muted small">
                        {row.detail}
                        {row.ts != null
                          ? ` · ${formatRelativeTime(row.ts)}`
                          : " · undated"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </article>
            <article className="card">
              <h2>Clipboard history</h2>
              {!live ? <p className="hint">{offlineHint}</p> : null}
              <input
                type="search"
                placeholder="Search history…"
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                aria-label="Search clipboard history"
              />
              {history.length === 0 ? (
                <p className="muted small">Nothing yet.</p>
              ) : (
                (() => {
                  const visible = sortClipboardHistory(
                    filterClipboardHistory(history, historyQuery),
                  );
                  if (visible.length === 0) {
                    return (
                      <p className="muted small">No matches for that query.</p>
                    );
                  }
                  return (
                    <ul className="history">
                      {visible.map((entry) => (
                        <li key={entry.id}>
                          <button
                            type="button"
                            className="linkish"
                            onClick={() => void copyHistoryEntry(entry)}
                            title="Copy"
                          >
                            {entry.pinned ? "📌 " : ""}[{entry.direction}]
                            {entry.kind === "image" ? " 🖼 " : " "}
                            {entry.text.slice(0, 120)}
                            {entry.text.length > 120 ? "…" : ""}
                          </button>
                          <button
                            type="button"
                            className="ghost"
                            onClick={() => void copyHistoryEntry(entry)}
                            title="Copy to clipboard"
                          >
                            Copy
                          </button>
                          <button
                            type="button"
                            className="ghost"
                            onClick={() => {
                              const { entries } = toggleClipboardHistoryPin(
                                entry.id,
                              );
                              setHistory(entries);
                            }}
                            title={entry.pinned ? "Unpin" : "Pin"}
                          >
                            {entry.pinned ? "Unpin" : "Pin"}
                          </button>
                          <button
                            type="button"
                            disabled={!canSend}
                            onClick={() => void resendHistory(entry)}
                          >
                            Send
                          </button>
                          <button
                            type="button"
                            className="ghost"
                            onClick={() => {
                              const { entries, removed } =
                                removeClipboardHistory(entry.id);
                              setHistory(entries);
                              if (
                                removed &&
                                (removed.kind ?? "text") === "text"
                              ) {
                                void sessionRef.current
                                  ?.sendClipboardHistoryDelete({
                                    id: removed.id,
                                    updatedAt: Date.now(),
                                  })
                                  .catch((e) =>
                                    log(
                                      `history delete sync: ${e instanceof Error ? e.message : String(e)}`,
                                    ),
                                  );
                              }
                            }}
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  );
                })()
              )}
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  const prev = clearClipboardHistory();
                  setHistory([]);
                  for (const row of prev) {
                    if ((row.kind ?? "text") !== "text") continue;
                    void sessionRef.current
                      ?.sendClipboardHistoryDelete({
                        id: row.id,
                        updatedAt: Date.now(),
                      })
                      .catch(() => {
                        /* best-effort */
                      });
                  }
                }}
              >
                Clear history
              </button>
            </article>
          </div>
        ) : null}

        {tab === "settings" ? (
          <div className="workspace-grid">
            <div className="col-7">
              <article className="card">
                <div className="stack gap-xs">
                  <h2>Appearance</h2>
                  <p className="muted small">
                    Choose the color palette for the Windows desktop window.
                  </p>
                </div>
                <div className="theme-row">
                  {themeOptions.map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={settings.theme === id}
                      className={settings.theme === id ? "active" : "ghost"}
                      onClick={() => {
                        const next = saveSettings({ theme: id });
                        setSettings(next);
                        log(`theme → ${id}`);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </article>

              <article className="card">
                <h2>Clipboard &amp; history</h2>
                <ToggleSwitch
                  checked={settings.autoClipboardSync}
                  label="Auto sync clipboard"
                  description="Automatically forward new OS clipboard entries to active peer"
                  onChange={(val) => {
                    const next = saveSettings({ autoClipboardSync: val });
                    setSettings(next);
                    log(
                      next.autoClipboardSync
                        ? "auto clipboard sync on"
                        : "auto clipboard sync off",
                    );
                  }}
                />
                <ToggleSwitch
                  checked={settings.autoClipboardImages}
                  disabled={!settings.autoClipboardSync}
                  label="Include images / screenshots"
                  description="Phone must also enable auto sync. Images stay under 2 MiB."
                  onChange={(val) => {
                    const next = saveSettings({ autoClipboardImages: val });
                    setSettings(next);
                    log(
                      next.autoClipboardImages
                        ? "clipboard images on"
                        : "clipboard images off",
                    );
                  }}
                />
                <div className="setting-row">
                  <span className="setting-label">History retention</span>
                  <select
                    className="compact-select"
                    aria-label="History retention"
                    value={settings.clipboardHistoryMax}
                    onChange={(e) => {
                      const max = parseClipboardHistoryMax(
                        Number(e.target.value),
                      );
                      setClipboardHistoryMax(max);
                      const next = saveSettings({ clipboardHistoryMax: max });
                      setSettings(next);
                      setHistory(loadClipboardHistory());
                      log(`clipboard history max → ${max}`);
                    }}
                  >
                    <option value={10}>10 entries</option>
                    <option value={25}>25 entries</option>
                    <option value={50}>50 entries</option>
                  </select>
                </div>
                <p className="muted small">
                  Auto-sync rules stay on this PC. They can skip or route a
                  clip; they never open a URL from the clipboard.
                </p>
                <ul className="rule-list">
                  {clipboardRules.map((rule) => (
                    <li key={rule.id}>
                      <label className="row">
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={(e) => {
                            const next = saveClipboardRules(
                              clipboardRules.map((row) =>
                                row.id === rule.id
                                  ? { ...row, enabled: e.target.checked }
                                  : row,
                              ),
                            );
                            setClipboardRules(next);
                          }}
                        />
                        Enabled
                      </label>
                      <select
                        aria-label="Rule kind"
                        value={rule.kind}
                        onChange={(e) => {
                          const kind =
                            e.target.value === "image" ? "image" : "text";
                          const next = saveClipboardRules(
                            clipboardRules.map((row) =>
                              row.id === rule.id
                                ? {
                                    ...row,
                                    kind,
                                    maxImageBytes:
                                      kind === "image"
                                        ? (row.maxImageBytes ?? 2_000_000)
                                        : undefined,
                                  }
                                : row,
                            ),
                          );
                          setClipboardRules(next);
                        }}
                      >
                        <option value="text">Text</option>
                        <option value="image">Image</option>
                      </select>
                      {rule.kind === "text" ? (
                        <input
                          value={rule.pattern}
                          placeholder="Regex, e.g. ^otp:"
                          aria-label="Rule pattern"
                          aria-invalid={isInvalidClipboardPattern(rule)}
                          onChange={(e) => {
                            const next = saveClipboardRules(
                              clipboardRules.map((row) =>
                                row.id === rule.id
                                  ? { ...row, pattern: e.target.value }
                                  : row,
                              ),
                            );
                            setClipboardRules(next);
                          }}
                        />
                      ) : (
                        <input
                          type="number"
                          min={1}
                          value={rule.maxImageBytes ?? ""}
                          placeholder="All images (or bytes above)"
                          aria-label="Max image bytes"
                          onChange={(e) => {
                            const n = Number(e.target.value);
                            const next = saveClipboardRules(
                              clipboardRules.map((row) =>
                                row.id === rule.id
                                  ? {
                                      ...row,
                                      maxImageBytes:
                                        Number.isFinite(n) && n > 0
                                          ? n
                                          : undefined,
                                    }
                                  : row,
                              ),
                            );
                            setClipboardRules(next);
                          }}
                        />
                      )}
                      <select
                        aria-label="Rule action"
                        value={rule.action}
                        onChange={(e) => {
                          const action =
                            e.target.value === "route"
                              ? "route"
                              : e.target.value === "allow"
                                ? "allow"
                                : "skip";
                          const next = saveClipboardRules(
                            clipboardRules.map((row) =>
                              row.id === rule.id ? { ...row, action } : row,
                            ),
                          );
                          setClipboardRules(next);
                        }}
                      >
                        <option value="skip">Skip</option>
                        <option value="route">Route to peer</option>
                        <option value="allow">Allow</option>
                      </select>
                      {rule.action === "route" ? (
                        <select
                          aria-label="Route target"
                          value={rule.targetPeerId ?? ""}
                          onChange={(e) => {
                            const next = saveClipboardRules(
                              clipboardRules.map((row) =>
                                row.id === rule.id
                                  ? {
                                      ...row,
                                      targetPeerId: e.target.value || undefined,
                                    }
                                  : row,
                              ),
                            );
                            setClipboardRules(next);
                          }}
                        >
                          <option value="">Choose peer</option>
                          {rule.targetPeerId &&
                          !peers.some(
                            (p) => p.deviceId === rule.targetPeerId,
                          ) ? (
                            <option value={rule.targetPeerId} disabled>
                              Removed device
                            </option>
                          ) : null}
                          {peers.map((p) => (
                            <option key={p.deviceId} value={p.deviceId}>
                              {peerDisplayName(p)}
                            </option>
                          ))}
                        </select>
                      ) : null}
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => {
                          const next = saveClipboardRules(
                            clipboardRules.filter((row) => row.id !== rule.id),
                          );
                          setClipboardRules(next);
                        }}
                      >
                        Remove
                      </button>
                      {isInvalidClipboardPattern(rule) ? (
                        <p className="small rule-note" role="alert">
                          Invalid regular expression.
                          {rule.enabled && rule.action !== "allow"
                            ? " Text auto-sync is paused until you fix or disable this rule."
                            : ""}
                        </p>
                      ) : null}
                      {rule.action === "route" &&
                      !peers.some((p) => p.deviceId === rule.targetPeerId) ? (
                        <p className="small rule-note">
                          {rule.targetPeerId
                            ? "The target device was removed."
                            : "Choose a target device."}{" "}
                          Matching clipboard content will not be sent.
                        </p>
                      ) : null}
                      {rule.kind === "image" ? (
                        <p className="muted small rule-note">
                          {rule.maxImageBytes != null
                            ? `Applies to images larger than ${rule.maxImageBytes} raw bytes.`
                            : "Applies to all images. Enter a size in raw bytes to limit this rule."}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    const next = saveClipboardRules([
                      ...clipboardRules,
                      createClipboardRule({ action: "skip", kind: "text" }),
                    ]);
                    setClipboardRules(next);
                  }}
                >
                  Add rule
                </button>
              </article>

              <article className="card">
                <h2>Remote permissions</h2>
                <ToggleSwitch
                  checked={settings.sendKeysToPhone}
                  label="Send keys to phone"
                  description="Allow sending keyboard input from Desktop to active phone"
                  onChange={(val) => {
                    const next = saveSettings({ sendKeysToPhone: val });
                    setSettings(next);
                    log(
                      next.sendKeysToPhone
                        ? "send keys to phone on"
                        : "send keys to phone off",
                    );
                  }}
                />
                <ToggleSwitch
                  checked={settings.allowRemotePwsh}
                  label="Allow remote PowerShell from phone"
                  description="Opt-in gate for phone → PC PowerShell execution"
                  onChange={(val) => {
                    const next = saveSettings({ allowRemotePwsh: val });
                    setSettings(next);
                    log(
                      next.allowRemotePwsh
                        ? "remote PowerShell on"
                        : "remote PowerShell off",
                    );
                    toast(
                      next.allowRemotePwsh
                        ? "Phone can run PowerShell here"
                        : "Remote PowerShell disabled",
                      "info",
                    );
                  }}
                />
                <ToggleSwitch
                  checked={settings.showPhoneTerminal}
                  label="Show phone terminal"
                  description="Interactive Termux PTY on the Terminal tab. LAN only. The phone must enable Allow remote terminal from PC."
                  onChange={(val) => {
                    const next = saveSettings({ showPhoneTerminal: val });
                    setSettings(next);
                    log(
                      next.showPhoneTerminal
                        ? "phone terminal on"
                        : "phone terminal off",
                    );
                  }}
                />
                <ToggleSwitch
                  checked={settings.allowRemoteAdbScreencap}
                  label="Allow phone to request ADB screenshot"
                  description="Runs local adb screencap and returns image via clipboard sync"
                  onChange={(val) => {
                    const next = saveSettings({
                      allowRemoteAdbScreencap: val,
                    });
                    setSettings(next);
                    log(
                      next.allowRemoteAdbScreencap
                        ? "remote adb screencap on"
                        : "remote adb screencap off",
                    );
                  }}
                />
              </article>

              <article className="card">
                <h2>Folder sync &amp; Drive</h2>
                <ToggleSwitch
                  checked={settings.folderSyncEnabled}
                  label="Folder sync (PC → phone)"
                  description="Watch outbound folder and push new files to active peer"
                  onChange={(val) => {
                    const next = saveSettings({ folderSyncEnabled: val });
                    setSettings(next);
                  }}
                />
                <ToggleSwitch
                  checked={settings.folderSyncTwoWayEnabled}
                  label="Two-way folder sync with conflict copies"
                  description="Only active when the phone also opts in. Both-sided changes keep the original plus a conflict copy; deletions are never synced; LAN only"
                  onChange={(val) => {
                    const next = saveSettings({
                      folderSyncTwoWayEnabled: val,
                    });
                    setSettings(next);
                    log(
                      next.folderSyncTwoWayEnabled
                        ? "folder sync two-way on (needs phone opt-in too)"
                        : "folder sync two-way off",
                    );
                  }}
                />
                <ToggleSwitch
                  checked={settings.driveSyncEnabled}
                  label="Folder sync (PC → Google Drive via gws)"
                  description="Requires gws CLI on PATH"
                  onChange={(val) => {
                    const next = saveSettings({ driveSyncEnabled: val });
                    setSettings(next);
                  }}
                />
                <label className="stack">
                  Outbound sync folder
                  <input
                    value={settings.folderSyncDir}
                    onChange={(e) => {
                      const next = saveSettings({
                        folderSyncDir: e.target.value,
                      });
                      setSettings(next);
                    }}
                    placeholder="I:\Downloads\Involvex-Sync"
                  />
                </label>
                <label className="stack">
                  Drive folder ID
                  <input
                    value={settings.driveSyncFolderId}
                    onChange={(e) => {
                      const next = saveSettings({
                        driveSyncFolderId: e.target.value,
                      });
                      setSettings(next);
                    }}
                    onBlur={(e) => {
                      const id = normalizeDriveFolderId(e.target.value);
                      setSettings(saveSettings({ driveSyncFolderId: id }));
                    }}
                    placeholder="Empty = My Drive root"
                  />
                </label>
              </article>
            </div>

            <div className="col-5">
              <article className="card">
                <h2>System &amp; tray</h2>
                <ToggleSwitch
                  checked={settings.showPhoneNotifications}
                  label="Show phone notifications"
                  description="Display mirrored Android alerts as Windows toasts and allow replies from Send"
                  onChange={(val) => {
                    const next = saveSettings({
                      showPhoneNotifications: val,
                    });
                    setSettings(next);
                    if (!next.showPhoneNotifications) {
                      setMirroredNotifications([]);
                      setNotificationReplyDrafts({});
                    }
                    log(
                      next.showPhoneNotifications
                        ? "phone notifications on"
                        : "phone notifications off",
                    );
                  }}
                />
                <ToggleSwitch
                  checked={settings.showPhoneCalls}
                  label="Show phone calls"
                  description="Mirror ringing/active calls, list recent calls, and dial from this PC. Needs Share calls on the phone. No audio, no answer/decline."
                  onChange={(val) => {
                    const next = saveSettings({ showPhoneCalls: val });
                    setSettings(next);
                    if (!next.showPhoneCalls) {
                      setCallHistory([]);
                      setLiveCall(null);
                      setCallError("");
                    }
                    log(
                      next.showPhoneCalls
                        ? "phone calls on"
                        : "phone calls off",
                    );
                  }}
                />
                <ToggleSwitch
                  checked={settings.showPhoneMessages}
                  label="Show phone messages"
                  description="Read SMS/MMS threads and send SMS. Chat apps use mirrored notification replies. Needs Share messages on the phone."
                  onChange={(val) => {
                    const next = saveSettings({ showPhoneMessages: val });
                    setSettings(next);
                    if (!next.showPhoneMessages) {
                      setMessageThreads([]);
                      setMessageItems([]);
                      setSelectedMessageThread(null);
                    }
                    log(
                      next.showPhoneMessages
                        ? "phone messages on"
                        : "phone messages off",
                    );
                  }}
                />
                <ToggleSwitch
                  checked={settings.showPhonePhotos}
                  label="Show phone photos"
                  description="Browse the phone camera roll and optionally back up new photos. Needs Share photos on the phone."
                  onChange={(val) => {
                    const next = saveSettings({
                      showPhonePhotos: val,
                      photoBackupEnabled: val
                        ? settings.photoBackupEnabled
                        : false,
                    });
                    setSettings(next);
                    log(
                      next.showPhonePhotos
                        ? "phone photos on"
                        : "phone photos off",
                    );
                  }}
                />
                <ToggleSwitch
                  checked={settings.showPhoneLocation}
                  label="Show phone location"
                  description="Request a one-shot current location from the phone. Needs Share location on the phone."
                  onChange={(val) => {
                    const next = saveSettings({ showPhoneLocation: val });
                    setSettings(next);
                    if (!next.showPhoneLocation) {
                      lastLocationRef.current = null;
                      setLastLocation(null);
                    }
                    log(
                      next.showPhoneLocation
                        ? "phone location on"
                        : "phone location off",
                    );
                  }}
                />
                <ToggleSwitch
                  checked={settings.showPhoneCamera}
                  label="Show phone camera"
                  description="Request a still photo. The phone must approve each capture. Large photos prefer LAN."
                  onChange={(val) => {
                    const next = saveSettings({ showPhoneCamera: val });
                    setSettings(next);
                    if (!next.showPhoneCamera) {
                      lastCameraRef.current = null;
                      setLastCamera(null);
                    }
                    log(
                      next.showPhoneCamera
                        ? "phone camera on"
                        : "phone camera off",
                    );
                  }}
                />
                <ToggleSwitch
                  checked={settings.showPhoneMedia}
                  label="Show phone media"
                  description="Show now playing from the phone and send play, pause, skip, and volume"
                  onChange={(val) => {
                    const next = saveSettings({ showPhoneMedia: val });
                    setSettings(next);
                    if (!next.showPhoneMedia) setActiveMedia(null);
                    log(
                      next.showPhoneMedia
                        ? "phone media on"
                        : "phone media off",
                    );
                  }}
                />
                <div className="kv-list">
                  <div className="kv-row">
                    <span className="kv-label">Tray behavior</span>
                    <span className="kv-val">Close hides to tray</span>
                  </div>
                </div>
                <div className="row">
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => {
                      void enableAutostart()
                        .then(() => {
                          log("autostart enabled");
                          toast("Autostart enabled", "ok");
                        })
                        .catch((e) => {
                          log(`autostart: ${String(e)}`);
                          toast(`Autostart: ${String(e)}`, "err");
                        });
                    }}
                  >
                    Enable autostart
                  </button>
                </div>
              </article>

              <article className="card">
                <h2>Paths &amp; ADB</h2>
                <div className="kv-list">
                  <div className="kv-row stacked">
                    <span className="kv-sublabel">Incoming folder</span>
                    <span className="kv-val">{incomingDirDisplay}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-label">ADB device serial</span>
                    <span className="kv-val live">
                      {settings.adbSerial || "Auto-detect"}
                    </span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-label">scrcpy binary</span>
                    <span className="kv-val">
                      {settings.scrcpyPath.trim() || "PATH (scrcpy)"}
                    </span>
                  </div>
                </div>
                <hr className="divider" />
                <label className="stack">
                  Incoming files folder
                  <input
                    value={settings.incomingFilesDir}
                    onChange={(e) => {
                      const next = saveSettings({
                        incomingFilesDir: e.target.value,
                      });
                      setSettings(next);
                    }}
                    placeholder={
                      defaultIncomingDir || "Downloads/involvex-Sync"
                    }
                  />
                </label>
                <ToggleSwitch
                  checked={settings.fileLanOnly}
                  label="LAN only for files"
                  description="Keep file and folder transfers on the local network. Clipboard images can still use the relay."
                  onChange={(val) => {
                    const next = saveSettings({ fileLanOnly: val });
                    setSettings(next);
                    log(
                      next.fileLanOnly
                        ? "files LAN only"
                        : "files LAN or relay",
                    );
                  }}
                />
                <label className="stack">
                  Relay file speed
                  <select
                    value={String(settings.relayFileBytesPerSec)}
                    onChange={(e) => {
                      const next = saveSettings({
                        relayFileBytesPerSec: Number(e.target.value),
                      });
                      setSettings(next);
                    }}
                  >
                    {RELAY_FILE_RATE_PRESETS.map((rate) => (
                      <option key={rate} value={String(rate)}>
                        {rate === 0
                          ? "Unlimited"
                          : `${Math.round(rate / 1024)} KiB/s`}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="stack">
                  scrcpy path
                  <input
                    value={settings.scrcpyPath}
                    onChange={(e) => {
                      const next = saveSettings({ scrcpyPath: e.target.value });
                      setSettings(next);
                    }}
                    placeholder="Empty = PATH / Escrcpy bundle / ESCRCPY_SCRCPY"
                  />
                </label>
                <label className="stack">
                  Escrcpy.exe path
                  <input
                    value={settings.escrcpyExePath}
                    onChange={(e) => {
                      const next = saveSettings({
                        escrcpyExePath: e.target.value,
                      });
                      setSettings(next);
                    }}
                    placeholder="Empty = PATH / common install dirs"
                  />
                </label>
                <label className="stack">
                  scrcpy extra args
                  <input
                    value={settings.scrcpyExtraArgs}
                    onChange={(e) => {
                      const next = saveSettings({
                        scrcpyExtraArgs: e.target.value,
                      });
                      setSettings(next);
                    }}
                    placeholder="--max-size=1024 --no-audio"
                  />
                </label>
              </article>

              <article className="card">
                <h2>LAN comfort &amp; relay</h2>
                <div className="kv-list">
                  <div className="kv-row">
                    <span className="kv-label">Relay status</span>
                    <span
                      className={`kv-val${
                        relayEnabled && relayStatus !== "off" ? " live" : ""
                      }`}
                    >
                      {relayEnabled ? relayStatus : "Off"}
                    </span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-label">mDNS service</span>
                    <span className="kv-val">_invxconnect._tcp.local</span>
                  </div>
                </div>
                <div className="row">
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => void onFirewall()}
                  >
                    Allow port on firewall
                  </button>
                  <button
                    type="button"
                    className={relayEnabled ? "ghost" : undefined}
                    onClick={onRelayToggle}
                  >
                    {relayEnabled ? "Stop relay" : "Connect relay"}
                  </button>
                </div>
                {firewallMsg ? (
                  <p className="muted small">{firewallMsg}</p>
                ) : null}
                <p className="muted small">
                  Prefer LAN for large files. Mirror uses local ADB/scrcpy — not
                  the relay. PC↔PC stays relay-only.
                </p>
              </article>
            </div>
          </div>
        ) : null}

        <details className="card log" open={logs.length > 0}>
          <summary>Activity ({logs.length})</summary>
          <div className="row" style={{ marginBottom: "0.5rem" }}>
            <label className="row" style={{ gap: "0.4rem" }}>
              <input
                type="checkbox"
                checked={settings.logKeepalive}
                onChange={(e) => {
                  const next = saveSettings({ logKeepalive: e.target.checked });
                  setSettings(next);
                }}
              />
              Log ping/pong
            </label>
            <button
              type="button"
              className="ghost"
              disabled={logs.length === 0}
              onClick={() => setLogs([])}
            >
              Clear logs
            </button>
          </div>
          <ul>
            {logs.map((entry) => (
              <li key={entry.id} className="mono small">
                {entry.text}
              </li>
            ))}
          </ul>
        </details>
      </div>
    </div>
  );
}
