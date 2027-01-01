const KEY = "invx.settings";

export type ThemePreference =
  "system" | "light" | "dark" | "amoled" | "hacker" | "monokai" | "github";

export type ResolvedTheme = Exclude<ThemePreference, "system">;

const THEME_PRESETS: readonly ThemePreference[] = [
  "system",
  "light",
  "dark",
  "amoled",
  "hacker",
  "monokai",
  "github",
] as const;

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

export type DesktopSettings = {
  /** Show mirrored phone notifications as OS toasts. Default false. */
  showPhoneNotifications: boolean;
  /** Show phone now-playing HUD and send media controls. Default false. */
  showPhoneMedia: boolean;
  /** Send keystrokes to the phone Sync Keyboard. Default false. */
  sendKeysToPhone: boolean;
  /** Directory for incoming files. Empty = Downloads/involvex-Sync. */
  incomingFilesDir: string;
  /** Allow phone to run PowerShell on this PC. Default false. */
  allowRemotePwsh: boolean;
  /** Watch a PC folder and push new files to the phone. Default false. */
  folderSyncEnabled: boolean;
  /**
   * Opt in to two-way folder sync with conflict copies. Default false;
   * only effective when the peer has opted in too. Deletions never sync.
   */
  folderSyncTwoWayEnabled: boolean;
  /** PC folder watched for outbound sync. */
  folderSyncDir: string;
  /** Upload watched-folder files to Google Drive via gws. Default false. */
  driveSyncEnabled: boolean;
  /** Drive folder id for uploads (empty = My Drive root). */
  driveSyncFolderId: string;
  /** Auto-push OS clipboard changes to the phone while Live. Default false. */
  autoClipboardSync: boolean;
  /** Include images/screenshots in auto clipboard sync. Default true when auto on. */
  autoClipboardImages: boolean;
  /** Local clipboard history retention (pinned rows kept outside this cap). */
  clipboardHistoryMax: ClipboardHistoryMax;
  /** Appearance preference. Default system. */
  theme: ThemePreference;
  /** Preferred adb device serial. Empty = auto-pick (hint only; mDNS serials change on reconnect). */
  adbSerial: string;
  /** Absolute path to scrcpy.exe (empty = PATH / Escrcpy bundle / ESCRCPY_SCRCPY). */
  scrcpyPath: string;
  /** Absolute path to Escrcpy.exe (empty = PATH / common install dirs). */
  escrcpyExePath: string;
  /** Extra scrcpy CLI flags, space-separated (e.g. `--max-size=1024 --no-audio`). */
  scrcpyExtraArgs: string;
  /** Allow phone to request a local adb screencap on this PC. Default false. */
  allowRemoteAdbScreencap: boolean;
  /**
   * Keep a Cloudflare relay room open for every paired device (away-from-home
   * fallback). Persisted so a reboot still dials the relay.
   */
  relayEnabled: boolean;
  /** Log application ping/pong keepalive lines in Activity. Default false. */
  logKeepalive: boolean;
  /** When true, purpose=`file` transfers stay on LAN (clipboard images still use relay). */
  fileLanOnly: boolean;
  /** Over-relay file cap in bytes/sec. 0 = unlimited. */
  relayFileBytesPerSec: number;
  /** Show the Photos tab and request the phone camera roll. Default false. */
  showPhonePhotos: boolean;
  /** Pull new camera-roll items into photoBackupDir. Default false. */
  photoBackupEnabled: boolean;
  /** PC folder for photo backup. Empty = incoming files dir. */
  photoBackupDir: string;
  /** Show the Messages tab and request SMS threads. Default false. */
  showPhoneMessages: boolean;
  /** Show the Calls tab, call toast, and recent-calls list. Default false. */
  showPhoneCalls: boolean;
  /** Show the interactive phone Termux terminal tab. Default false. LAN only. */
  showPhoneTerminal: boolean;
  /** Request a one-shot phone location. Default false. */
  showPhoneLocation: boolean;
  /** Request a consented phone still capture. Default false. */
  showPhoneCamera: boolean;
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

const defaults: DesktopSettings = {
  showPhoneNotifications: false,
  showPhoneMedia: false,
  sendKeysToPhone: false,
  incomingFilesDir: "",
  allowRemotePwsh: false,
  folderSyncEnabled: false,
  folderSyncTwoWayEnabled: false,
  folderSyncDir: "I:\\Downloads\\Involvex-Sync",
  driveSyncEnabled: false,
  driveSyncFolderId: "",
  autoClipboardSync: false,
  autoClipboardImages: true,
  clipboardHistoryMax: 50,
  theme: "system",
  adbSerial: "",
  scrcpyPath: "",
  escrcpyExePath: "",
  scrcpyExtraArgs: "",
  allowRemoteAdbScreencap: false,
  relayEnabled: false,
  logKeepalive: false,
  fileLanOnly: false,
  relayFileBytesPerSec: 0,
  showPhonePhotos: false,
  photoBackupEnabled: false,
  photoBackupDir: "",
  showPhoneMessages: false,
  showPhoneCalls: false,
  showPhoneTerminal: false,
  showPhoneLocation: false,
  showPhoneCamera: false,
};

function parseTheme(value: unknown): ThemePreference {
  if (
    typeof value === "string" &&
    (THEME_PRESETS as readonly string[]).includes(value)
  ) {
    return value as ThemePreference;
  }
  return defaults.theme;
}

export function loadSettings(): DesktopSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...defaults };
    const parsed = JSON.parse(raw) as Partial<DesktopSettings>;
    return {
      ...defaults,
      ...parsed,
      theme: parseTheme(parsed.theme),
      clipboardHistoryMax: parseClipboardHistoryMax(parsed.clipboardHistoryMax),
      fileLanOnly:
        typeof parsed.fileLanOnly === "boolean"
          ? parsed.fileLanOnly
          : defaults.fileLanOnly,
      folderSyncTwoWayEnabled:
        typeof parsed.folderSyncTwoWayEnabled === "boolean"
          ? parsed.folderSyncTwoWayEnabled
          : defaults.folderSyncTwoWayEnabled,
      relayFileBytesPerSec: parseRelayFileBytesPerSec(
        parsed.relayFileBytesPerSec,
      ),
    };
  } catch {
    return { ...defaults };
  }
}

export function saveSettings(patch: Partial<DesktopSettings>): DesktopSettings {
  const next = { ...loadSettings(), ...patch };
  if (patch.theme !== undefined) next.theme = parseTheme(patch.theme);
  if (patch.clipboardHistoryMax !== undefined) {
    next.clipboardHistoryMax = parseClipboardHistoryMax(
      patch.clipboardHistoryMax,
    );
  }
  if (patch.fileLanOnly !== undefined) {
    next.fileLanOnly = Boolean(patch.fileLanOnly);
  }
  if (patch.folderSyncTwoWayEnabled !== undefined) {
    next.folderSyncTwoWayEnabled = Boolean(patch.folderSyncTwoWayEnabled);
  }
  if (patch.relayFileBytesPerSec !== undefined) {
    next.relayFileBytesPerSec = parseRelayFileBytesPerSec(
      patch.relayFileBytesPerSec,
    );
  }
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function resolveTheme(
  preference: ThemePreference,
  systemDark: boolean,
): ResolvedTheme {
  if (preference === "system") return systemDark ? "dark" : "light";
  return preference;
}
