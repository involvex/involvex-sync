import {
  DEFAULT_PORT,
  MAX_CHUNKED_FILE_BYTES,
  MAX_CLIPBOARD_IMAGE_BYTES,
  buildPairingPayload,
  deviceFingerprint,
  flattenRelativePath,
  fromBase64,
  hashBytes,
  isFreshFolderSyncStatus,
  looksLikeUrl,
  pairingQrText,
  pairingSas,
  parsePairingQr,
  photoBackupRelativePath,
  mmsAttachmentRelativePath,
  planFolderSyncReceive,
  resolveFolderSyncMode,
  SENSOR_REQUEST_TIMEOUT_MS,
  type PairAcceptPayload,
} from "@involvex/protocol";
import { useCameraPermissions } from "expo-camera";
import * as Location from "expo-location";
import { cameraCaptureGateError, locationShareGateError } from "./sensorGates";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Notifications from "expo-notifications";
import { startDeviceStatusReporter } from "./deviceStatusReporter";
import { speakOnPhone } from "./speakText";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { Alert, AppState, Linking, Vibration } from "react-native";
import {
  a11yInjectKey,
  a11yInjectText,
  isA11yReceiveEnabled,
  isA11yServiceGranted,
} from "../modules/invx-a11y/src";
import {
  addClipboardImageListener,
  addClipboardTextListener,
  addQuickSendListener,
  compressClipboardImageNative,
  consumePendingQuickSend,
  notifyClipboardTileResult,
  setClipboardAutoEnabled,
  setClipboardImeActive,
  setClipboardIncludeImages,
  setClipboardShizukuEnabled,
  setClipboardTileState,
  setNativeClipboardImage,
  type QuickSendPayload,
} from "../modules/invx-clipboard/src";
import {
  addImeActiveListener,
  imeCommitText,
  imeSendKey,
  isImeActive,
  isImeReceiveEnabled,
} from "../modules/invx-ime/src";
import {
  addFolderTickListener,
  didKeepaliveTimeout,
  isKeepaliveRunning,
  setFolderWatch,
  startKeepalive,
  stopKeepalive,
} from "../modules/invx-keepalive/src";
import {
  addMdnsErrorListener,
  addMdnsServiceFoundListener,
  addMdnsServiceLostListener,
  startMdnsBrowse,
  stopMdnsBrowse,
  type DiscoveredService,
} from "../modules/invx-mdns/src";
import {
  actOnMirroredNotification,
  addMediaStateListener,
  addNotificationMirrorListener,
  addNotificationRemovedListener,
  applyPhoneControl,
  controlPhoneMedia,
  dismissMirroredNotification,
  getPhoneMediaState,
  getPhoneQuickState,
  isNotifyListenerGranted,
  isNotifyMirrorEnabled,
  replyToMirroredNotification,
  setMediaControlEnabled,
  setPhoneControlEnabled,
} from "../modules/invx-notify/src";
import {
  exportPhonePhoto,
  getPhotoPermissionState,
  listPhonePhotos,
} from "../modules/invx-photos/src";
import {
  exportMmsPart,
  getSmsPermissionState,
  latestIncomingSms,
  listMmsParts,
  listSmsMessages,
  listSmsThreads,
  sendPhoneSms,
} from "../modules/invx-sms/src";
import {
  currentPhoneCallState,
  dialPhoneNumber,
  getCallPermissionState,
  listCallHistory,
  startCallWatch,
  stopCallWatch,
} from "../modules/invx-calls/src";
import {
  addShareFilesListener,
  addShareListener,
  clearSharedFiles,
  clearSharedText,
  getSharedFiles,
  getSharedText,
  readSharedFileBase64,
} from "../modules/invx-share/src";
import {
  addTerminalClosedListener,
  addTerminalDataListener,
  closeTermuxTerminal,
  connectTermuxTerminal,
  isTermuxInstalled,
  launchTermuxTerminalDaemon,
  resizeTermuxTerminal,
  sendTermuxTerminalInput,
  startTermuxRunCommand,
  TERMUX_SETUP_HINT,
} from "../modules/invx-termux/src";
import { terminalDaemonSpec } from "./termuxTerminal";
import {
  appendClipboardHistory,
  applyPeerHistoryDelete,
  applyPeerHistoryUpsert,
  clearClipboardHistory,
  listSharedClipboardHistory,
  loadClipboardHistory,
  removeClipboardHistory,
  setClipboardHistoryMax,
  toggleClipboardHistoryPin,
  type ClipboardHistoryEntry,
} from "./clipboardHistory";
import {
  type StoredDeviceKeys,
  type StoredPeer,
  clearPeers,
  ensureLocalIdentity,
  loadPeers,
  removePeer,
  savePeer,
  updatePeerDisplay,
} from "./identity";
import {
  parsePeerColor,
  peerDisplayName,
  sanitizePeerLabel,
} from "./peerDisplay";
import {
  defaultMobileAppSettings,
  loadAppSettings,
  saveAppSettings,
  type MobileAppSettings,
} from "./appSettings";
import {
  baselineFor,
  isSynced,
  loadLedger,
  markSynced,
  type FolderSyncLedger,
} from "./services/folderSyncLedger";
import {
  listWatchCandidates,
  readWatchFile,
  SizeStabilizer,
  watchLedgerName,
  type WatchItem,
} from "./services/folderSyncWatch";
import { planSafSave } from "./services/safPathPlan";
import { resolveSafSaveTarget } from "./services/safRelativePath";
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
} from "./notesStore";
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
  unlockVault,
  upsertLocalSecret,
  vaultMsUntilLock,
  type StoredSecret,
} from "./secretsStore";
import { enqueueOutbox, listOutbox, removeOutboxItem } from "./outbox";
import { loadTransportPrefs, saveTransportPrefs } from "./settings";
import { MobileSession } from "./session";
import { allowlistedRunSpec } from "./termux";
import { type TransportMode, defaultTransport } from "./transport";
import type { SecretKind } from "@involvex/protocol";

Notifications.setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
});

export type PendingFile = { uri: string; name: string; mimeType: string };

function guessMime(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".json")) return "application/json";
  if (lower.endsWith(".txt") || lower.endsWith(".md")) return "text/plain";
  if (lower.endsWith(".zip")) return "application/zip";
  return "application/octet-stream";
}

function labelFromSafUri(uri: string): string {
  try {
    const decoded = decodeURIComponent(uri);
    const tree = decoded.split("tree/")[1] ?? decoded;
    const last = tree.split("/").pop() ?? tree;
    return last.replace(/^primary:/, "").replace(/:/g, "/") || "picked folder";
  } catch {
    return "picked folder";
  }
}

export type SessionContextValue = {
  identity: StoredDeviceKeys | null;
  peer: StoredPeer | null;
  /** All paired devices (PC + laptop). */
  peers: StoredPeer[];
  /** Send target for clipboard/files/keys. */
  activePeerId: string | null;
  /** Is this specific device connected right now? */
  isPeerOpen: (deviceId: string) => boolean;
  /** Live path for a peer (`lan` / `relay` / null). */
  peerPath: (deviceId: string) => "lan" | "relay" | null;
  transferProgress: {
    transferId: string;
    name: string;
    percent: number;
    direction: "in" | "out";
  } | null;
  abortTransfer: (transferId: string) => void;
  host: string;
  setHost: (v: string) => void;
  port: string;
  setPort: (v: string) => void;
  mode: TransportMode;
  setMode: (v: TransportMode) => void;
  pairPaste: string;
  setPairPaste: (v: string) => void;
  status: string;
  logs: string[];
  pairingJson: string;
  nearby: DiscoveredService[];
  history: ClipboardHistoryEntry[];
  showAdvanced: boolean;
  setShowAdvanced: (v: boolean | ((p: boolean) => boolean)) => void;
  showActivity: boolean;
  setShowActivity: (v: boolean | ((p: boolean) => boolean)) => void;
  pendingFiles: PendingFile[];
  pairingBusy: boolean;
  pairingPhase: "idle" | "connecting" | "waiting" | "confirm";
  /** Shared 6-digit SAS while phase is confirm; empty otherwise. */
  pairingSasCode: string;
  confirmSasPairing: () => Promise<void>;
  rejectSasPairing: () => void;
  scanOpen: boolean;
  setScanOpen: (v: boolean) => void;
  cameraPermission: ReturnType<typeof useCameraPermissions>[0];
  cameraCapturePending: boolean;
  cameraCaptureReady: boolean;
  approveCameraCapture: () => void;
  declineCameraCapture: () => void;
  onCameraCaptureReady: () => void;
  setCameraCaptureRef: (
    ref: {
      takePictureAsync: (opts?: {
        quality?: number;
      }) => Promise<{ uri: string }>;
    } | null,
  ) => void;
  mirrorNotifs: boolean;
  listenerGranted: boolean;
  imeReceive: boolean;
  imeActive: boolean;
  a11yReceive: boolean;
  a11yGranted: boolean;
  finding: boolean;
  appSettings: MobileAppSettings;
  setAppSettings: (v: MobileAppSettings) => void;
  pwshCmd: string;
  setPwshCmd: (v: string) => void;
  cmdOutput: string;
  fp: string;
  connected: boolean;
  persistTransport: (patch: {
    mode?: TransportMode;
    host?: string;
    port?: number;
  }) => void;
  log: (line: string) => void;
  stopFindPhone: () => void;
  connect: () => void;
  disconnect: () => void;
  cancelPairing: () => void;
  pairWithNearby: (svc: DiscoveredService) => void;
  pickIncomingFolder: () => Promise<void>;
  clearIncomingFolder: () => Promise<void>;
  pickAndSendFile: () => Promise<void>;
  sendPendingFiles: () => Promise<void>;
  /** Phone→PC folder sync status for Files UI. */
  folderSyncStatus: string;
  /** Peer's two-way opt-in from `folder_sync_status` (null = not reported). */
  folderSyncPeerTwoWay: boolean | null;
  pickFolderSyncFolder: () => Promise<void>;
  clearFolderSyncFolder: () => Promise<void>;
  setFolderSyncFromIncoming: () => Promise<void>;
  scanFolderSyncNow: () => Promise<void>;
  runPwshOnPc: () => void;
  requestPcScreenshot: () => void;
  /** Announce LAN HTTP screen-stream URLs to the active PC (no frames). */
  announceScreenStream: (info: {
    listening: boolean;
    port: number;
    urls: string[];
    accessToken?: string;
  }) => void;
  onPair: () => Promise<void>;
  openScanner: () => Promise<void>;
  onScanPayload: (data: string) => Promise<void>;
  onUnpair: (deviceId?: string) => Promise<void>;
  onUnpairAll: () => Promise<void>;
  onUsePeer: (deviceId: string) => void;
  onConnectPeer: (deviceId: string) => void;
  onUpdatePeerDisplay: (
    deviceId: string,
    display: { label?: string; color?: string },
  ) => Promise<void>;
  copyPairingJson: () => Promise<void>;
  sendClipboardLink: () => Promise<void>;
  sendQuickText: (
    text: string,
  ) => Promise<"link" | "clipboard" | "queued" | "empty">;
  resendHistory: (entry: ClipboardHistoryEntry) => Promise<void>;
  removeHistory: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  toggleHistoryPin: (id: string) => Promise<void>;
  testTermux: () => Promise<void>;
  pushKeyboardStatus: () => void;
  setImeReceive: (v: boolean) => void;
  setA11yReceive: (v: boolean) => void;
  setA11yGranted: (v: boolean) => void;
  setMirrorNotifs: (v: boolean) => void;
  setListenerGranted: (v: boolean) => void;
  imeReceiveRef: MutableRefObject<boolean>;
  a11yReceiveRef: MutableRefObject<boolean>;
  a11yGrantedRef: MutableRefObject<boolean>;
  startMdnsBrowse: typeof startMdnsBrowse;
  stopMdnsBrowse: typeof stopMdnsBrowse;
  hydrated: boolean;
  notes: SyncNote[];
  secrets: StoredSecret[];
  vaultUnlocked: boolean;
  saveNote: (input: {
    id?: string;
    title: string;
    body: string;
  }) => Promise<void>;
  removeNote: (id: string) => Promise<void>;
  unlockSecrets: () => Promise<boolean>;
  lockSecrets: () => void;
  enableSecretsVault: () => Promise<boolean>;
  saveSecret: (input: {
    id?: string;
    label: string;
    kind: SecretKind;
    value: string;
  }) => Promise<void>;
  removeSecret: (id: string) => Promise<void>;
  revealSecret: (secret: StoredSecret) => Promise<string>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<StoredDeviceKeys | null>(null);
  const [peers, setPeers] = useState<StoredPeer[]>([]);
  const [activePeerId, setActivePeerId] = useState<string | null>(null);
  /** Active pairing — the send target for clipboard/files/keys. */
  const peer = useMemo(
    () => peers.find((p) => p.deviceId === activePeerId) ?? null,
    [peers, activePeerId],
  );
  const [host, setHost] = useState("");
  const [port, setPort] = useState(String(DEFAULT_PORT));
  const [mode, setMode] = useState<TransportMode>("lan");
  const [pairPaste, setPairPaste] = useState("");
  const [status, setStatus] = useState("idle");
  /** True when any paired host socket is open — never derived from status text. */
  const [linkUp, setLinkUp] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [transferProgress, setTransferProgress] = useState<{
    transferId: string;
    name: string;
    percent: number;
    direction: "in" | "out";
  } | null>(null);
  const flushOutboxToPeerRef = useRef<(deviceId: string) => Promise<void>>(
    async () => {},
  );
  const [pairingJson, setPairingJson] = useState("");
  const [nearby, setNearby] = useState<DiscoveredService[]>([]);
  const [history, setHistory] = useState<ClipboardHistoryEntry[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [pairingBusy, setPairingBusy] = useState(false);
  const [pairingPhase, setPairingPhase] = useState<
    "idle" | "connecting" | "waiting" | "confirm"
  >("idle");
  const [pendingSasAccept, setPendingSasAccept] =
    useState<PairAcceptPayload | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [cameraCapturePending, setCameraCapturePending] = useState(false);
  const [cameraCaptureReady, setCameraCaptureReady] = useState(false);
  const cameraCaptureRef = useRef<{
    takePictureAsync: (opts?: { quality?: number }) => Promise<{ uri: string }>;
  } | null>(null);
  const cameraReadyRef = useRef(false);
  const cameraCaptureBusyRef = useRef(false);
  const cameraCaptureCancelRef = useRef(false);
  const seenSensorRequestsRef = useRef<Set<string>>(new Set());
  const pendingCameraRef = useRef<{
    requestId: string;
    from: string;
    timer: ReturnType<typeof setTimeout>;
    resolve: (consent: "approved" | "declined" | "timeout") => void;
  } | null>(null);
  const [scanLocked, setScanLocked] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const cameraPermissionRef = useRef(cameraPermission);
  const requestCameraPermissionRef = useRef(requestCameraPermission);
  cameraPermissionRef.current = cameraPermission;
  requestCameraPermissionRef.current = requestCameraPermission;
  const [mirrorNotifs, setMirrorNotifs] = useState(false);
  const [listenerGranted, setListenerGranted] = useState(false);
  const [imeReceive, setImeReceive] = useState(false);
  const [imeActive, setImeActive] = useState(false);
  const [a11yReceive, setA11yReceive] = useState(false);
  const [a11yGranted, setA11yGranted] = useState(false);
  const [finding, setFinding] = useState(false);
  const [appSettings, setAppSettings] = useState<MobileAppSettings>(() => ({
    ...defaultMobileAppSettings,
  }));
  const [pwshCmd, setPwshCmd] = useState("");
  const [cmdOutput, setCmdOutput] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [notes, setNotes] = useState<SyncNote[]>([]);
  const [secrets, setSecrets] = useState<StoredSecret[]>([]);
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [vaultUnlockEpoch, setVaultUnlockEpoch] = useState(0);
  const [folderSyncStatus, setFolderSyncStatus] = useState("idle");
  const [folderSyncPeerTwoWay, setFolderSyncPeerTwoWay] = useState<
    boolean | null
  >(null);
  const peerFolderSyncRef = useRef<{
    twoWayEnabled: boolean;
    ts: number;
  } | null>(null);
  const sessionRef = useRef<MobileSession | null>(null);
  const catchUpSharedToPeerRef = useRef<(deviceId: string) => Promise<void>>(
    async () => {},
  );
  const folderSyncQueueRef = useRef<WatchItem[]>([]);
  const folderSyncBusyRef = useRef(false);
  const folderSyncLedgerRef = useRef<FolderSyncLedger>({});
  const sizeStabilizerRef = useRef(new SizeStabilizer());
  const appForegroundRef = useRef(true);
  const connectedRef = useRef(false);
  /** Latest peer list without re-creating the session when it changes. */
  const peersRef = useRef<StoredPeer[]>([]);
  peersRef.current = peers;
  const imeReceiveRef = useRef(false);
  const imeActiveRef = useRef(false);
  const a11yReceiveRef = useRef(false);
  const a11yGrantedRef = useRef(false);
  const appSettingsRef = useRef(appSettings);
  const terminalSessionRef = useRef<{
    sessionId: string;
    peerDeviceId: string;
  } | null>(null);
  const findTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pairTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pairingPhaseRef = useRef<"idle" | "connecting" | "waiting" | "confirm">(
    "idle",
  );
  const pendingSasAcceptRef = useRef<PairAcceptPayload | null>(null);
  /** Share intents arrive via event + getSharedText (mount/AppState); dedupe. */
  const shareInFlightRef = useRef<string | null>(null);
  /** Quick Settings tile payload waiting for the socket after a cold start. */
  const pendingQuickSendRef = useRef<{
    payload: QuickSendPayload;
    deadline: number;
  } | null>(null);
  const lastShareRef = useRef<{ text: string; at: number }>({
    text: "",
    at: 0,
  });

  pairingPhaseRef.current = pairingPhase;
  pendingSasAcceptRef.current = pendingSasAccept;
  appSettingsRef.current = appSettings;

  imeReceiveRef.current = imeReceive;
  imeActiveRef.current = imeActive;
  a11yReceiveRef.current = a11yReceive;
  a11yGrantedRef.current = a11yGranted;

  const pushKeyboardStatus = useCallback(() => {
    const mode =
      imeReceiveRef.current && imeActiveRef.current
        ? ("ime" as const)
        : a11yReceiveRef.current && a11yGrantedRef.current
          ? ("a11y" as const)
          : ("none" as const);
    sessionRef.current?.sendKeyboardStatus(mode !== "none", mode);
  }, []);

  const log = useCallback((line: string) => {
    const stamp = new Date().toLocaleTimeString();
    setLogs((prev) => [`[${stamp}] ${line}`, ...prev].slice(0, 60));
  }, []);

  const pushHistory = useCallback(
    async (
      text: string,
      direction: ClipboardHistoryEntry["direction"],
      opts?: { kind?: "text" | "image"; imageUri?: string; sync?: boolean },
    ) => {
      const { entries, entry } = await appendClipboardHistory(
        text,
        direction,
        opts,
      );
      setHistory(entries);
      const shouldSync =
        opts?.sync !== false &&
        direction !== "in" &&
        entry &&
        (entry.kind ?? "text") === "text";
      if (shouldSync) {
        try {
          sessionRef.current?.sendClipboardHistoryUpsert({
            id: entry.id,
            text: entry.text,
            updatedAt: entry.updatedAt,
          });
        } catch (e) {
          log(`history sync: ${String(e)}`);
        }
      }
    },
    [log],
  );

  const openUrlViaNotification = useCallback(
    async (url: string) => {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Open on phone",
          body: url,
          data: { url },
        },
        trigger: null,
      });
      log(`notification for ${url}`);
    },
    [log],
  );

  const persistTransport = useCallback(
    (patch: { mode?: TransportMode; host?: string; port?: number }) => {
      void saveTransportPrefs({
        mode: patch.mode ?? mode,
        host: patch.host ?? host,
        port: patch.port ?? (Number(port) || DEFAULT_PORT),
      });
    },
    [mode, host, port],
  );

  useEffect(() => {
    void (async () => {
      await Notifications.requestPermissionsAsync();
      const id = await ensureLocalIdentity("Android");
      setIdentity(id);
      const prefs = await loadTransportPrefs();
      const storedPeers = await loadPeers();
      setPeers(storedPeers);
      if (storedPeers.length > 0) setActivePeerId(storedPeers[0].deviceId);
      const stored = storedPeers[0] ?? null;
      setMode(prefs.mode);
      // Prefer saved transport host/port; fall back to last paired peer.
      if (prefs.host) {
        setHost(prefs.host);
        setPort(String(prefs.port || DEFAULT_PORT));
      } else if (stored?.host) {
        setHost(stored.host);
        setPort(String(stored.port || DEFAULT_PORT));
      } else {
        setHost("");
        setPort(String(prefs.port || DEFAULT_PORT));
      }
      const settings = await loadAppSettings();
      setClipboardHistoryMax(settings.clipboardHistoryMax);
      setHistory(await loadClipboardHistory());
      setMirrorNotifs(await isNotifyMirrorEnabled());
      setListenerGranted(await isNotifyListenerGranted());
      if (settings.mediaControlEnabled) {
        await setMediaControlEnabled(true);
      }
      if (settings.phoneQuickControlsEnabled) {
        await setPhoneControlEnabled(true);
      }
      setImeReceive(await isImeReceiveEnabled());
      setImeActive(await isImeActive());
      setA11yReceive(await isA11yReceiveEnabled());
      setA11yGranted(await isA11yServiceGranted());
      setAppSettings(settings);
      await setClipboardAutoEnabled(settings.autoClipboardSync);
      await setClipboardIncludeImages(settings.autoClipboardImages);
      await setClipboardShizukuEnabled(
        settings.autoClipboardSync && settings.shizukuClipboardEnabled,
      );
      setNotes(await loadNotes());
      setSecrets(await loadSecrets());
      setVaultUnlocked(isVaultUnlocked());
      setHydrated(true);
    })();
  }, []);

  const stopFindPhone = useCallback(() => {
    if (findTimerRef.current) {
      clearTimeout(findTimerRef.current);
      findTimerRef.current = null;
    }
    Vibration.cancel();
    setFinding(false);
  }, []);

  const startFindPhone = useCallback(
    (durationMs: number) => {
      stopFindPhone();
      setFinding(true);
      Vibration.vibrate([0, 800, 400, 800], true);
      void Notifications.scheduleNotificationAsync({
        content: {
          title: "Find phone",
          body: "Your PC is looking for this phone",
          sound: true,
          priority: Notifications.AndroidNotificationPriority.MAX,
        },
        trigger: null,
      });
      findTimerRef.current = setTimeout(() => {
        stopFindPhone();
        log("find phone timed out");
      }, durationMs);
      log("find phone ringing");
    },
    [log, stopFindPhone],
  );

  useEffect(() => {
    const sub = addNotificationMirrorListener((note) => {
      const s = sessionRef.current;
      if (!s?.isOpen) return;
      try {
        s.sendNotificationMirror(note);
        log(`notif → PC: ${note.title}`);
      } catch (e) {
        log(`notif mirror failed: ${String(e)}`);
      }
    });
    return () => sub.remove();
  }, [log]);

  useEffect(() => {
    const sub = addNotificationRemovedListener((note) => {
      const s = sessionRef.current;
      if (!s?.isOpen) return;
      try {
        s.sendNotificationDismissed(note);
        log("notif dismissed on phone");
      } catch (e) {
        log(`notif dismissed failed: ${String(e)}`);
      }
    });
    return () => sub.remove();
  }, [log]);

  useEffect(() => {
    const sub = addMediaStateListener((state) => {
      const s = sessionRef.current;
      if (!s?.isOpen) return;
      if (!appSettingsRef.current.mediaControlEnabled) return;
      s.setMediaState({
        title: state.title,
        artist: state.artist,
        album: state.album,
        playback: state.playback,
        packageName: state.packageName,
        volumePercent: state.volumePercent,
        ts: state.ts || Date.now(),
      });
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const sub = addImeActiveListener((active) => {
      setImeActive(active);
      imeActiveRef.current = active;
      void setClipboardImeActive(active);
      pushKeyboardStatus();
      log(active ? "Sync Keyboard active" : "Sync Keyboard inactive");
    });
    return () => sub.remove();
  }, [log, pushKeyboardStatus]);

  useEffect(() => {
    void setClipboardAutoEnabled(appSettings.autoClipboardSync);
    void setClipboardIncludeImages(appSettings.autoClipboardImages);
    void setClipboardShizukuEnabled(
      appSettings.autoClipboardSync && appSettings.shizukuClipboardEnabled,
    );
  }, [
    appSettings.autoClipboardSync,
    appSettings.autoClipboardImages,
    appSettings.shizukuClipboardEnabled,
  ]);

  useEffect(() => {
    setClipboardHistoryMax(appSettings.clipboardHistoryMax);
    void loadClipboardHistory().then(setHistory);
  }, [appSettings.clipboardHistoryMax]);

  useEffect(() => {
    if (!appSettings.autoClipboardSync) return;
    const textSub = addClipboardTextListener((text) => {
      const s = sessionRef.current;
      if (!s?.isOpen || !text.trim()) return;
      try {
        // URLs stay on clipboard_update (history only) — do not auto-open.
        s.sendClipboard(text);
        void pushHistory(text, "out");
        log("auto clipboard text → PC");
      } catch (e) {
        log(`auto clipboard: ${String(e)}`);
      }
    });
    const imageSub = addClipboardImageListener((image) => {
      if (!appSettingsRef.current.autoClipboardImages) return;
      const s = sessionRef.current;
      if (!s?.isOpen) return;
      void (async () => {
        try {
          let payload = image;
          if (image.size > MAX_CLIPBOARD_IMAGE_BYTES) {
            const compressed = await compressClipboardImageNative(
              image.dataBase64,
              MAX_CLIPBOARD_IMAGE_BYTES,
            );
            if (!compressed) {
              log("auto clipboard image too large");
              return;
            }
            payload = compressed;
          }
          s.sendClipboardImage({
            name: payload.name,
            mimeType: payload.mimeType,
            dataBase64: payload.dataBase64,
          });
          await pushHistory("[Image]", "out", { kind: "image" });
          log("auto clipboard image → PC");
        } catch (e) {
          log(`auto clipboard image: ${String(e)}`);
        }
      })();
    });
    return () => {
      textSub.remove();
      imageSub.remove();
    };
  }, [appSettings.autoClipboardSync, log, pushHistory]);

  useEffect(() => {
    if (!identity) return;
    const payload = buildPairingPayload(
      {
        deviceId: identity.deviceId,
        ed25519: identity.ed25519,
        x25519: identity.x25519,
      },
      identity.name,
      "android",
    );
    setPairingJson(pairingQrText(payload));
  }, [identity]);

  const session = useMemo(() => {
    if (!identity) return null;
    const s = new MobileSession(identity, {
      onShareUrl: async (url) => {
        // History + notification only — never auto-open the browser.
        await pushHistory(url, "in");
        await openUrlViaNotification(url);
      },
      onClipboard: async (text) => {
        await Clipboard.setStringAsync(text);
        await pushHistory(text, "in");
        log("clipboard set from desktop");
      },
      onClipboardImage: async (file) => {
        try {
          const root = FileSystem.cacheDirectory;
          let imageUri: string | undefined;
          if (root) {
            const path = `${root}clip-in-${Date.now()}.jpg`;
            await FileSystem.writeAsStringAsync(path, file.dataBase64, {
              encoding: FileSystem.EncodingType.Base64,
            });
            imageUri = path;
          }
          try {
            await Clipboard.setImageAsync(file.dataBase64);
          } catch {
            await setNativeClipboardImage(file.dataBase64, file.mimeType);
          }
          await pushHistory("[Image]", "in", { kind: "image", imageUri });
          log("clipboard image set from desktop");
        } catch (e) {
          log(`clipboard image apply failed: ${String(e)}`);
        }
      },
      onTermuxOpenUrl: async (url) => {
        try {
          const req = { command: "open-url" as const, url };
          const result = await startTermuxRunCommand(allowlistedRunSpec(req), {
            request: req,
          });
          log(
            result.ok
              ? `termux open-url ${url}`
              : `termux open-url failed: ${result.errmsg || result.stderr || `exit ${result.exitCode}`}`,
          );
          // Always land in history; open only via notification tap.
          await pushHistory(url, "in");
          if (!result.ok) {
            await openUrlViaNotification(url);
          }
        } catch (e) {
          log(`termux open-url failed: ${String(e)}`);
          await pushHistory(url, "in");
          await openUrlViaNotification(url);
        }
      },
      onTermuxClipboardSet: async (text) => {
        try {
          const req = { command: "clipboard-set" as const, text };
          const result = await startTermuxRunCommand(allowlistedRunSpec(req), {
            request: req,
          });
          if (result.ok) {
            await pushHistory(text, "in");
            log("termux clipboard-set");
            return;
          }
          log(
            `termux clipboard denied — using Expo clipboard (${result.errmsg || result.stderr || `exit ${result.exitCode}`})`,
          );
        } catch (e) {
          log(`termux clipboard failed: ${String(e)}`);
        }
        await Clipboard.setStringAsync(text);
        await pushHistory(text, "in");
      },
      onFolderSyncStatus: (status) => {
        peerFolderSyncRef.current = {
          twoWayEnabled: status.enabled && status.twoWayEnabled,
          ts: status.ts,
        };
        setFolderSyncPeerTwoWay(status.enabled && status.twoWayEnabled);
      },
      onFileTransfer: async (file) => {
        try {
          const mime = file.mimeType || guessMime(file.name);
          // Two-way conflict planning (opt-in both sides). Any failure
          // falls through to the legacy save below — never blocks a file.
          let plannedSaveRelativePath: string | undefined;
          let plannedKind: string | null = null;
          let incomingHashForLedger: string | undefined;
          const isPlainFile = !file.purpose || file.purpose === "file";
          if (
            isPlainFile &&
            file.folderSyncMode === "two-way" &&
            appSettingsRef.current.folderSyncTwoWayEnabled &&
            file.relativePath
          ) {
            try {
              const relPath = file.relativePath;
              const incomingHash =
                file.hash ?? hashBytes(fromBase64(file.dataBase64));
              const flat = flattenRelativePath(relPath);
              let localRef: {
                size: number;
                mtimeMs: number;
                hash?: string;
              } | null = null;
              const safUriForPlan =
                appSettingsRef.current.incomingFilesUri.trim();
              if (safUriForPlan) {
                const candidates = await listWatchCandidates(safUriForPlan);
                const found = candidates.find(
                  (c) => c.relativePath === relPath,
                );
                if (found) {
                  const existingB64 = await FileSystem.readAsStringAsync(
                    found.uri,
                    { encoding: FileSystem.EncodingType.Base64 },
                  );
                  localRef = {
                    size: found.size,
                    mtimeMs: found.mtimeMs,
                    hash: hashBytes(fromBase64(existingB64)),
                  };
                }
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
              plannedSaveRelativePath = plan.saveRelativePath;
              plannedKind = plan.kind;
              incomingHashForLedger = incomingHash;
            } catch {
              plannedSaveRelativePath = undefined;
              plannedKind = null;
              incomingHashForLedger = undefined;
            }
          }
          const safUri = appSettingsRef.current.incomingFilesUri.trim();
          if (safUri) {
            const { parentUri, fileName } = await resolveSafSaveTarget(
              safUri,
              plannedSaveRelativePath ?? file.relativePath,
              file.name,
            );
            const created =
              await FileSystem.StorageAccessFramework.createFileAsync(
                parentUri,
                fileName,
                mime,
              );
            await FileSystem.StorageAccessFramework.writeAsStringAsync(
              created,
              file.dataBase64,
              { encoding: FileSystem.EncodingType.Base64 },
            );
            if (plannedKind === "conflict") {
              log(
                `folder sync conflict copy → ${plannedSaveRelativePath ?? fileName}`,
              );
            } else if (
              plannedKind === "accept-incoming" &&
              incomingHashForLedger &&
              file.relativePath &&
              file.mtimeMs != null
            ) {
              folderSyncLedgerRef.current = await markSynced(
                folderSyncLedgerRef.current,
                flattenRelativePath(file.relativePath),
                file.size,
                file.mtimeMs,
                incomingHashForLedger,
              );
            }
            const where = file.relativePath ? file.relativePath : fileName;
            log(`saved file → ${where} (${file.size} B)`);
            return;
          }
          // Fallback: app-private Documents (not visible in Files without debug).
          const root = FileSystem.documentDirectory;
          if (!root) {
            log(`recv file ${file.name} (pick a save folder in Features)`);
            return;
          }
          const plan = planSafSave(
            plannedSaveRelativePath ?? file.relativePath,
            file.name,
          );
          const sub = plan.dirs.filter(Boolean).join("/");
          const dir = `${root}involvex-Sync/${sub ? `${sub}/` : ""}`;
          await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
          const path = `${dir}${plan.fileName}`;
          await FileSystem.writeAsStringAsync(path, file.dataBase64, {
            encoding: FileSystem.EncodingType.Base64,
          });
          log(
            `saved to app storage → ${path} (${file.size} B) — pick an SD/folder in Features for Files access`,
          );
        } catch (e) {
          log(`file save failed: ${String(e)}`);
        }
      },
      onRemoteCommand: async (request) => {
        if (request.shell !== "termux") {
          sessionRef.current?.sendRemoteCommandResult({
            requestId: request.requestId,
            ok: false,
            stdout: "",
            stderr: `phone only runs termux (got ${request.shell})`,
          });
          return;
        }
        if (!appSettingsRef.current.allowRemoteTermux) {
          log("remote termux denied");
          sessionRef.current?.sendRemoteCommandResult({
            requestId: request.requestId,
            ok: false,
            stdout: "",
            stderr: "remote Termux disabled on phone",
          });
          return;
        }
        try {
          const result = await startTermuxRunCommand(
            allowlistedRunSpec({
              command: "shell",
              script: request.command,
            }),
          );
          const stderrParts = [
            result.stderr,
            result.errmsg,
            result.ok ? "" : TERMUX_SETUP_HINT,
          ].filter(Boolean);
          sessionRef.current?.sendRemoteCommandResult({
            requestId: request.requestId,
            ok: result.ok,
            exitCode: result.exitCode,
            stdout: result.stdout,
            stderr: stderrParts.join("\n"),
          });
          log(
            result.ok
              ? `termux ok: ${request.command}`
              : `termux fail: ${result.errmsg || result.stderr || `exit ${result.exitCode}`}`,
          );
        } catch (e) {
          const msg = `${String(e)}\n${TERMUX_SETUP_HINT}`;
          sessionRef.current?.sendRemoteCommandResult({
            requestId: request.requestId,
            ok: false,
            stdout: "",
            stderr: msg,
          });
          log(`termux: ${msg}`);
        }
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
        log(`pc result: ${result.ok ? "ok" : "fail"}`);
      },
      onTerminalOpen: async (open, from) => {
        const replyClose = (reason: string) => {
          try {
            sessionRef.current?.sendTerminalClose(
              { sessionId: open.sessionId, reason },
              from,
            );
          } catch (e) {
            log(`terminal close reply failed: ${String(e)}`);
          }
        };
        if (!appSettingsRef.current.allowRemoteTerminal) {
          log("remote terminal denied");
          replyClose("remote terminal disabled on phone");
          return;
        }
        if (terminalSessionRef.current) {
          replyClose("terminal already in use");
          return;
        }
        try {
          await closeTermuxTerminal();
          await launchTermuxTerminalDaemon(terminalDaemonSpec());
          await connectTermuxTerminal();
          await resizeTermuxTerminal(open.cols, open.rows);
          terminalSessionRef.current = {
            sessionId: open.sessionId,
            peerDeviceId: from,
          };
          log(`terminal open ${open.sessionId}`);
        } catch (e) {
          terminalSessionRef.current = null;
          await closeTermuxTerminal();
          const msg = String(e);
          const reason = /python|connect|17394/i.test(msg)
            ? `${msg} Install python in Termux: pkg install python. ${TERMUX_SETUP_HINT}`
            : `${msg} ${TERMUX_SETUP_HINT}`;
          replyClose(reason.slice(0, 200));
          log(`terminal open failed: ${msg}`);
        }
      },
      onTerminalData: async (data, from) => {
        const live = terminalSessionRef.current;
        if (
          !live ||
          live.sessionId !== data.sessionId ||
          live.peerDeviceId !== from
        ) {
          return;
        }
        try {
          await sendTermuxTerminalInput(data.data);
        } catch (e) {
          log(`terminal input failed: ${String(e)}`);
        }
      },
      onTerminalResize: async (resize, from) => {
        const live = terminalSessionRef.current;
        if (
          !live ||
          live.sessionId !== resize.sessionId ||
          live.peerDeviceId !== from
        ) {
          return;
        }
        try {
          await resizeTermuxTerminal(resize.cols, resize.rows);
        } catch (e) {
          log(`terminal resize failed: ${String(e)}`);
        }
      },
      onTerminalClose: async (close, from) => {
        const live = terminalSessionRef.current;
        if (
          !live ||
          live.sessionId !== close.sessionId ||
          live.peerDeviceId !== from
        ) {
          return;
        }
        terminalSessionRef.current = null;
        await closeTermuxTerminal();
        log(`terminal closed ${close.reason ?? ""}`.trim());
      },
      onPeerSocketClosed: async (deviceId) => {
        const live = terminalSessionRef.current;
        if (!live || live.peerDeviceId !== deviceId) return;
        terminalSessionRef.current = null;
        await closeTermuxTerminal();
        log("terminal closed (peer socket dropped)");
      },
      onKeyboardText: async (text) => {
        if (imeReceiveRef.current && imeActiveRef.current) {
          const ok = await imeCommitText(text);
          log(ok ? `typed ${text.length} chars (IME)` : "IME commit failed");
          return;
        }
        if (a11yReceiveRef.current && a11yGrantedRef.current) {
          const ok = await a11yInjectText(text);
          log(ok ? `typed ${text.length} chars (a11y)` : "a11y inject failed");
          return;
        }
        log("keyboard ignored (enable IME or accessibility receive)");
      },
      onKeyboardKey: async (key) => {
        if (imeReceiveRef.current && imeActiveRef.current) {
          const ok = await imeSendKey(key);
          log(ok ? `key ${key} (IME)` : `key ${key} failed`);
          return;
        }
        if (a11yReceiveRef.current && a11yGrantedRef.current) {
          const ok = await a11yInjectKey(key);
          log(ok ? `key ${key} (a11y)` : `a11y key ${key} failed`);
          return;
        }
        log("keyboard key ignored");
      },
      onFindPhone: (durationMs) => {
        startFindPhone(durationMs);
      },
      onSpeakText: (text) => {
        if (!appSettingsRef.current.allowRemoteTermux) {
          log("speak denied");
          return;
        }
        if (typeof text !== "string" || !speakOnPhone(text)) {
          log("speak ignored: empty text");
          return;
        }
        log(`speak ${text.trim().length} chars`);
      },
      onMediaControl: async (action) => {
        if (!appSettingsRef.current.mediaControlEnabled) {
          log("media control denied");
          return;
        }
        const result = await controlPhoneMedia(action);
        log(
          result.ok
            ? `media ${action}`
            : `media ${action} failed: ${result.error ?? "unknown"}`,
        );
      },
      onPhoneControl: async (action, percent) => {
        if (!appSettingsRef.current.phoneQuickControlsEnabled) {
          log("phone control denied");
          return;
        }
        const result = await applyPhoneControl(action, percent);
        log(
          result.ok
            ? `phone ${action}`
            : `phone ${action} failed: ${result.error ?? "unknown"}`,
        );
        if (!result.ok) return;
        const snapshot = await getPhoneQuickState();
        const s = sessionRef.current;
        if (!snapshot || !s?.isOpen) return;
        s.setPhoneQuickState({
          torch: snapshot.torch,
          dnd: snapshot.dnd,
          ringerMode: snapshot.ringerMode,
          volumePercent: snapshot.volumePercent ?? undefined,
          brightnessPercent: snapshot.brightnessPercent ?? undefined,
          dndAvailable: snapshot.dndAvailable,
          brightnessAvailable: snapshot.brightnessAvailable,
          ts: snapshot.ts || Date.now(),
        });
      },
      onPhotoListRequest: async (request, from) => {
        const s = sessionRef.current;
        if (!s) return;
        if (!appSettingsRef.current.photosEnabled) {
          s.sendPhotoList(
            {
              requestId: request.requestId,
              albums: [],
              photos: [],
              total: 0,
              error: "photos disabled",
            },
            from,
          );
          log("photo list denied (photos off)");
          return;
        }
        try {
          const listed = await listPhonePhotos({
            albumId: request.albumId,
            offset: request.offset,
            limit: request.limit,
            sinceMs: request.sinceMs,
          });
          s.sendPhotoList(
            {
              requestId: request.requestId,
              albums: listed.albums,
              photos: listed.photos,
              total: listed.total,
              denied: listed.denied,
              partial: listed.partial,
            },
            from,
          );
          log(
            listed.denied
              ? "photo list denied (permission)"
              : `photo list ${listed.photos.length}/${listed.total}`,
          );
        } catch (e) {
          s.sendPhotoList(
            {
              requestId: request.requestId,
              albums: [],
              photos: [],
              total: 0,
              error: String(e),
            },
            from,
          );
          log(`photo list failed: ${String(e)}`);
        }
      },
      onMessageThreadRequest: async (request, from) => {
        const s = sessionRef.current;
        if (!s) return;
        if (!appSettingsRef.current.messagesEnabled) {
          s.sendMessageThread(
            {
              requestId: request.requestId,
              threads: [],
              total: 0,
              error: "messages disabled",
            },
            from,
          );
          log("message threads denied (messages off)");
          return;
        }
        try {
          const listed = await listSmsThreads({
            offset: request.offset,
            limit: request.limit,
          });
          s.sendMessageThread(
            {
              requestId: request.requestId,
              threads: listed.threads,
              total: listed.total,
              denied: listed.denied,
            },
            from,
          );
          log(
            listed.denied
              ? "message threads denied (permission)"
              : `message threads ${listed.threads.length}/${listed.total}`,
          );
        } catch (e) {
          s.sendMessageThread(
            {
              requestId: request.requestId,
              threads: [],
              total: 0,
              error: String(e),
            },
            from,
          );
          log(`message threads failed: ${String(e)}`);
        }
      },
      onMessageListRequest: async (request, from) => {
        const s = sessionRef.current;
        if (!s) return;
        if (!appSettingsRef.current.messagesEnabled) {
          s.sendMessageIncoming(
            {
              requestId: request.requestId,
              threadId: request.threadId,
              messages: [],
              total: 0,
              error: "messages disabled",
            },
            from,
          );
          return;
        }
        try {
          const listed = await listSmsMessages(request.threadId, {
            offset: request.offset,
            limit: request.limit,
          });
          s.sendMessageIncoming(
            {
              requestId: request.requestId,
              threadId: request.threadId,
              messages: listed.messages,
              total: listed.total,
              denied: listed.denied,
            },
            from,
          );
        } catch (e) {
          s.sendMessageIncoming(
            {
              requestId: request.requestId,
              threadId: request.threadId,
              messages: [],
              total: 0,
              error: String(e),
            },
            from,
          );
        }
      },
      onMessageSend: async (send, from) => {
        const s = sessionRef.current;
        if (!s) return;
        if (!appSettingsRef.current.messagesEnabled) {
          s.sendMessageSendResult(
            {
              requestId: send.requestId,
              ok: false,
              error: "messages disabled",
            },
            from,
          );
          log("message send denied (messages off)");
          return;
        }
        const result = await sendPhoneSms(send.address, send.body);
        s.sendMessageSendResult(
          {
            requestId: send.requestId,
            ok: result.ok,
            ...(result.error ? { error: result.error } : {}),
          },
          from,
        );
        log(
          result.ok
            ? `sms sent to ${send.address}`
            : `sms send failed: ${result.error ?? "unknown"}`,
        );
      },
      onMessageMmsFetch: async (fetch, from) => {
        const s = sessionRef.current;
        if (!s) return;
        if (!appSettingsRef.current.messagesEnabled) {
          log("mms fetch denied (messages off)");
          return;
        }
        if (s.activeDeviceId && from !== s.activeDeviceId) {
          log("mms fetch ignored (not active peer)");
          return;
        }
        try {
          const parts = await listMmsParts(fetch.messageId);
          if (parts.length === 0) {
            log(`mms fetch empty ${fetch.messageId}`);
            return;
          }
          for (const part of parts) {
            const exported = await exportMmsPart(fetch.messageId, part.partId);
            if (!exported.ok || !exported.path) {
              log(`mms export failed: ${exported.error ?? "unknown"}`);
              continue;
            }
            const dataBase64 = await FileSystem.readAsStringAsync(
              exported.path,
              {
                encoding: FileSystem.EncodingType.Base64,
              },
            );
            const name = exported.name ?? part.name ?? `${part.partId}.bin`;
            await s.sendFile({
              name,
              mimeType:
                exported.mimeType ??
                part.mimeType ??
                "application/octet-stream",
              dataBase64,
              purpose: "mms",
              relativePath: mmsAttachmentRelativePath(fetch.messageId, name),
            });
          }
          log(`mms attachments → PC ${fetch.messageId} (${parts.length})`);
        } catch (e) {
          log(`mms fetch failed: ${String(e)}`);
        }
      },
      onCallHistoryRequest: async (request, from) => {
        const s = sessionRef.current;
        if (!s) return;
        if (!appSettingsRef.current.callsEnabled) {
          s.sendCallHistory(
            {
              requestId: request.requestId,
              calls: [],
              total: 0,
              error: "calls disabled",
            },
            from,
          );
          log("call history denied (calls off)");
          return;
        }
        try {
          const listed = await listCallHistory({
            offset: request.offset,
            limit: request.limit,
          });
          s.sendCallHistory(
            {
              requestId: request.requestId,
              calls: listed.calls,
              total: listed.total,
              denied: listed.denied,
            },
            from,
          );
          log(
            listed.denied
              ? "call history denied (permission)"
              : `call history ${listed.calls.length}/${listed.total}`,
          );
        } catch (e) {
          s.sendCallHistory(
            {
              requestId: request.requestId,
              calls: [],
              total: 0,
              error: String(e),
            },
            from,
          );
          log(`call history failed: ${String(e)}`);
        }
      },
      onCallDial: async (dial, from) => {
        const s = sessionRef.current;
        if (!s) return;
        if (!appSettingsRef.current.callsEnabled) {
          s.sendCallDialResult(
            {
              requestId: dial.requestId,
              ok: false,
              error: "calls disabled",
            },
            from,
          );
          log("call dial denied (calls off)");
          return;
        }
        if (s.activeDeviceId && from !== s.activeDeviceId) {
          s.sendCallDialResult(
            {
              requestId: dial.requestId,
              ok: false,
              error: "not the active peer",
            },
            from,
          );
          log("call dial ignored (not active peer)");
          return;
        }
        try {
          const result = await dialPhoneNumber(dial.number);
          s.sendCallDialResult(
            {
              requestId: dial.requestId,
              ok: result.ok,
              error: result.error,
            },
            from,
          );
          log(result.ok ? "call dial started" : "call dial failed");
        } catch (e) {
          s.sendCallDialResult(
            {
              requestId: dial.requestId,
              ok: false,
              error: String(e),
            },
            from,
          );
          log("call dial failed");
        }
      },
      onLocationRequest: async (request, from) => {
        const s = sessionRef.current;
        if (!s) return;
        if (s.activeDeviceId && from !== s.activeDeviceId) {
          try {
            s.sendLocationStatus(
              {
                requestId: request.requestId,
                error: "location request ignored (not active peer)",
              },
              from,
            );
          } catch {
            /* peer may have dropped */
          }
          log("location ignored (not active peer)");
          return;
        }
        if (seenSensorRequestsRef.current.has(`loc:${request.requestId}`)) {
          log("location ignored (duplicate request)");
          return;
        }
        seenSensorRequestsRef.current.add(`loc:${request.requestId}`);
        const enabled = appSettingsRef.current.allowLocationShare;
        let permissionGranted = false;
        if (enabled) {
          try {
            const current = await Location.getForegroundPermissionsAsync();
            permissionGranted = current.granted;
            if (!permissionGranted) {
              const asked = await Location.requestForegroundPermissionsAsync();
              permissionGranted = asked.granted;
            }
          } catch {
            permissionGranted = false;
          }
        }
        const gate = locationShareGateError({ enabled, permissionGranted });
        if (gate) {
          try {
            s.sendLocationStatus(
              { requestId: request.requestId, error: gate },
              from,
            );
          } catch {
            /* peer may have dropped */
          }
          log(`location denied (${gate})`);
          return;
        }
        try {
          const pos = await Promise.race([
            Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            }),
            new Promise<never>((_, reject) => {
              setTimeout(
                () => reject(new Error("location timed out")),
                SENSOR_REQUEST_TIMEOUT_MS,
              );
            }),
          ]);
          if (!appSettingsRef.current.allowLocationShare) {
            s.sendLocationStatus(
              {
                requestId: request.requestId,
                error: "location sharing disabled",
              },
              from,
            );
            log("location denied (toggle off)");
            return;
          }
          s.sendLocationShare(
            {
              requestId: request.requestId,
              lat: pos.coords.latitude,
              lon: pos.coords.longitude,
              accuracyM:
                typeof pos.coords.accuracy === "number"
                  ? pos.coords.accuracy
                  : undefined,
              timestampMs: pos.timestamp || Date.now(),
            },
            from,
          );
          log("location share → PC");
        } catch (e) {
          try {
            s.sendLocationStatus(
              {
                requestId: request.requestId,
                error: String(e).slice(0, 160) || "location unavailable",
              },
              from,
            );
          } catch {
            /* peer may have dropped */
          }
          log(`location failed: ${String(e)}`);
        }
      },
      onCameraCapture: async (request, from) => {
        const s = sessionRef.current;
        if (!s) return;
        const reply = (status: {
          ok?: boolean;
          error?: string;
          name?: string;
        }) => {
          try {
            s.sendCameraStatus(
              { requestId: request.requestId, ...status },
              from,
            );
          } catch {
            /* peer may have dropped */
          }
        };
        if (s.activeDeviceId && from !== s.activeDeviceId) {
          reply({ error: "camera capture ignored (not active peer)" });
          log("camera capture ignored (not active peer)");
          return;
        }
        if (seenSensorRequestsRef.current.has(`cam:${request.requestId}`)) {
          reply({ error: "camera capture ignored (duplicate request)" });
          log("camera capture ignored (duplicate request)");
          return;
        }
        seenSensorRequestsRef.current.add(`cam:${request.requestId}`);
        if (!appSettingsRef.current.allowCameraCapture) {
          reply({ error: "camera capture disabled" });
          log("camera capture denied (toggle off)");
          return;
        }
        if (pendingCameraRef.current || cameraCaptureBusyRef.current) {
          reply({ error: "camera capture busy" });
          log("camera capture denied (busy)");
          return;
        }
        cameraCaptureBusyRef.current = true;
        cameraCaptureCancelRef.current = false;
        cameraReadyRef.current = false;
        let permissionGranted = Boolean(cameraPermissionRef.current?.granted);
        if (!permissionGranted) {
          try {
            const asked = await requestCameraPermissionRef.current();
            permissionGranted = Boolean(asked?.granted);
          } catch {
            permissionGranted = false;
          }
        }
        if (!permissionGranted) {
          cameraCaptureBusyRef.current = false;
          reply({ error: "camera permission denied" });
          log("camera capture denied (permission)");
          return;
        }
        const consent = await new Promise<"approved" | "declined" | "timeout">(
          (resolve) => {
            const timer = setTimeout(() => {
              pendingCameraRef.current = null;
              setCameraCapturePending(false);
              setCameraCaptureReady(false);
              resolve("timeout");
            }, SENSOR_REQUEST_TIMEOUT_MS);
            pendingCameraRef.current = {
              requestId: request.requestId,
              from,
              timer,
              resolve,
            };
            setCameraCapturePending(true);
            setCameraCaptureReady(false);
          },
        );
        const gate = cameraCaptureGateError({
          enabled: true,
          permissionGranted: true,
          consent,
        });
        if (gate) {
          cameraCaptureBusyRef.current = false;
          reply({ error: gate });
          log(`camera capture ${gate}`);
          return;
        }
        setCameraCaptureReady(true);
        const started = Date.now();
        while (
          (!cameraCaptureRef.current || !cameraReadyRef.current) &&
          Date.now() - started < 8_000
        ) {
          if (cameraCaptureCancelRef.current) break;
          await new Promise((r) => setTimeout(r, 100));
        }
        const cam = cameraCaptureRef.current;
        if (cameraCaptureCancelRef.current) {
          cameraCaptureBusyRef.current = false;
          setCameraCapturePending(false);
          setCameraCaptureReady(false);
          reply({ error: "camera capture declined" });
          log("camera capture cancelled");
          return;
        }
        if (!cam || !cameraReadyRef.current) {
          cameraCaptureBusyRef.current = false;
          setCameraCapturePending(false);
          setCameraCaptureReady(false);
          reply({ error: "camera not ready" });
          log("camera capture failed (not ready)");
          return;
        }
        try {
          const picture = await cam.takePictureAsync({ quality: 0.7 });
          if (cameraCaptureCancelRef.current) {
            throw new Error("camera capture declined");
          }
          if (!appSettingsRef.current.allowCameraCapture) {
            throw new Error("camera capture disabled");
          }
          if (!picture?.uri) throw new Error("camera returned no image");
          const dataBase64 = await FileSystem.readAsStringAsync(picture.uri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          const name = `${request.requestId}.jpg`;
          await s.sendFile({
            name,
            mimeType: "image/jpeg",
            dataBase64,
            purpose: "camera",
            toDeviceId: from,
          });
          reply({ ok: true, name });
          log(`camera capture → PC ${name}`);
        } catch (e) {
          reply({
            error: String(e).slice(0, 160) || "camera capture failed",
          });
          log(`camera capture failed: ${String(e)}`);
        } finally {
          cameraCaptureBusyRef.current = false;
          setCameraCapturePending(false);
          setCameraCaptureReady(false);
        }
      },
      onPhotoFetch: async (fetch, from) => {
        const s = sessionRef.current;
        if (!s) return;
        if (!appSettingsRef.current.photosEnabled) {
          log("photo fetch denied (photos off)");
          return;
        }
        if (
          fetch.kind === "backup" &&
          !appSettingsRef.current.photoBackupEnabled
        ) {
          log("photo backup denied");
          return;
        }
        if (s.activeDeviceId && from !== s.activeDeviceId) {
          log("photo fetch ignored (not active peer)");
          return;
        }
        try {
          const exported = await exportPhonePhoto(
            fetch.photoId,
            fetch.kind === "thumb",
          );
          if (!exported.ok || !exported.path) {
            log(`photo export failed: ${exported.error ?? "unknown"}`);
            return;
          }
          const dataBase64 = await FileSystem.readAsStringAsync(exported.path, {
            encoding: FileSystem.EncodingType.Base64,
          });
          const purpose =
            fetch.kind === "thumb"
              ? "photo_thumb"
              : fetch.kind === "backup"
                ? "photo_backup"
                : "photo";
          const relativePath =
            fetch.kind === "backup"
              ? photoBackupRelativePath(
                  exported.takenAt ?? 0,
                  exported.name ?? `${fetch.photoId}.jpg`,
                )
              : undefined;
          await s.sendFile({
            name:
              fetch.kind === "thumb"
                ? `${fetch.photoId}.jpg`
                : (exported.name ?? `${fetch.photoId}.jpg`),
            mimeType: exported.mimeType ?? "image/jpeg",
            dataBase64,
            purpose,
            relativePath,
          });
          log(`photo ${fetch.kind} → PC ${fetch.photoId}`);
        } catch (e) {
          log(`photo fetch failed: ${String(e)}`);
        }
      },
      onNotificationReply: async (reply) => {
        if (!(await isNotifyMirrorEnabled())) {
          log("notif reply denied");
          return;
        }
        const result = await replyToMirroredNotification(
          reply.notificationKey,
          reply.text,
        );
        if (result.ok) {
          log("notif reply sent");
          return;
        }
        log(`notif reply failed: ${result.error ?? "unknown"}`);
      },
      onNotificationAction: async (action) => {
        if (!(await isNotifyMirrorEnabled())) {
          log("notif action denied");
          return;
        }
        const result = await actOnMirroredNotification(
          action.notificationKey,
          action.actionIndex,
          action.label,
        );
        if (result.ok) {
          log("notif action sent");
          return;
        }
        log(`notif action failed: ${result.error ?? "unknown"}`);
      },
      onNotificationDismiss: async (dismiss) => {
        if (!(await isNotifyMirrorEnabled())) {
          log("notif dismiss denied");
          return;
        }
        const result = await dismissMirroredNotification(
          dismiss.notificationKey,
        );
        if (result.ok) {
          log("notif dismissed");
          return;
        }
        log(`notif dismiss failed: ${result.error ?? "unknown"}`);
      },
      onNoteUpsert: async (note) => {
        setNotes(
          await applyPeerNoteUpsert({
            id: note.id,
            title: note.title,
            body: note.body,
            updatedAt: note.updatedAt,
          }),
        );
        log("note synced from PC");
      },
      onNoteDelete: async (note) => {
        setNotes(await applyPeerNoteDelete(note.id, note.updatedAt));
        log("note deleted from PC");
      },
      onSecretUpsert: async (secret) => {
        setSecrets(
          await applyPeerSecretUpsert({
            id: secret.id,
            label: secret.meta.label,
            kind: secret.meta.kind,
            updatedAt: secret.updatedAt,
            nonce: secret.nonce,
            ciphertext: secret.ciphertext,
          }),
        );
        log("secret synced from PC");
      },
      onSecretDelete: async (secret) => {
        setSecrets(await applyPeerSecretDelete(secret.id, secret.updatedAt));
        log("secret deleted from PC");
      },
      onVaultKeyShare: async (keyHex) => {
        try {
          await acceptSharedVaultKey(keyHex);
          log("vault key received from PC");
        } catch (e) {
          log(`vault key share failed: ${String(e)}`);
        }
      },
      onClipboardHistoryUpsert: async (entry) => {
        setHistory(
          await applyPeerHistoryUpsert({
            id: entry.id,
            text: entry.text,
            updatedAt: entry.updatedAt,
          }),
        );
        log("clipboard history synced");
      },
      onClipboardHistoryDelete: async (entry) => {
        setHistory(await applyPeerHistoryDelete(entry.id, entry.updatedAt));
        log("clipboard history deleted remotely");
      },
      onPeerOnline: (deviceId) => {
        void catchUpSharedToPeerRef.current(deviceId);
        void flushOutboxToPeerRef.current(deviceId);
      },
      onTransferProgress: (info) => setTransferProgress(info),
      onTransferComplete: (info) => {
        setTransferProgress(null);
        log(`transfer done ${info.name}`);
      },
      onTransferFailed: (info) => {
        setTransferProgress(null);
        log(`transfer failed: ${info.reason}`);
      },
      onRelayError: (error) => {
        log(`relay: ${error}`);
      },
      onPairAccept: (accept) => {
        // Hold pin until the user confirms the shared SAS (pair-confirm).
        if (pairTimerRef.current) {
          clearTimeout(pairTimerRef.current);
          pairTimerRef.current = null;
        }
        setPendingSasAccept(accept);
        setPairingBusy(true);
        pairingPhaseRef.current = "confirm";
        setPairingPhase("confirm");
        setStatus("Confirm pairing code on both devices");
        log(
          `PC accepted — confirm SAS for ${accept.device.name} (${deviceFingerprint(accept.device)})`,
        );
        pairTimerRef.current = setTimeout(() => {
          setPairingBusy((busy) => {
            if (!busy || pairingPhaseRef.current !== "confirm") return busy;
            log("pair timed out — confirm the code on both devices?");
            setStatus("pairing code confirm timed out");
            setPendingSasAccept(null);
            setPairingPhase("idle");
            sessionRef.current?.cancelPairingSocket();
            sessionRef.current?.disconnect();
            return false;
          });
        }, 60_000);
      },
      onPairReject: (reason) => {
        if (pairTimerRef.current) {
          clearTimeout(pairTimerRef.current);
          pairTimerRef.current = null;
        }
        setPendingSasAccept(null);
        setPairingBusy(false);
        setPairingPhase("idle");
        log(`pair rejected${reason ? `: ${reason}` : ""}`);
        setStatus("pair rejected");
      },
      onStatus: (nextStatus) => {
        setStatus(nextStatus);
        setLinkUp(sessionRef.current?.anyOpen ?? false);
        if (
          pairingPhaseRef.current === "connecting" &&
          nextStatus.startsWith("connected")
        ) {
          setPairingPhase("waiting");
        }
        if (
          pairingPhaseRef.current !== "idle" &&
          (nextStatus === "socket error" || nextStatus === "disconnected")
        ) {
          /* keep busy until timeout/cancel so UI can distinguish */
        }
        if (
          nextStatus.startsWith("connected") ||
          nextStatus.startsWith("Paired")
        ) {
          pushKeyboardStatus();
        }
      },
      onLog: log,
    });
    sessionRef.current = s;
    return s;
  }, [
    identity,
    log,
    openUrlViaNotification,
    pushHistory,
    startFindPhone,
    pushKeyboardStatus,
  ]);

  // Phone → desktop battery telemetry (only flushed while peers have answered a ping).
  useEffect(() => {
    session?.setFilePolicy({
      lanOnly: appSettings.fileLanOnly,
      relayBytesPerSec: appSettings.relayFileBytesPerSec,
    });
  }, [session, appSettings.fileLanOnly, appSettings.relayFileBytesPerSec]);

  useEffect(() => {
    const dataSub = addTerminalDataListener((data) => {
      const live = terminalSessionRef.current;
      if (!live) return;
      try {
        sessionRef.current?.sendTerminalData(
          { sessionId: live.sessionId, data },
          live.peerDeviceId,
        );
      } catch (e) {
        log(`terminal output send failed: ${String(e)}`);
      }
    });
    const closeSub = addTerminalClosedListener((reason) => {
      const live = terminalSessionRef.current;
      if (!live) return;
      terminalSessionRef.current = null;
      try {
        sessionRef.current?.sendTerminalClose(
          { sessionId: live.sessionId, reason },
          live.peerDeviceId,
        );
      } catch {
        /* peer may already be gone */
      }
      log(`terminal daemon closed: ${reason}`);
    });
    return () => {
      dataSub.remove();
      closeSub.remove();
    };
  }, [log]);

  useEffect(() => {
    if (appSettings.allowRemoteTerminal) return;
    const live = terminalSessionRef.current;
    if (!live) return;
    terminalSessionRef.current = null;
    void closeTermuxTerminal();
    try {
      sessionRef.current?.sendTerminalClose(
        {
          sessionId: live.sessionId,
          reason: "remote terminal disabled on phone",
        },
        live.peerDeviceId,
      );
    } catch {
      /* ignore */
    }
  }, [appSettings.allowRemoteTerminal]);

  useEffect(() => {
    if (!session) return;
    const reporter = startDeviceStatusReporter((reading) => {
      session.setDeviceStatus(reading);
    });
    return () => reporter.stop();
  }, [session]);

  // Phone → desktop now-playing. Native events are primary; this pull covers
  // missed first events and the 30 s freshness heartbeat.
  useEffect(() => {
    if (!session || !appSettings.mediaControlEnabled) return;
    let cancelled = false;
    const push = async () => {
      const state = await getPhoneMediaState();
      if (cancelled || !state) return;
      if (!session.isOpen) return;
      if (!appSettingsRef.current.mediaControlEnabled) return;
      session.setMediaState({
        title: state.title,
        artist: state.artist,
        album: state.album,
        playback: state.playback,
        packageName: state.packageName,
        volumePercent: state.volumePercent,
        ts: state.ts || Date.now(),
      });
    };
    void push();
    const id = setInterval(() => {
      void push();
    }, 30_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [session, appSettings.mediaControlEnabled]);

  useEffect(() => {
    if (!session || !appSettings.phoneQuickControlsEnabled) return;
    let cancelled = false;
    const push = async () => {
      const state = await getPhoneQuickState();
      if (cancelled || !state) return;
      if (!session.isOpen) return;
      if (!appSettingsRef.current.phoneQuickControlsEnabled) return;
      session.setPhoneQuickState({
        torch: state.torch,
        dnd: state.dnd,
        ringerMode: state.ringerMode,
        volumePercent: state.volumePercent ?? undefined,
        brightnessPercent: state.brightnessPercent ?? undefined,
        dndAvailable: state.dndAvailable,
        brightnessAvailable: state.brightnessAvailable,
        ts: state.ts || Date.now(),
      });
    };
    void push();
    return () => {
      cancelled = true;
    };
  }, [session, appSettings.phoneQuickControlsEnabled]);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    const push = async () => {
      const perm = await getPhotoPermissionState();
      if (cancelled || !session.isOpen) return;
      let newestTakenAt: number | undefined;
      if (appSettings.photosEnabled && perm.granted) {
        const listed = await listPhonePhotos({ limit: 1 });
        newestTakenAt = listed.photos[0]?.takenAt;
      }
      if (cancelled || !session.isOpen) return;
      session.sendPhotoStatus({
        enabled: appSettings.photosEnabled,
        backupEnabled:
          appSettings.photosEnabled && appSettings.photoBackupEnabled,
        denied: !appSettings.photosEnabled || perm.denied,
        partial: perm.partial,
        newestTakenAt,
      });
    };
    void push();
    const id = setInterval(() => void push(), 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [session, appSettings.photosEnabled, appSettings.photoBackupEnabled]);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    const push = () => {
      if (cancelled || !session.isOpen) return;
      session.sendFolderSyncStatus({
        enabled: appSettings.folderSyncEnabled,
        twoWayEnabled: appSettings.folderSyncTwoWayEnabled,
      });
    };
    push();
    const id = setInterval(push, 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [
    session,
    appSettings.folderSyncEnabled,
    appSettings.folderSyncTwoWayEnabled,
  ]);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    let lastIncomingId = "";
    const pushStatus = async () => {
      const perm = await getSmsPermissionState();
      if (cancelled || !session.isOpen) return;
      session.sendMessageStatus({
        enabled: appSettings.messagesEnabled,
        denied: !appSettings.messagesEnabled || perm.denied,
        canSend: appSettings.messagesEnabled && perm.sendGranted,
      });
    };
    const pollIncoming = async () => {
      if (!appSettings.messagesEnabled || cancelled || !session.isOpen) return;
      const latest = await latestIncomingSms();
      if (!latest || cancelled || !session.isOpen) return;
      if (latest.id === lastIncomingId) return;
      const first = lastIncomingId === "";
      lastIncomingId = latest.id;
      if (first) return;
      session.sendMessageIncoming({ messages: [latest] });
    };
    void pushStatus();
    void pollIncoming();
    const statusId = setInterval(() => void pushStatus(), 60_000);
    const incomingId = setInterval(() => void pollIncoming(), 4_000);
    return () => {
      cancelled = true;
      clearInterval(statusId);
      clearInterval(incomingId);
    };
  }, [session, appSettings.messagesEnabled]);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    let lastKey = "";
    const pushStatus = async () => {
      try {
        const perm = await getCallPermissionState();
        if (cancelled || !session.isOpen) return;
        session.sendCallStatus({
          enabled: appSettings.callsEnabled,
          denied: !appSettings.callsEnabled || perm.denied,
          canDial: appSettings.callsEnabled && perm.dialGranted,
        });
      } catch {
        /* native module may be missing until the next rebuild */
      }
    };
    const pollState = async () => {
      if (!appSettings.callsEnabled || cancelled || !session.isOpen) return;
      try {
        const live = await currentPhoneCallState();
        if (!live || cancelled || !session.isOpen) return;
        const key = `${live.state}|${live.direction}|${live.ts}`;
        if (key === lastKey) return;
        lastKey = key;
        session.sendCallState({
          state: live.state,
          direction: live.direction,
          number: live.number,
          name: live.name,
          ts: live.ts,
        });
      } catch {
        /* native module may be missing until the next rebuild */
      }
    };
    if (appSettings.callsEnabled) {
      void startCallWatch();
    } else {
      void stopCallWatch();
    }
    void pushStatus();
    void pollState();
    const statusId = setInterval(() => void pushStatus(), 60_000);
    const stateId = setInterval(() => void pollState(), 1_000);
    return () => {
      cancelled = true;
      clearInterval(statusId);
      clearInterval(stateId);
      void stopCallWatch();
    };
  }, [session, appSettings.callsEnabled]);

  /**
   * Replay the full notes/secrets/vault snapshot to one host that just
   * opened its socket. Clears pending ops whose ids were delivered.
   */
  const catchUpSharedToPeer = useCallback(
    async (deviceId: string) => {
      const s = sessionRef.current;
      if (!s) return;
      try {
        const notesRaw = await loadNotesRaw();
        const secretsRaw = await loadSecretsRaw();
        const noteIds = new Set(notesRaw.map((n) => n.id));
        const secretIds = new Set(secretsRaw.map((sec) => sec.id));

        const vaultKey = await peekVaultKeyHex();
        let vaultSent = false;
        if (vaultKey) {
          if (s.sendVaultKeyShareTo(deviceId, vaultKey)) vaultSent = true;
          else {
            log(`catch-up vault → ${deviceId}: not connected`);
          }
        }

        for (const note of notesRaw) {
          const ok = note.deleted
            ? s.sendNoteDeleteTo(deviceId, {
                id: note.id,
                updatedAt: note.updatedAt,
              })
            : s.sendNoteUpsertTo(deviceId, {
                id: note.id,
                title: note.title,
                body: note.body,
                updatedAt: note.updatedAt,
              });
          if (!ok) noteIds.delete(note.id);
        }

        for (const sec of secretsRaw) {
          const ok = sec.deleted
            ? s.sendSecretDeleteTo(deviceId, {
                id: sec.id,
                updatedAt: sec.updatedAt,
              })
            : s.sendSecretUpsertTo(deviceId, {
                id: sec.id,
                updatedAt: sec.updatedAt,
                ciphertext: sec.ciphertext,
                nonce: sec.nonce,
                meta: { label: sec.label, kind: sec.kind },
              });
          if (!ok) secretIds.delete(sec.id);
        }

        const historyRows = await listSharedClipboardHistory();
        for (const row of historyRows) {
          s.sendClipboardHistoryUpsertTo(deviceId, {
            id: row.id,
            text: row.text,
            updatedAt: row.updatedAt,
          });
        }

        await clearPendingNoteOps(
          (await loadPendingNoteOps()).filter((op) => {
            const id = op.op === "upsert" ? op.note.id : op.id;
            return !noteIds.has(id);
          }),
        );
        await clearPendingSecretOps(
          (await loadPendingSecretOps()).filter((op) => {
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
    if (!s?.isOpen) return;
    try {
      const notePending = await loadPendingNoteOps();
      const noteLeft = [];
      for (const op of notePending) {
        try {
          if (op.op === "upsert") {
            s.sendNoteUpsert(op.note);
          } else {
            s.sendNoteDelete({ id: op.id, updatedAt: op.updatedAt });
          }
        } catch {
          noteLeft.push(op);
        }
      }
      await clearPendingNoteOps(noteLeft);

      const secretPending = await loadPendingSecretOps();
      const secretLeft = [];
      for (const op of secretPending) {
        try {
          if (op.op === "vault_key_share") {
            s.sendVaultKeyShare(op.keyHex);
          } else if (op.op === "upsert") {
            s.sendSecretUpsert({
              id: op.secret.id,
              updatedAt: op.secret.updatedAt,
              ciphertext: op.secret.ciphertext,
              nonce: op.secret.nonce,
              meta: { label: op.secret.label, kind: op.secret.kind },
            });
          } else {
            s.sendSecretDelete({ id: op.id, updatedAt: op.updatedAt });
          }
        } catch {
          secretLeft.push(op);
        }
      }
      await clearPendingSecretOps(secretLeft);
    } catch (e) {
      log(`notes/secrets flush failed: ${String(e)}`);
    }
  }, [log]);

  useEffect(() => {
    if (!session) return;
    // Empty list must reach setPeers so unpairing the last host closes its
    // socket; skipping that left a dangling WebSocket after the final unpair.
    session.setPeers(peers, (p) => ({
      ...defaultTransport(p.host ?? host),
      mode,
      host: p.host ?? host,
      port: p.port ?? (Number(port) || DEFAULT_PORT),
    }));
    session.setActivePeer(activePeerId);
  }, [session, peers, activePeerId, mode, host, port]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const url = response.notification.request.content.data?.url;
        if (typeof url === "string") {
          void Linking.openURL(url);
        }
      },
    );
    return () => sub.remove();
  }, []);

  useEffect(() => {
    void startMdnsBrowse();
    const found = addMdnsServiceFoundListener((svc) => {
      setNearby((prev) => {
        const without = prev.filter(
          (p) => p.deviceId !== svc.deviceId || p.host !== svc.host,
        );
        return [...without, svc].sort((a, b) => a.name.localeCompare(b.name));
      });
    });
    const lost = addMdnsServiceLostListener((svc) => {
      setNearby((prev) =>
        prev.filter(
          (p) =>
            (svc.deviceId ? p.deviceId !== svc.deviceId : true) &&
            p.name !== svc.name,
        ),
      );
    });
    const err = addMdnsErrorListener((e) => log(`mdns: ${e.message}`));
    return () => {
      found.remove();
      lost.remove();
      err.remove();
      void stopMdnsBrowse();
    };
  }, [log]);

  useEffect(() => {
    const sub = addShareListener((text) => {
      void handleSharedText(text);
    });
    const filesSub = addShareFilesListener((files) => {
      setPendingFiles(files);
      log(`share received ${files.length} file(s)`);
    });
    void getSharedText().then((text) => {
      if (text) void handleSharedText(text);
    });
    void getSharedFiles().then((files) => {
      if (files.length) setPendingFiles(files);
    });
    return () => {
      sub.remove();
      filesSub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSharedText(text: string): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed) return;
    const s = sessionRef.current;
    // Leave pendingText for a later mount/AppState poll if session is not up.
    if (!s) return;

    // Native fires onShareText and leaves pendingText; JS also polls via
    // getSharedText on mount and AppState "active". Without a claim, the
    // same share can sendShareUrl twice and open two browser tabs on PC.
    const now = Date.now();
    const last = lastShareRef.current;
    if (
      shareInFlightRef.current === trimmed ||
      (last.text === trimmed && now - last.at < 4000)
    ) {
      await clearSharedText();
      return;
    }
    // Claim synchronously before any await so a concurrent poll cannot race.
    shareInFlightRef.current = trimmed;
    lastShareRef.current = { text: trimmed, at: now };
    await clearSharedText();

    const peerId = s.activeDeviceId ?? activePeerId;
    try {
      if (looksLikeUrl(trimmed)) {
        s.sendShareUrl(trimmed);
        await pushHistory(trimmed, "out");
        log("shared url → desktop");
      } else {
        s.sendClipboard(trimmed, { force: true });
        await pushHistory(trimmed, "out");
        log("shared text → desktop clipboard");
      }
    } catch (e) {
      if (peerId) {
        await enqueueOutbox(
          peerId,
          looksLikeUrl(trimmed) ? "share_url" : "clipboard",
          trimmed,
        );
        log(`share queued: ${String(e)}`);
      } else {
        log(`share failed: ${String(e)} — connect first`);
      }
    } finally {
      shareInFlightRef.current = null;
    }
  }

  async function sendQuickText(
    raw: string,
  ): Promise<"link" | "clipboard" | "queued" | "empty"> {
    const trimmed = raw.trim();
    if (!trimmed) return "empty";
    const s = sessionRef.current;
    const isUrl = looksLikeUrl(trimmed);
    const peerId = s?.activeDeviceId ?? activePeerId;
    if (!s) {
      if (peerId) {
        await enqueueOutbox(peerId, isUrl ? "share_url" : "clipboard", trimmed);
        log("quick send queued");
        return "queued";
      }
      throw new Error("Connect to a peer first");
    }
    try {
      if (isUrl) {
        s.sendShareUrl(trimmed);
        await pushHistory(trimmed, "out");
        log("shared url → desktop");
        return "link";
      }
      s.sendClipboard(trimmed, { force: true });
      await pushHistory(trimmed, "out");
      log("quick text → desktop clipboard");
      return "clipboard";
    } catch (e) {
      if (peerId) {
        await enqueueOutbox(peerId, isUrl ? "share_url" : "clipboard", trimmed);
        log(`quick send queued: ${String(e)}`);
        return "queued";
      }
      throw e;
    }
  }

  async function sendPendingFiles(): Promise<void> {
    const s = sessionRef.current;
    if (!s || !s.isOpen) {
      log("connect before sending files");
      return;
    }
    for (const file of pendingFiles) {
      try {
        const shared = await readSharedFileBase64(
          file.uri,
          MAX_CHUNKED_FILE_BYTES,
        );
        await s.sendFile({
          name: shared.name,
          mimeType: shared.mimeType,
          data: fromBase64(shared.dataBase64),
        });
        log(`sent file ${shared.name} (${shared.size} B)`);
      } catch (e) {
        log(`file ${file.name}: ${String(e)}`);
      }
    }
    setPendingFiles([]);
    await clearSharedFiles();
  }

  function clearPairTimer(): void {
    if (pairTimerRef.current) {
      clearTimeout(pairTimerRef.current);
      pairTimerRef.current = null;
    }
  }

  function cancelPairing(): void {
    clearPairTimer();
    setPendingSasAccept(null);
    setPairingBusy(false);
    setPairingPhase("idle");
    sessionRef.current?.cancelPairingSocket();
    session?.disconnect();
    void stopKeepalive();
    setStatus("idle");
    setLinkUp(false);
    log("pairing cancelled");
  }

  function startPairTimeout(): void {
    clearPairTimer();
    const ms = pairingPhaseRef.current === "confirm" ? 60_000 : 30_000;
    pairTimerRef.current = setTimeout(() => {
      setPairingBusy((busy) => {
        if (!busy) return busy;
        const phase = pairingPhaseRef.current;
        if (phase === "confirm") {
          log("pair timed out — confirm the code on both devices?");
          setStatus("pairing code confirm timed out");
        } else if (phase === "waiting") {
          log("pair timed out — request reached PC; confirm the code on PC?");
          setStatus("waiting for PC accept timed out");
        } else {
          log(
            "pair timed out — could not reach PC (Wi‑Fi / cleartext / firewall?)",
          );
          setStatus("could not reach PC");
        }
        setPendingSasAccept(null);
        setPairingPhase("idle");
        sessionRef.current?.cancelPairingSocket();
        sessionRef.current?.disconnect();
        return false;
      });
    }, ms);
  }

  async function confirmSasPairing(): Promise<void> {
    const accept = pendingSasAcceptRef.current;
    const s = sessionRef.current;
    if (!accept || !s) return;
    clearPairTimer();
    try {
      s.confirmPair();
    } catch (e) {
      log(`pair confirm send failed: ${String(e)}`);
      setStatus("could not confirm pairing");
      setPendingSasAccept(null);
      setPairingBusy(false);
      setPairingPhase("idle");
      s.cancelPairingSocket();
      return;
    }
    const next: StoredPeer = {
      deviceId: accept.device.deviceId,
      name: accept.device.name,
      deviceType: accept.device.type,
      ed25519PublicKey: accept.device.ed25519PublicKey,
      x25519PublicKey: accept.device.x25519PublicKey,
      host: accept.host,
      port: accept.port,
    };
    await savePeer(next);
    upsertPeer(next, true);
    const nextHost = accept.host ?? host;
    const nextPort = accept.port || DEFAULT_PORT;
    if (accept.host) setHost(accept.host);
    if (accept.port) setPort(String(accept.port));
    void saveTransportPrefs({
      mode: "lan",
      host: nextHost,
      port: nextPort,
    });
    const transport = {
      ...defaultTransport(nextHost),
      mode: "lan" as const,
      host: nextHost,
      port: nextPort,
    };
    const withoutDup = peersRef.current.filter(
      (p) => p.deviceId !== next.deviceId,
    );
    s.setPeers([...withoutDup, next], (p) => ({
      ...transport,
      host: p.host ?? nextHost,
      port: p.port ?? nextPort,
    }));
    s.setActivePeer(next.deviceId);
    s.connectPeer(next.deviceId);
    setPendingSasAccept(null);
    setPairingBusy(false);
    setPairingPhase("idle");
    log(`paired ${next.name} (${deviceFingerprint(accept.device)})`);
    void startKeepalive("involvex Sync", `LAN ${transport.host}`);
    setStatus(`Paired and connected · ${next.name}`);
  }

  function rejectSasPairing(): void {
    clearPairTimer();
    setPendingSasAccept(null);
    setPairingBusy(false);
    setPairingPhase("idle");
    sessionRef.current?.cancelPairingSocket();
    sessionRef.current?.disconnect();
    void stopKeepalive();
    setStatus("pair cancelled — codes differ");
    log("pair rejected (codes differ)");
  }

  function connect(): void {
    if (!session) return;
    const nextPort = Number(port) || DEFAULT_PORT;
    persistTransport({ mode, host, port: nextPort });
    const transport = {
      ...defaultTransport(host),
      mode,
      host,
      port: nextPort,
    };
    if (peers.length > 0) {
      // Multi-host: refresh every paired device's transport, then open all.
      // LAN mode still falls back to each peer's relay room automatically.
      session.setPeers(peers, (p) => ({
        ...transport,
        host: p.host ?? host,
        port: p.port ?? nextPort,
      }));
      session.preferLanNext();
      session.connectAll();
    } else {
      session.connect(transport);
    }
    void startKeepalive(
      "involvex Sync",
      mode === "lan" ? `LAN ${host}:${port}` : mode,
    );
  }

  async function flushOutboxToPeer(deviceId: string): Promise<void> {
    const s = sessionRef.current;
    if (!s || !s.isPeerOpen(deviceId)) return;
    const prev = s.activeDeviceId;
    s.setActivePeer(deviceId);
    try {
      const items = await listOutbox(deviceId);
      for (const item of items) {
        try {
          if (item.kind === "share_url") s.sendShareUrl(item.text);
          else s.sendClipboard(item.text, { force: true });
          await removeOutboxItem(item.id);
          log(`outbox flushed ${item.kind}`);
        } catch (e) {
          log(`outbox keep: ${String(e)}`);
          break;
        }
      }
    } finally {
      if (prev) s.setActivePeer(prev);
    }
  }
  flushOutboxToPeerRef.current = flushOutboxToPeer;

  function disconnect(): void {
    clearPairTimer();
    setPendingSasAccept(null);
    setPairingBusy(false);
    setPairingPhase("idle");
    session?.disconnect();
    void stopKeepalive();
    setStatus("idle");
    setLinkUp(false);
  }

  function pairWithNearby(svc: DiscoveredService): void {
    if (!session) return;
    setHost(svc.host);
    setPort(String(svc.port));
    setMode("lan");
    void saveTransportPrefs({
      mode: "lan",
      host: svc.host,
      port: svc.port,
    });
    // Prefer deviceId; when mDNS TXT `id` is empty, fall back to host:port.
    const known =
      (svc.deviceId
        ? peers.find((p) => p.deviceId === svc.deviceId)
        : undefined) ??
      peers.find(
        (p) =>
          p.host === svc.host &&
          (p.port ?? DEFAULT_PORT) === (svc.port || DEFAULT_PORT),
      );
    if (known) {
      log(`already paired with ${known.name} — connecting`);
      const transport = {
        ...defaultTransport(svc.host),
        mode: "lan" as const,
        host: svc.host,
        port: svc.port || DEFAULT_PORT,
      };
      const refreshed: StoredPeer = {
        ...known,
        host: svc.host,
        port: svc.port || DEFAULT_PORT,
      };
      session.setPeers(
        peers.map((p) => (p.deviceId === known.deviceId ? refreshed : p)),
        (p) => ({
          ...transport,
          host: p.host ?? svc.host,
          port: p.port ?? (svc.port || DEFAULT_PORT),
        }),
      );
      session.setActivePeer(known.deviceId);
      setActivePeerId(known.deviceId);
      session.connectPeer(known.deviceId);
      void startKeepalive("involvex Sync", `LAN ${svc.host}`);
      return;
    }
    setPairingBusy(true);
    setPairingPhase("connecting");
    log(`pairing with ${svc.name} @ ${svc.host}:${svc.port}`);
    setStatus("Waiting for PC to accept…");
    session.connect(
      {
        mode: "lan",
        host: svc.host,
        port: svc.port,
        relayUrl: defaultTransport("").relayUrl,
      },
      { pairing: true },
    );
    startPairTimeout();
  }

  async function pickIncomingFolder(): Promise<void> {
    try {
      const permissions =
        await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (!permissions.granted || !permissions.directoryUri) {
        log("folder pick cancelled");
        return;
      }
      const next = await saveAppSettings({
        incomingFilesUri: permissions.directoryUri,
        incomingFilesLabel: labelFromSafUri(permissions.directoryUri),
      });
      setAppSettings(next);
      log(
        `incoming folder → ${next.incomingFilesLabel || next.incomingFilesUri}`,
      );
    } catch (e) {
      log(`folder pick failed: ${String(e)}`);
    }
  }

  async function clearIncomingFolder(): Promise<void> {
    const next = await saveAppSettings({
      incomingFilesUri: "",
      incomingFilesLabel: "",
    });
    setAppSettings(next);
    log("incoming folder cleared (app Documents fallback)");
  }

  async function pickFolderSyncFolder(): Promise<void> {
    try {
      const permissions =
        await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (!permissions.granted || !permissions.directoryUri) {
        log("folder sync pick cancelled");
        return;
      }
      const next = await saveAppSettings({
        folderSyncUri: permissions.directoryUri,
        folderSyncLabel: labelFromSafUri(permissions.directoryUri),
      });
      setAppSettings(next);
      log(`folder sync watch → ${next.folderSyncLabel || next.folderSyncUri}`);
    } catch (e) {
      log(`folder sync pick failed: ${String(e)}`);
    }
  }

  async function clearFolderSyncFolder(): Promise<void> {
    const next = await saveAppSettings({
      folderSyncUri: "",
      folderSyncLabel: "",
      folderSyncEnabled: false,
    });
    setAppSettings(next);
    setFolderSyncStatus("idle");
    log("folder sync watch cleared");
  }

  async function setFolderSyncFromIncoming(): Promise<void> {
    const incoming = appSettingsRef.current.incomingFilesUri.trim();
    if (!incoming) {
      log("no save folder to use for folder sync");
      return;
    }
    const next = await saveAppSettings({
      folderSyncUri: incoming,
      folderSyncLabel:
        appSettingsRef.current.incomingFilesLabel || labelFromSafUri(incoming),
    });
    setAppSettings(next);
    log(
      `folder sync watch → ${next.folderSyncLabel || next.folderSyncUri} (save folder)`,
    );
  }

  async function scanFolderSyncNow(): Promise<void> {
    log("folder sync scan now");
    await scanFolderSyncOnce();
  }

  async function pickAndSendFile(): Promise<void> {
    const s = sessionRef.current;
    if (!s?.isOpen) {
      log("not connected — cannot send file");
      return;
    }
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const asset = picked.assets[0];
      const size = asset.size ?? 0;
      if (size > MAX_CHUNKED_FILE_BYTES) {
        log(
          `file too large (max ${Math.floor(MAX_CHUNKED_FILE_BYTES / (1024 * 1024))} MiB)`,
        );
        return;
      }
      const dataBase64 = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      // Decode once, then stream chunks (avoid keeping full-file base64 + chunks[]).
      const data = fromBase64(dataBase64);
      await s.sendFile({
        name: asset.name,
        mimeType: asset.mimeType || "application/octet-stream",
        data,
      });
      log(`sent file ${asset.name} (${data.byteLength} B)`);
    } catch (e) {
      log(`send file: ${String(e)}`);
    }
  }

  function runPwshOnPc(): void {
    const s = sessionRef.current;
    if (!s?.isOpen || !pwshCmd.trim()) {
      log("not connected or empty command");
      return;
    }
    const requestId = `${Date.now().toString(16)}`;
    try {
      s.sendRemoteCommand({
        requestId,
        shell: "pwsh",
        command: pwshCmd.trim(),
        timeoutMs: 30_000,
      });
      setCmdOutput("Waiting for PC…");
      log(`pwsh → PC: ${pwshCmd.trim()}`);
    } catch (e) {
      log(`pwsh send: ${String(e)}`);
    }
  }

  function requestPcScreenshot(): void {
    const s = sessionRef.current;
    if (!s?.isOpen) {
      log("not connected");
      return;
    }
    try {
      s.sendAdbScreencapRequest();
      setCmdOutput("Screenshot requested from PC…");
      log("adb screencap → PC");
    } catch (e) {
      log(`screencap request: ${String(e)}`);
    }
  }

  function announceScreenStream(info: {
    listening: boolean;
    port: number;
    urls: string[];
    accessToken?: string;
  }): void {
    const s = sessionRef.current;
    if (!s?.isOpen) {
      log(
        info.listening
          ? "screen stream up (PC offline — open URL from phone)"
          : "screen stream stopped",
      );
      return;
    }
    try {
      s.sendScreenStream(info);
      log(
        info.listening
          ? `screen stream → PC (${info.urls[0] ?? `:${info.port}`})`
          : "screen stream stopped → PC",
      );
    } catch (e) {
      log(`screen stream announce: ${String(e)}`);
    }
  }

  async function applyDesktopPairing(raw: string): Promise<boolean> {
    const parsed = parsePairingQr(raw.trim());
    if (!parsed) {
      log("invalid pairing JSON");
      return false;
    }
    const next: StoredPeer = {
      deviceId: parsed.device.deviceId,
      name: parsed.device.name,
      deviceType: parsed.device.type,
      ed25519PublicKey: parsed.device.ed25519PublicKey,
      x25519PublicKey: parsed.device.x25519PublicKey,
      host: parsed.host,
      port: parsed.port,
    };
    await savePeer(next);
    upsertPeer(next, true);
    const nextHost = parsed.host ?? host;
    const nextPort = parsed.port || Number(port) || DEFAULT_PORT;
    if (parsed.host) setHost(parsed.host);
    if (parsed.port) setPort(String(parsed.port));
    setMode("lan");
    void saveTransportPrefs({
      mode: "lan",
      host: nextHost,
      port: nextPort,
    });
    log(`paired ${next.name} (${deviceFingerprint(parsed.device)})`);
    if (session && nextHost) {
      session.setPeers([...peers, next], (p) => ({
        ...defaultTransport(p.host ?? nextHost),
        mode: "lan" as const,
        host: p.host ?? nextHost,
        port: p.port ?? nextPort,
      }));
      session.setActivePeer(next.deviceId);
      session.connectPeer(next.deviceId);
      void startKeepalive("involvex Sync", `LAN ${nextHost}`);
      setStatus(`Paired and connected · ${next.name}`);
    } else {
      setStatus(`Paired with ${next.name} — tap Connect`);
    }
    return true;
  }

  async function onPair(): Promise<void> {
    await applyDesktopPairing(pairPaste);
  }

  async function openScanner(): Promise<void> {
    if (!cameraPermission?.granted) {
      const result = await requestCameraPermission();
      if (!result.granted) {
        log("camera permission denied");
        return;
      }
    }
    setScanLocked(false);
    setScanOpen(true);
  }

  async function onScanPayload(data: string): Promise<void> {
    if (scanLocked) return;
    setScanLocked(true);
    const ok = await applyDesktopPairing(data);
    if (ok) {
      setScanOpen(false);
      log("scanned PC QR");
    } else {
      setScanLocked(false);
    }
  }

  /** Add or refresh one pairing in the list; `active` makes it the send target. */
  function upsertPeer(next: StoredPeer, active = true): void {
    setPeers((prev) => {
      const idx = prev.findIndex((p) => p.deviceId === next.deviceId);
      return idx >= 0
        ? prev.map((p, i) => (i === idx ? { ...p, ...next } : p))
        : [...prev, next];
    });
    if (active) setActivePeerId(next.deviceId);
  }

  async function onUnpair(deviceId?: string): Promise<void> {
    const target = deviceId ?? activePeerId;
    if (!target) return;
    await removePeer(target);
    setPeers((prev) => {
      const list = prev.filter((p) => p.deviceId !== target);
      setActivePeerId((current) =>
        current === target ? (list[0]?.deviceId ?? null) : current,
      );
      return list;
    });
    log("unpaired");
  }

  async function onUnpairAll(): Promise<void> {
    await clearPeers();
    session?.clearPeer();
    setPeers([]);
    setActivePeerId(null);
    log("all devices removed");
  }

  function onUsePeer(deviceId: string): void {
    setActivePeerId(deviceId);
    sessionRef.current?.setActivePeer(deviceId);
    const chosen = peers.find((p) => p.deviceId === deviceId);
    if (chosen) log(`target ${peerDisplayName(chosen)}`);
  }

  async function onUpdatePeerDisplay(
    deviceId: string,
    display: { label?: string; color?: string },
  ): Promise<void> {
    const list = await updatePeerDisplay(deviceId, {
      label:
        typeof display.label === "string"
          ? (sanitizePeerLabel(display.label) ?? "")
          : undefined,
      color:
        display.color !== undefined
          ? (parsePeerColor(display.color) ?? "")
          : undefined,
    });
    setPeers(list);
  }

  function onConnectPeer(deviceId: string): void {
    const s = sessionRef.current;
    if (!s) return;
    s.preferLanNext(deviceId);
    s.connectPeer(deviceId);
    const chosen = peers.find((p) => p.deviceId === deviceId);
    void startKeepalive("involvex Sync", `LAN ${chosen?.host ?? host}`);
  }

  async function copyPairingJson(): Promise<void> {
    if (!pairingJson) return;
    await Clipboard.setStringAsync(pairingJson);
    log("pairing JSON copied");
  }

  const sendClipboardPayload = useCallback(
    async (
      payload: QuickSendPayload,
      opts?: { alert?: boolean; fromTile?: boolean },
    ): Promise<"sent" | "empty" | "failed" | "offline"> => {
      const s = sessionRef.current;
      if (!s?.isOpen) {
        log("not connected — cannot send clipboard");
        if (opts?.alert) {
          Alert.alert("Clipboard", "Connect to the PC first, then try again.");
        }
        return "offline";
      }
      try {
        if (payload.kind === "text") {
          const text = payload.text.trim();
          if (!text) {
            if (opts?.alert) Alert.alert("Clipboard", "Clipboard is empty.");
            return "empty";
          }
          // Clipboard path never auto-opens URLs — history + peer clipboard only.
          // force: explicit Send must not be dropped by the echo LoopGuard.
          s.sendClipboard(text, { force: true });
          await pushHistory(text, "out");
          log(
            opts?.fromTile ? "tile sent clipboard text" : "sent clipboard text",
          );
          return "sent";
        }
        let dataBase64 = payload.dataBase64;
        let mimeType = payload.mimeType || "image/jpeg";
        let name = payload.name || `clipboard-${Date.now()}.jpg`;
        const approx = Math.floor((dataBase64.length * 3) / 4);
        if (approx > MAX_CLIPBOARD_IMAGE_BYTES) {
          const compressed = await compressClipboardImageNative(
            dataBase64,
            MAX_CLIPBOARD_IMAGE_BYTES,
          );
          if (!compressed) {
            log("clipboard image too large");
            if (opts?.alert) {
              Alert.alert("Clipboard", "Clipboard image is too large.");
            }
            return "failed";
          }
          dataBase64 = compressed.dataBase64;
          mimeType = compressed.mimeType;
          name = compressed.name;
        }
        s.sendClipboardImage({ name, mimeType, dataBase64 }, { force: true });
        await pushHistory("[Image]", "out", { kind: "image" });
        log(
          opts?.fromTile ? "tile sent clipboard image" : "sent clipboard image",
        );
        return "sent";
      } catch (e) {
        log(`send failed: ${String(e)}`);
        if (opts?.alert) {
          Alert.alert("Clipboard", `Send failed: ${String(e)}`);
        }
        return "failed";
      }
    },
    [log, pushHistory],
  );

  async function sendClipboardLink(): Promise<void> {
    const s = sessionRef.current;
    if (!s?.isOpen) {
      log("not connected — cannot send clipboard");
      Alert.alert("Clipboard", "Connect to the PC first, then try again.");
      return;
    }
    const text = await Clipboard.getStringAsync();
    if (text) {
      await sendClipboardPayload({ kind: "text", text }, { alert: true });
      return;
    }
    try {
      const img = await Clipboard.getImageAsync({ format: "jpeg" });
      if (!img?.data) {
        log("clipboard empty");
        Alert.alert("Clipboard", "Clipboard is empty.");
        return;
      }
      await sendClipboardPayload(
        {
          kind: "image",
          mimeType: "image/jpeg",
          dataBase64: img.data,
          name: `clipboard-${Date.now()}.jpg`,
        },
        { alert: true },
      );
    } catch (e) {
      log(`send image failed: ${String(e)}`);
      Alert.alert("Clipboard", `Send failed: ${String(e)}`);
    }
  }

  const handleQuickSend = useCallback(
    async (payload: QuickSendPayload) => {
      const s = sessionRef.current;
      if (s?.isOpen) {
        const result = await sendClipboardPayload(payload, { fromTile: true });
        await notifyClipboardTileResult(result);
        return;
      }
      // Cold start / reconnect: hold briefly until the socket opens.
      pendingQuickSendRef.current = {
        payload,
        deadline: Date.now() + 20_000,
      };
      log("tile quick-send waiting for connection…");
    },
    [log, sendClipboardPayload],
  );

  useEffect(() => {
    const sub = addQuickSendListener((payload) => {
      void handleQuickSend(payload);
    });
    void consumePendingQuickSend().then((pending) => {
      if (pending) void handleQuickSend(pending);
    });
    return () => sub.remove();
  }, [handleQuickSend]);

  async function resendHistory(entry: ClipboardHistoryEntry): Promise<void> {
    const s = sessionRef.current;
    if (!s?.isOpen) {
      log("not connected — cannot resend");
      Alert.alert("Clipboard", "Connect to the PC first, then try again.");
      return;
    }
    try {
      if (entry.kind === "image" && entry.imageUri) {
        const dataBase64 = await FileSystem.readAsStringAsync(entry.imageUri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        let payload = {
          name: `clipboard-${Date.now()}.jpg`,
          mimeType: "image/jpeg",
          dataBase64,
        };
        const approx = Math.floor((dataBase64.length * 3) / 4);
        if (approx > MAX_CLIPBOARD_IMAGE_BYTES) {
          const compressed = await compressClipboardImageNative(
            dataBase64,
            MAX_CLIPBOARD_IMAGE_BYTES,
          );
          if (!compressed) {
            log("history image too large");
            Alert.alert("Clipboard", "History image is too large.");
            return;
          }
          payload = {
            name: compressed.name,
            mimeType: compressed.mimeType,
            dataBase64: compressed.dataBase64,
          };
        }
        s.sendClipboardImage(payload, { force: true });
        await pushHistory("[Image]", "out", {
          kind: "image",
          imageUri: entry.imageUri,
        });
        log("resent clipboard image");
        return;
      }
      s.sendClipboard(entry.text, { force: true });
      await pushHistory(entry.text, "out");
      log("resent from history");
    } catch (e) {
      log(`resend failed: ${String(e)}`);
      Alert.alert("Clipboard", `Resend failed: ${String(e)}`);
    }
  }

  async function removeHistory(id: string): Promise<void> {
    const { entries, removed } = await removeClipboardHistory(id);
    setHistory(entries);
    if (removed && (removed.kind ?? "text") === "text") {
      try {
        sessionRef.current?.sendClipboardHistoryDelete({
          id: removed.id,
          updatedAt: Date.now(),
        });
      } catch (e) {
        log(`history delete sync: ${String(e)}`);
      }
    }
  }

  async function clearHistory(): Promise<void> {
    const prev = await clearClipboardHistory();
    setHistory([]);
    for (const row of prev) {
      if ((row.kind ?? "text") !== "text") continue;
      try {
        sessionRef.current?.sendClipboardHistoryDelete({
          id: row.id,
          updatedAt: Date.now(),
        });
      } catch {
        /* best-effort */
      }
    }
  }

  async function toggleHistoryPin(id: string): Promise<void> {
    const { entries } = await toggleClipboardHistoryPin(id);
    setHistory(entries);
  }

  async function testTermux(): Promise<void> {
    try {
      if (!(await isTermuxInstalled())) {
        log(
          `Termux missing — Sync targets com.involvex.termux_app (InVx / I:/dev/termux-app). ${TERMUX_SETUP_HINT}`,
        );
        return;
      }
      log("Termux target: com.involvex.termux_app (InVxTermux)");
      const result = await startTermuxRunCommand(
        allowlistedRunSpec({
          command: "shell",
          script:
            'echo "involvex-termux-ok"; command -v termux-toast >/dev/null && termux-toast "involvex Sync ok" || echo "termux-toast missing (pkg install termux-api)"',
        }),
      );
      const meta = [result.termuxPackage, result.commandPath]
        .filter(Boolean)
        .join(" · ");
      if (result.ok) {
        log(
          `Termux test ok: ${(result.stdout || "").trim() || "exit 0"}${meta ? ` [${meta}]` : ""}`,
        );
      } else {
        log(
          `Termux test fail exit ${result.exitCode}: ${result.errmsg || result.stderr || "(no detail)"}${meta ? ` [${meta}]` : ""}\n${TERMUX_SETUP_HINT}`,
        );
      }
    } catch (e) {
      log(`Termux test: ${String(e)}\n${TERMUX_SETUP_HINT}`);
    }
  }

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      appForegroundRef.current = state === "active";
      if (state === "active") {
        void getSharedText().then((text) => {
          if (text) void handleSharedText(text);
        });
        void getSharedFiles().then((files) => {
          if (files.length) setPendingFiles(files);
        });
        const session = sessionRef.current;
        if (session) {
          if (!session.anyOpen) {
            session.preferLanNext();
            session.connectAll();
          } else {
            session.probeLan();
          }
          setLinkUp(session.anyOpen);
        }
        // Android 15 stops dataSync FGS after ~6h background; bringing the
        // app forward resets the quota — restart keepalive if still connected.
        if (connectedRef.current) {
          void (async () => {
            const [running, timedOut] = await Promise.all([
              isKeepaliveRunning(),
              didKeepaliveTimeout(),
            ]);
            if (!running || timedOut) {
              const label = mode === "lan" ? `LAN ${host}:${port}` : mode;
              await startKeepalive("involvex Sync", label);
              if (timedOut)
                log("keepalive restarted after Android dataSync timeout");
            }
          })();
        }
        if (
          appSettingsRef.current.folderSyncEnabled &&
          appSettingsRef.current.folderSyncUri.trim() &&
          connectedRef.current
        ) {
          setFolderSyncStatus("watching");
        }
      } else if (appSettingsRef.current.folderSyncEnabled) {
        const n = folderSyncQueueRef.current.length;
        void isKeepaliveRunning().then((running) => {
          if (!appSettingsRef.current.folderSyncEnabled) return;
          if (n > 0) {
            setFolderSyncStatus(
              running
                ? `watching (background) · queued ${n}`
                : `queued ${n} (offline)`,
            );
            return;
          }
          setFolderSyncStatus(
            running ? "watching (background)" : "paused (background)",
          );
        });
      }
    });
    return () => sub.remove();
  });

  const fp = identity
    ? deviceFingerprint({
        deviceId: identity.deviceId,
        name: identity.name,
        type: "android",
        ed25519PublicKey: identity.ed25519.publicKey,
        x25519PublicKey: identity.x25519.publicKey,
      })
    : "";

  const pairingSasCode =
    identity && pendingSasAccept
      ? pairingSas(
          identity.ed25519.publicKey,
          pendingSasAccept.device.ed25519PublicKey,
        )
      : "";

  const connected = linkUp;
  connectedRef.current = connected;

  useEffect(() => {
    void setClipboardTileState(connected, peer?.name ?? "");
  }, [connected, peer?.name]);

  useEffect(() => {
    if (!connected) return;
    const pending = pendingQuickSendRef.current;
    if (!pending) return;
    pendingQuickSendRef.current = null;
    if (Date.now() > pending.deadline) {
      void notifyClipboardTileResult("offline");
      log("tile quick-send timed out waiting for connection");
      return;
    }
    void sendClipboardPayload(pending.payload, { fromTile: true }).then(
      (result) => notifyClipboardTileResult(result),
    );
  }, [connected, log, sendClipboardPayload]);

  useEffect(() => {
    const id = setInterval(() => {
      const pending = pendingQuickSendRef.current;
      if (!pending) return;
      if (Date.now() <= pending.deadline) return;
      pendingQuickSendRef.current = null;
      void notifyClipboardTileResult("offline");
      log("tile quick-send timed out waiting for connection");
    }, 2000);
    return () => clearInterval(id);
  }, [log]);

  useEffect(() => {
    void loadLedger().then((ledger) => {
      folderSyncLedgerRef.current = ledger;
    });
  }, []);

  useEffect(() => {
    if (connected) void flushNotesAndSecrets();
  }, [connected, flushNotesAndSecrets]);

  const enqueueFolderSync = useCallback(
    (item: WatchItem) => {
      const ledger = folderSyncLedgerRef.current;
      const ledgerName = watchLedgerName(item);
      if (isSynced(ledger, ledgerName, item.size, item.mtimeMs)) return;
      const q = folderSyncQueueRef.current;
      if (q.some((x) => x.uri === item.uri && x.size === item.size)) return;
      if (q.length >= 40) {
        log("folder sync queue full (40) — drop");
        return;
      }
      q.push(item);
      if (!connectedRef.current) {
        setFolderSyncStatus(`queued ${q.length} (offline)`);
      }
    },
    [log],
  );

  const folderSyncLastErrorRef = useRef<string | null>(null);

  const drainFolderSyncQueue = useCallback(async () => {
    if (folderSyncBusyRef.current) return;
    const s = sessionRef.current;
    if (!s?.isOpen) {
      const n = folderSyncQueueRef.current.length;
      if (n > 0) setFolderSyncStatus(`queued ${n} (offline)`);
      return;
    }
    folderSyncBusyRef.current = true;
    try {
      while (folderSyncQueueRef.current.length > 0 && s.isOpen) {
        const item = folderSyncQueueRef.current[0];
        const label = item.relativePath || item.name;
        setFolderSyncStatus(`syncing ${label}…`);
        try {
          const file = await readWatchFile(item);
          const contentHash = hashBytes(file.data);
          const peerTwoWay =
            peerFolderSyncRef.current != null &&
            isFreshFolderSyncStatus(peerFolderSyncRef.current.ts) &&
            peerFolderSyncRef.current.twoWayEnabled;
          const syncMode = resolveFolderSyncMode({
            localEnabled: appSettingsRef.current.folderSyncEnabled,
            localTwoWayEnabled: appSettingsRef.current.folderSyncTwoWayEnabled,
            peerTwoWayEnabled: peerTwoWay,
          });
          const ledgerName = watchLedgerName(item);
          const baseline =
            syncMode === "two-way"
              ? baselineFor(folderSyncLedgerRef.current, ledgerName)
              : null;
          await s.sendFile({
            name: file.name,
            mimeType: file.mimeType,
            data: file.data,
            relativePath: file.relativePath,
            ...(syncMode === "two-way"
              ? {
                  folderSyncMode: syncMode,
                  hash: contentHash,
                  syncBaseHash: baseline?.hash,
                  mtimeMs: item.mtimeMs,
                }
              : {}),
          });
          folderSyncLedgerRef.current = await markSynced(
            folderSyncLedgerRef.current,
            ledgerName,
            item.size,
            item.mtimeMs,
            syncMode === "two-way" ? contentHash : undefined,
          );
          folderSyncLastErrorRef.current = null;
          log(`folder sync → PC: ${label} (${item.size} B)`);
        } catch (e) {
          const msg = String(e);
          folderSyncLastErrorRef.current = msg;
          log(`folder sync send failed: ${msg}`);
          setFolderSyncStatus(
            `error · queued ${folderSyncQueueRef.current.length}: ${msg}`,
          );
          // Leave the failed item at the head; retry on next drain/tick.
          break;
        }
        folderSyncQueueRef.current.shift();
      }
      const n = folderSyncQueueRef.current.length;
      if (folderSyncLastErrorRef.current && n > 0) {
        setFolderSyncStatus(
          `error · queued ${n}: ${folderSyncLastErrorRef.current}`,
        );
      } else if (n > 0) {
        setFolderSyncStatus(`queued ${n} (offline)`);
      } else if (
        appSettingsRef.current.folderSyncEnabled &&
        appSettingsRef.current.folderSyncUri.trim()
      ) {
        const running = await isKeepaliveRunning();
        setFolderSyncStatus(
          appForegroundRef.current
            ? "watching"
            : running
              ? "watching (background)"
              : "paused (background)",
        );
      } else {
        setFolderSyncStatus("idle");
      }
    } finally {
      folderSyncBusyRef.current = false;
    }
  }, [log]);

  const scanFolderSyncOnce = useCallback(async () => {
    const uri = appSettingsRef.current.folderSyncUri.trim();
    if (!uri) {
      setFolderSyncStatus("idle — pick a watch folder");
      return;
    }
    try {
      const items = await listWatchCandidates(uri);
      const active = new Set(items.map((i) => i.uri));
      sizeStabilizerRef.current.prune(active);
      for (const item of items) {
        if (!sizeStabilizerRef.current.observe(item)) continue;
        enqueueFolderSync(item);
      }
      await drainFolderSyncQueue();
    } catch (e) {
      log(`folder sync scan: ${String(e)}`);
      setFolderSyncStatus(`error: ${String(e)}`);
    }
  }, [drainFolderSyncQueue, enqueueFolderSync, log]);

  useEffect(() => {
    if (connected) void drainFolderSyncQueue();
  }, [connected, drainFolderSyncQueue]);

  // Keepalive service ticks folder sync every 2s while Live + enabled, even
  // when the activity is backgrounded (JS setInterval pauses off-screen).
  useEffect(() => {
    const enabled =
      appSettings.folderSyncEnabled &&
      Boolean(appSettings.folderSyncUri.trim()) &&
      connected;
    void setFolderWatch(enabled);
    return () => {
      void setFolderWatch(false);
    };
  }, [appSettings.folderSyncEnabled, appSettings.folderSyncUri, connected]);

  useEffect(() => {
    const sub = addFolderTickListener(() => {
      if (!appSettingsRef.current.folderSyncEnabled) return;
      if (!appSettingsRef.current.folderSyncUri.trim()) return;
      if (!connectedRef.current) return;
      void scanFolderSyncOnce();
    });
    return () => sub.remove();
  }, [scanFolderSyncOnce]);

  useEffect(() => {
    const enabled = appSettings.folderSyncEnabled;
    const uri = appSettings.folderSyncUri.trim();
    if (!enabled || !uri) {
      setFolderSyncStatus("idle");
      return;
    }
    if (!connected) {
      const n = folderSyncQueueRef.current.length;
      setFolderSyncStatus(n > 0 ? `queued ${n} (offline)` : "waiting for Live");
      return;
    }
    let cancelled = false;
    void (async () => {
      const running = await isKeepaliveRunning();
      if (cancelled) return;
      if (!appForegroundRef.current) {
        const n = folderSyncQueueRef.current.length;
        setFolderSyncStatus(
          running
            ? n > 0
              ? `watching (background) · queued ${n}`
              : "watching (background)"
            : "paused (background)",
        );
        return;
      }
      setFolderSyncStatus("watching");
      void scanFolderSyncOnce();
    })();
    // Foreground fallback interval (native tick also fires; ledger dedupes).
    const id = setInterval(() => {
      if (!appForegroundRef.current || !connectedRef.current) return;
      if (!appSettingsRef.current.folderSyncEnabled) return;
      void scanFolderSyncOnce();
    }, 2000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [
    appSettings.folderSyncEnabled,
    appSettings.folderSyncUri,
    connected,
    scanFolderSyncOnce,
  ]);

  const saveNote = useCallback(
    async (input: { id?: string; title: string; body: string }) => {
      const { notes: next, note, pending } = await upsertLocalNote(input);
      setNotes(next);
      const s = sessionRef.current;
      if (s?.isOpen) {
        try {
          s.sendNoteUpsert(note);
          await clearPendingNoteOps(
            pending.filter(
              (p) =>
                !(p.op === "upsert" && p.note.id === note.id) &&
                !(p.op === "delete" && p.id === note.id),
            ),
          );
        } catch (e) {
          log(`note sync queued: ${String(e)}`);
        }
      }
    },
    [log],
  );

  const removeNote = useCallback(
    async (id: string) => {
      const { notes: next, pending } = await deleteLocalNote(id);
      setNotes(next);
      const del = pending.find((p) => p.op === "delete" && p.id === id);
      const s = sessionRef.current;
      if (s?.isOpen && del && del.op === "delete") {
        try {
          s.sendNoteDelete({ id: del.id, updatedAt: del.updatedAt });
          await clearPendingNoteOps(
            pending.filter((p) => !(p.op === "delete" && p.id === id)),
          );
        } catch (e) {
          log(`note delete queued: ${String(e)}`);
        }
      }
    },
    [log],
  );

  const unlockSecrets = useCallback(async () => {
    const ok = await unlockVault();
    const unlocked = ok && isVaultUnlocked();
    setVaultUnlocked(unlocked);
    if (unlocked) setVaultUnlockEpoch((n) => n + 1);
    return ok;
  }, []);

  const lockSecrets = useCallback(() => {
    lockVault();
    setVaultUnlocked(false);
  }, []);

  // Flip UI lock when the in-memory unlock TTL expires.
  useEffect(() => {
    if (!vaultUnlocked) return;
    const remaining = vaultMsUntilLock();
    if (remaining <= 0) {
      lockVault();
      setVaultUnlocked(false);
      return;
    }
    const id = setTimeout(() => {
      lockVault();
      setVaultUnlocked(false);
    }, remaining);
    return () => clearTimeout(id);
  }, [vaultUnlocked, vaultUnlockEpoch]);

  const enableSecretsVault = useCallback(async () => {
    try {
      const { keyHex, created } = await ensureVaultKey();
      setVaultUnlocked(true);
      setVaultUnlockEpoch((n) => n + 1);
      if (created) {
        await queueVaultKeyShare(keyHex);
        const s = sessionRef.current;
        if (s?.isOpen) {
          try {
            s.sendVaultKeyShare(keyHex);
            const pending = await loadPendingSecretOps();
            await clearPendingSecretOps(
              pending.filter((p) => p.op !== "vault_key_share"),
            );
          } catch {
            /* queued */
          }
        }
      }
      return true;
    } catch (e) {
      log(`vault enable failed: ${String(e)}`);
      return false;
    }
  }, [log]);

  const saveSecret = useCallback(
    async (input: {
      id?: string;
      label: string;
      kind: SecretKind;
      value: string;
    }) => {
      if (!(await hasVaultKey())) {
        const ok = await enableSecretsVault();
        if (!ok) throw new Error("vault not ready");
      } else if (!isVaultUnlocked()) {
        const ok = await unlockVault();
        if (!ok) throw new Error("vault locked");
        setVaultUnlocked(true);
        setVaultUnlockEpoch((n) => n + 1);
      }
      const { secrets: next, secret, pending } = await upsertLocalSecret(input);
      setSecrets(next);
      setVaultUnlocked(true);
      setVaultUnlockEpoch((n) => n + 1);
      const s = sessionRef.current;
      if (s?.isOpen) {
        try {
          // Share vault key once if peer may not have it yet.
          const keyPending = pending.find((p) => p.op === "vault_key_share");
          if (keyPending && keyPending.op === "vault_key_share") {
            s.sendVaultKeyShare(keyPending.keyHex);
          }
          s.sendSecretUpsert({
            id: secret.id,
            updatedAt: secret.updatedAt,
            ciphertext: secret.ciphertext,
            nonce: secret.nonce,
            meta: { label: secret.label, kind: secret.kind },
          });
          await clearPendingSecretOps(
            pending.filter((p) =>
              p.op === "vault_key_share" ||
              (p.op === "upsert" && p.secret.id === secret.id) ||
              (p.op === "delete" && p.id === secret.id)
                ? false
                : true,
            ),
          );
        } catch (e) {
          log(`secret sync queued: ${String(e)}`);
        }
      }
    },
    [enableSecretsVault, log],
  );

  const removeSecret = useCallback(
    async (id: string) => {
      const { secrets: next, pending } = await deleteLocalSecret(id);
      setSecrets(next);
      const del = pending.find((p) => p.op === "delete" && p.id === id);
      const s = sessionRef.current;
      if (s?.isOpen && del && del.op === "delete") {
        try {
          s.sendSecretDelete({ id: del.id, updatedAt: del.updatedAt });
          await clearPendingSecretOps(
            pending.filter((p) => !(p.op === "delete" && p.id === id)),
          );
        } catch (e) {
          log(`secret delete queued: ${String(e)}`);
        }
      }
    },
    [log],
  );

  const revealSecret = useCallback(async (secret: StoredSecret) => {
    if (!isVaultUnlocked()) {
      const ok = await unlockVault();
      if (!ok) throw new Error("vault locked");
      setVaultUnlocked(true);
      setVaultUnlockEpoch((n) => n + 1);
    }
    return Promise.resolve(revealSecretValue(secret));
  }, []);

  const value: SessionContextValue = {
    identity,
    peer,
    peers,
    activePeerId,
    isPeerOpen: (deviceId) => sessionRef.current?.isPeerOpen(deviceId) ?? false,
    peerPath: (deviceId) => sessionRef.current?.peerPath(deviceId) ?? null,
    transferProgress,
    abortTransfer: (transferId) =>
      sessionRef.current?.abortTransfer(transferId, "cancelled"),
    host,
    setHost,
    port,
    setPort,
    mode,
    setMode,
    pairPaste,
    setPairPaste,
    status,
    logs,
    pairingJson,
    nearby,
    history,
    showAdvanced,
    setShowAdvanced,
    showActivity,
    setShowActivity,
    pendingFiles,
    pairingBusy,
    pairingPhase,
    pairingSasCode,
    confirmSasPairing,
    rejectSasPairing,
    scanOpen,
    setScanOpen,
    cameraPermission,
    cameraCapturePending,
    cameraCaptureReady,
    approveCameraCapture: () => {
      const pending = pendingCameraRef.current;
      if (!pending) return;
      clearTimeout(pending.timer);
      pendingCameraRef.current = null;
      pending.resolve("approved");
    },
    declineCameraCapture: () => {
      cameraCaptureCancelRef.current = true;
      const pending = pendingCameraRef.current;
      if (pending) {
        clearTimeout(pending.timer);
        pendingCameraRef.current = null;
        pending.resolve("declined");
      }
      setCameraCapturePending(false);
      setCameraCaptureReady(false);
    },
    onCameraCaptureReady: () => {
      cameraReadyRef.current = true;
    },
    setCameraCaptureRef: (ref) => {
      cameraCaptureRef.current = ref;
    },
    mirrorNotifs,
    listenerGranted,
    imeReceive,
    imeActive,
    a11yReceive,
    a11yGranted,
    finding,
    appSettings,
    setAppSettings,
    pwshCmd,
    setPwshCmd,
    cmdOutput,
    fp,
    connected,
    persistTransport,
    log,
    stopFindPhone,
    connect,
    disconnect,
    cancelPairing,
    pairWithNearby,
    pickIncomingFolder,
    clearIncomingFolder,
    pickAndSendFile,
    sendPendingFiles,
    folderSyncStatus,
    folderSyncPeerTwoWay,
    pickFolderSyncFolder,
    clearFolderSyncFolder,
    setFolderSyncFromIncoming,
    scanFolderSyncNow,
    runPwshOnPc,
    requestPcScreenshot,
    announceScreenStream,
    onPair,
    openScanner,
    onScanPayload,
    onUnpair,
    onUnpairAll,
    onUsePeer,
    onConnectPeer,
    onUpdatePeerDisplay,
    copyPairingJson,
    sendClipboardLink,
    sendQuickText,
    resendHistory,
    removeHistory,
    clearHistory,
    toggleHistoryPin,
    testTermux,
    pushKeyboardStatus,
    setImeReceive,
    setA11yReceive,
    setA11yGranted,
    setMirrorNotifs,
    setListenerGranted,
    imeReceiveRef,
    a11yReceiveRef,
    a11yGrantedRef,
    startMdnsBrowse,
    stopMdnsBrowse,
    hydrated,
    notes,
    secrets,
    vaultUnlocked,
    saveNote,
    removeNote,
    unlockSecrets,
    lockSecrets,
    enableSecretsVault,
    saveSecret,
    removeSecret,
    revealSecret,
  };

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}
