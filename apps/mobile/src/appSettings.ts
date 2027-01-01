import * as SecureStore from "expo-secure-store";
import type { ThemePreference } from "./theme";

const KEY = "invx.mobile.appSettings";

export type ClipboardHistoryMax = 10 | 25 | 50;

const HISTORY_MAX_PRESETS: readonly ClipboardHistoryMax[] = [10, 25, 50];

export function parseClipboardHistoryMax(value: unknown): ClipboardHistoryMax {
  if (
    typeof value === "number" &&
    HISTORY_MAX_PRESETS.includes(value as ClipboardHistoryMax)
  ) {
    return value as ClipboardHistoryMax;
  }
  if (typeof value === "string") {
    const n = Number(value);
    if (HISTORY_MAX_PRESETS.includes(n as ClipboardHistoryMax)) {
      return n as ClipboardHistoryMax;
    }
  }
  return 50;
}

export type MobileAppSettings = {
  /**
   * SAF directory URI from the system folder picker (content://…).
   * Empty = fall back to app Documents (not user-visible).
   */
  incomingFilesUri: string;
  /** Friendly label for the picked folder (optional). */
  incomingFilesLabel: string;
  /**
   * Allow PC to run Termux commands and speak text on this phone.
   * Default false.
   */
  allowRemoteTermux: boolean;
  /**
   * Allow the PC to open an interactive Termux PTY. Separate from
   * allowRemoteTermux. Default false. LAN only.
   */
  allowRemoteTerminal: boolean;
  /** Share now-playing metadata and accept PC media controls. Default false. */
  mediaControlEnabled: boolean;
  /** Accept PC torch / DND / ringer / volume / brightness controls. Default false. */
  phoneQuickControlsEnabled: boolean;
  /** Let the PC browse MediaStore photos. Default false. */
  photosEnabled: boolean;
  /** Allow the PC photo-backup watcher to pull new camera-roll items. Default false. */
  photoBackupEnabled: boolean;
  /** Let the PC read and send SMS/MMS. Default false. */
  messagesEnabled: boolean;
  /** Let the PC mirror call state, list recent calls, and dial out. Default false. */
  callsEnabled: boolean;
  /** One-shot foreground location share. Default false. Never continuous. */
  allowLocationShare: boolean;
  /** Per-request still capture for the PC. Default false. */
  allowCameraCapture: boolean;
  /** Auto-push clipboard changes while foreground or Sync Keyboard IME. */
  autoClipboardSync: boolean;
  /** Include images in auto clipboard sync. */
  autoClipboardImages: boolean;
  /**
   * Opt-in Shizuku UserService poll for background clipboard text.
   * Only active when autoClipboardSync is also on.
   */
  shizukuClipboardEnabled: boolean;
  /** Local clipboard history retention (pinned rows kept outside this cap). */
  clipboardHistoryMax: ClipboardHistoryMax;
  /** Appearance preference. Default system. */
  theme: ThemePreference;
  /** Google OAuth client ID (Android or Web) for Drive. */
  driveOAuthClientId: string;
  /** Target Drive folder id (empty = My Drive root). */
  driveFolderId: string;
  /** When true, shared/picked files can also upload to Drive. */
  driveUploadEnabled: boolean;
  /** Opt-in phone→PC folder sync from a SAF watch folder. */
  folderSyncEnabled: boolean;
  /**
   * Opt in to two-way folder sync with conflict copies. Default false;
   * only effective when the peer has opted in too. Deletions never sync.
   */
  folderSyncTwoWayEnabled: boolean;
  /** SAF tree URI for the watch folder (content://…). */
  folderSyncUri: string;
  /** Friendly label for the watch folder. */
  folderSyncLabel: string;
  /** When true, purpose=`file` transfers stay on LAN. */
  fileLanOnly: boolean;
  /** Over-relay file cap in bytes/sec. 0 = unlimited. */
  relayFileBytesPerSec: number;
};

export const RELAY_FILE_RATE_PRESETS: readonly number[] = [
  0,
  256 * 1024,
  512 * 1024,
  1024 * 1024,
];

export function parseRelayFileBytesPerSec(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n === "number" && RELAY_FILE_RATE_PRESETS.includes(n)) return n;
  return 0;
}

export const defaultMobileAppSettings: MobileAppSettings = {
  incomingFilesUri: "",
  incomingFilesLabel: "",
  allowRemoteTermux: false,
  allowRemoteTerminal: false,
  mediaControlEnabled: false,
  phoneQuickControlsEnabled: false,
  photosEnabled: false,
  photoBackupEnabled: false,
  messagesEnabled: false,
  callsEnabled: false,
  allowLocationShare: false,
  allowCameraCapture: false,
  autoClipboardSync: false,
  autoClipboardImages: true,
  shizukuClipboardEnabled: false,
  clipboardHistoryMax: 50,
  theme: "system",
  /** Default Web OAuth client (also in app.json extra.oauth). */
  driveOAuthClientId:
    "699308700646-ea3b97d997jn7g74h0jd296e75qkv7pa.apps.googleusercontent.com",
  driveFolderId: "",
  driveUploadEnabled: false,
  folderSyncEnabled: false,
  folderSyncTwoWayEnabled: false,
  folderSyncUri: "",
  folderSyncLabel: "",
  fileLanOnly: false,
  relayFileBytesPerSec: 0,
};

const defaults = defaultMobileAppSettings;

const THEME_PRESETS: readonly ThemePreference[] = [
  "system",
  "light",
  "dark",
  "amoled",
  "hacker",
  "monokai",
  "github",
];

function parseTheme(value: unknown): ThemePreference {
  if (
    typeof value === "string" &&
    (THEME_PRESETS as readonly string[]).includes(value)
  ) {
    return value as ThemePreference;
  }
  return defaults.theme;
}

export async function loadAppSettings(): Promise<MobileAppSettings> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return { ...defaults };
    const parsed = JSON.parse(raw) as Partial<MobileAppSettings> & {
      /** @deprecated relative Documents path from earlier builds */
      incomingFilesDir?: string;
    };
    return {
      incomingFilesUri:
        typeof parsed.incomingFilesUri === "string"
          ? parsed.incomingFilesUri
          : defaults.incomingFilesUri,
      incomingFilesLabel:
        typeof parsed.incomingFilesLabel === "string"
          ? parsed.incomingFilesLabel
          : defaults.incomingFilesLabel,
      allowRemoteTermux:
        typeof parsed.allowRemoteTermux === "boolean"
          ? parsed.allowRemoteTermux
          : defaults.allowRemoteTermux,
      allowRemoteTerminal:
        typeof parsed.allowRemoteTerminal === "boolean"
          ? parsed.allowRemoteTerminal
          : defaults.allowRemoteTerminal,
      mediaControlEnabled:
        typeof parsed.mediaControlEnabled === "boolean"
          ? parsed.mediaControlEnabled
          : defaults.mediaControlEnabled,
      phoneQuickControlsEnabled:
        typeof parsed.phoneQuickControlsEnabled === "boolean"
          ? parsed.phoneQuickControlsEnabled
          : defaults.phoneQuickControlsEnabled,
      photosEnabled:
        typeof parsed.photosEnabled === "boolean"
          ? parsed.photosEnabled
          : defaults.photosEnabled,
      photoBackupEnabled:
        typeof parsed.photoBackupEnabled === "boolean"
          ? parsed.photoBackupEnabled
          : defaults.photoBackupEnabled,
      messagesEnabled:
        typeof parsed.messagesEnabled === "boolean"
          ? parsed.messagesEnabled
          : defaults.messagesEnabled,
      callsEnabled:
        typeof parsed.callsEnabled === "boolean"
          ? parsed.callsEnabled
          : defaults.callsEnabled,
      allowLocationShare:
        typeof parsed.allowLocationShare === "boolean"
          ? parsed.allowLocationShare
          : defaults.allowLocationShare,
      allowCameraCapture:
        typeof parsed.allowCameraCapture === "boolean"
          ? parsed.allowCameraCapture
          : defaults.allowCameraCapture,
      autoClipboardSync:
        typeof parsed.autoClipboardSync === "boolean"
          ? parsed.autoClipboardSync
          : defaults.autoClipboardSync,
      autoClipboardImages:
        typeof parsed.autoClipboardImages === "boolean"
          ? parsed.autoClipboardImages
          : defaults.autoClipboardImages,
      shizukuClipboardEnabled:
        typeof parsed.shizukuClipboardEnabled === "boolean"
          ? parsed.shizukuClipboardEnabled
          : defaults.shizukuClipboardEnabled,
      clipboardHistoryMax: parseClipboardHistoryMax(parsed.clipboardHistoryMax),
      theme: parseTheme(parsed.theme),
      driveOAuthClientId:
        typeof parsed.driveOAuthClientId === "string" &&
        parsed.driveOAuthClientId.trim()
          ? parsed.driveOAuthClientId.trim()
          : defaults.driveOAuthClientId,
      driveFolderId:
        typeof parsed.driveFolderId === "string"
          ? parsed.driveFolderId
          : defaults.driveFolderId,
      driveUploadEnabled:
        typeof parsed.driveUploadEnabled === "boolean"
          ? parsed.driveUploadEnabled
          : defaults.driveUploadEnabled,
      folderSyncEnabled:
        typeof parsed.folderSyncEnabled === "boolean"
          ? parsed.folderSyncEnabled
          : defaults.folderSyncEnabled,
      folderSyncTwoWayEnabled:
        typeof parsed.folderSyncTwoWayEnabled === "boolean"
          ? parsed.folderSyncTwoWayEnabled
          : defaults.folderSyncTwoWayEnabled,
      folderSyncUri:
        typeof parsed.folderSyncUri === "string"
          ? parsed.folderSyncUri
          : defaults.folderSyncUri,
      folderSyncLabel:
        typeof parsed.folderSyncLabel === "string"
          ? parsed.folderSyncLabel
          : defaults.folderSyncLabel,
      fileLanOnly:
        typeof parsed.fileLanOnly === "boolean"
          ? parsed.fileLanOnly
          : defaults.fileLanOnly,
      relayFileBytesPerSec: parseRelayFileBytesPerSec(
        parsed.relayFileBytesPerSec,
      ),
    };
  } catch {
    return { ...defaults };
  }
}

export async function saveAppSettings(
  patch: Partial<MobileAppSettings>,
): Promise<MobileAppSettings> {
  const current = await loadAppSettings();
  const next: MobileAppSettings = {
    incomingFilesUri:
      typeof patch.incomingFilesUri === "string"
        ? patch.incomingFilesUri.trim()
        : current.incomingFilesUri,
    incomingFilesLabel:
      typeof patch.incomingFilesLabel === "string"
        ? patch.incomingFilesLabel.trim()
        : current.incomingFilesLabel,
    allowRemoteTermux:
      typeof patch.allowRemoteTermux === "boolean"
        ? patch.allowRemoteTermux
        : current.allowRemoteTermux,
    allowRemoteTerminal:
      typeof patch.allowRemoteTerminal === "boolean"
        ? patch.allowRemoteTerminal
        : current.allowRemoteTerminal,
    mediaControlEnabled:
      typeof patch.mediaControlEnabled === "boolean"
        ? patch.mediaControlEnabled
        : current.mediaControlEnabled,
    phoneQuickControlsEnabled:
      typeof patch.phoneQuickControlsEnabled === "boolean"
        ? patch.phoneQuickControlsEnabled
        : current.phoneQuickControlsEnabled,
    photosEnabled:
      typeof patch.photosEnabled === "boolean"
        ? patch.photosEnabled
        : current.photosEnabled,
    photoBackupEnabled:
      typeof patch.photoBackupEnabled === "boolean"
        ? patch.photoBackupEnabled
        : current.photoBackupEnabled,
    messagesEnabled:
      typeof patch.messagesEnabled === "boolean"
        ? patch.messagesEnabled
        : current.messagesEnabled,
    callsEnabled:
      typeof patch.callsEnabled === "boolean"
        ? patch.callsEnabled
        : current.callsEnabled,
    allowLocationShare:
      typeof patch.allowLocationShare === "boolean"
        ? patch.allowLocationShare
        : current.allowLocationShare,
    allowCameraCapture:
      typeof patch.allowCameraCapture === "boolean"
        ? patch.allowCameraCapture
        : current.allowCameraCapture,
    autoClipboardSync:
      typeof patch.autoClipboardSync === "boolean"
        ? patch.autoClipboardSync
        : current.autoClipboardSync,
    autoClipboardImages:
      typeof patch.autoClipboardImages === "boolean"
        ? patch.autoClipboardImages
        : current.autoClipboardImages,
    shizukuClipboardEnabled:
      typeof patch.shizukuClipboardEnabled === "boolean"
        ? patch.shizukuClipboardEnabled
        : current.shizukuClipboardEnabled,
    clipboardHistoryMax:
      patch.clipboardHistoryMax !== undefined
        ? parseClipboardHistoryMax(patch.clipboardHistoryMax)
        : current.clipboardHistoryMax,
    theme: patch.theme !== undefined ? parseTheme(patch.theme) : current.theme,
    driveOAuthClientId:
      typeof patch.driveOAuthClientId === "string"
        ? patch.driveOAuthClientId.trim()
        : current.driveOAuthClientId,
    driveFolderId:
      typeof patch.driveFolderId === "string"
        ? patch.driveFolderId.trim()
        : current.driveFolderId,
    driveUploadEnabled:
      typeof patch.driveUploadEnabled === "boolean"
        ? patch.driveUploadEnabled
        : current.driveUploadEnabled,
    folderSyncEnabled:
      typeof patch.folderSyncEnabled === "boolean"
        ? patch.folderSyncEnabled
        : current.folderSyncEnabled,
    folderSyncTwoWayEnabled:
      typeof patch.folderSyncTwoWayEnabled === "boolean"
        ? patch.folderSyncTwoWayEnabled
        : current.folderSyncTwoWayEnabled,
    folderSyncUri:
      typeof patch.folderSyncUri === "string"
        ? patch.folderSyncUri.trim()
        : current.folderSyncUri,
    folderSyncLabel:
      typeof patch.folderSyncLabel === "string"
        ? patch.folderSyncLabel.trim()
        : current.folderSyncLabel,
    fileLanOnly:
      typeof patch.fileLanOnly === "boolean"
        ? patch.fileLanOnly
        : current.fileLanOnly,
    relayFileBytesPerSec:
      patch.relayFileBytesPerSec !== undefined
        ? parseRelayFileBytesPerSec(patch.relayFileBytesPerSec)
        : current.relayFileBytesPerSec,
  };
  await SecureStore.setItemAsync(KEY, JSON.stringify(next));
  return next;
}
