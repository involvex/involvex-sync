import {
  isA11yServiceGranted,
  openAccessibilitySettings,
  setA11yReceiveEnabled,
} from "../../modules/invx-a11y/src";
import {
  getClipboardShizukuStatus,
  type ClipboardShizukuStatus,
} from "../../modules/invx-clipboard/src";
import {
  openImeSettings,
  setImeReceiveEnabled,
} from "../../modules/invx-ime/src";
import {
  isNotifyListenerGranted,
  openNotifyListenerSettings,
  setNotifyMirrorEnabled,
} from "../../modules/invx-notify/src";
import { useEffect, useState } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";
import {
  KeyboardScreen,
  useScrollInputOnFocus,
} from "../components/KeyboardScreen";
import {
  parseClipboardHistoryMax,
  saveAppSettings,
  type ClipboardHistoryMax,
} from "../appSettings";
import { setClipboardHistoryMax } from "../clipboardHistory";
import { useSession } from "../sessionContext";
import type { ThemePreference } from "../theme";
import { useTheme } from "../themeContext";
import { makeStyles } from "../ui/styles";

function shizukuStatusLabel(status: ClipboardShizukuStatus): string {
  switch (status.status) {
    case "listening":
      return "Listening (background text)";
    case "authorized":
      return "Authorized — connecting…";
    case "unauthorized":
      return "Waiting for Shizuku permission";
    case "need_reboot":
      return "Re-authorize Shizuku after reboot";
    default:
      return "Shizuku not available";
  }
}

const THEME_OPTIONS: { id: ThemePreference; label: string }[] = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "amoled", label: "AMOLED" },
  { id: "hacker", label: "Hacker" },
  { id: "monokai", label: "Monokai" },
  { id: "github", label: "GitHub" },
];

export function SettingsScreen() {
  const { colors, preference, setPreference } = useTheme();
  const styles = makeStyles(colors);
  const { onFocus: scrollOnFocus } = useScrollInputOnFocus();
  const {
    appSettings,
    setAppSettings,
    imeReceive,
    imeActive,
    setImeReceive,
    imeReceiveRef,
    a11yReceive,
    a11yGranted,
    setA11yReceive,
    setA11yGranted,
    a11yReceiveRef,
    a11yGrantedRef,
    mirrorNotifs,
    listenerGranted,
    setMirrorNotifs,
    setListenerGranted,
    pushKeyboardStatus,
    pwshCmd,
    setPwshCmd,
    runPwshOnPc,
    requestPcScreenshot,
    cmdOutput,
    showActivity,
    setShowActivity,
    logs,
    log,
    testTermux,
  } = useSession();

  const [shizukuStatus, setShizukuStatus] = useState<ClipboardShizukuStatus>({
    status: "unavailable",
    available: false,
    authorized: false,
    listening: false,
  });

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      void getClipboardShizukuStatus().then((next) => {
        if (!cancelled) setShizukuStatus(next);
      });
    };
    refresh();
    const id = setInterval(refresh, 3000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [appSettings.shizukuClipboardEnabled, appSettings.autoClipboardSync]);

  return (
    <KeyboardScreen contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.h2}>Appearance</Text>
        <Text style={styles.muted}>Theme for this app.</Text>
        <View style={styles.themeChips}>
          {THEME_OPTIONS.map((opt) => (
            <Pressable
              key={opt.id}
              style={[
                styles.themeChip,
                preference === opt.id && styles.segmentOn,
              ]}
              onPress={() => void setPreference(opt.id)}
            >
              <Text
                style={[
                  styles.segmentText,
                  preference === opt.id && styles.segmentTextOn,
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Clipboard</Text>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.body}>Auto sync clipboard</Text>
            <Text style={styles.muted}>
              While this app is open, or Sync Keyboard is selected. PC must
              enable auto sync too.
            </Text>
          </View>
          <Switch
            value={appSettings.autoClipboardSync}
            onValueChange={(next) => {
              void saveAppSettings({ autoClipboardSync: next }).then(
                setAppSettings,
              );
              log(next ? "auto clipboard on" : "auto clipboard off");
            }}
            trackColor={{
              false: colors.switchTrackOff,
              true: colors.switchTrackOn,
            }}
            thumbColor={colors.switchThumb}
          />
        </View>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.body}>Include images</Text>
            <Text style={styles.muted}>
              Screenshots and copied images (≤2 MiB)
            </Text>
          </View>
          <Switch
            value={appSettings.autoClipboardImages}
            disabled={!appSettings.autoClipboardSync}
            onValueChange={(next) => {
              void saveAppSettings({ autoClipboardImages: next }).then(
                setAppSettings,
              );
              log(next ? "clipboard images on" : "clipboard images off");
            }}
            trackColor={{
              false: colors.switchTrackOff,
              true: colors.switchTrackOn,
            }}
            thumbColor={colors.switchThumb}
          />
        </View>
        <Text style={styles.body}>History retention</Text>
        <Text style={styles.muted}>
          How many unpinned clipboard rows to keep locally. Pins stay.
        </Text>
        <View style={styles.row}>
          {([10, 25, 50] as const satisfies readonly ClipboardHistoryMax[]).map(
            (n) => (
              <Pressable
                key={n}
                style={
                  appSettings.clipboardHistoryMax === n
                    ? styles.btn
                    : styles.btnGhost
                }
                onPress={() => {
                  const max = parseClipboardHistoryMax(n);
                  setClipboardHistoryMax(max);
                  void saveAppSettings({ clipboardHistoryMax: max }).then(
                    setAppSettings,
                  );
                  log(`clipboard history max → ${max}`);
                }}
              >
                <Text
                  style={
                    appSettings.clipboardHistoryMax === n
                      ? styles.btnText
                      : styles.btnTextSm
                  }
                >
                  {n}
                </Text>
              </Pressable>
            ),
          )}
        </View>
        <Text style={styles.muted}>
          Android 10+ blocks background clipboard reads. Use Share → involvex
          Sync, keep the app foreground, Sync Keyboard IME, or Shizuku (below)
          when available. Add the Send clipboard Quick Settings tile for a
          one-tap send to the active device (Android may show a clipboard-access
          toast). Requires a native rebuild after install.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Keyboard</Text>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.body}>Sync Keyboard</Text>
            <Text style={styles.muted}>
              IME {imeActive ? "active" : "inactive"} · enable in Android input
              settings
            </Text>
          </View>
          <Switch
            value={imeReceive}
            onValueChange={(next) => {
              void (async () => {
                await setImeReceiveEnabled(next);
                setImeReceive(next);
                imeReceiveRef.current = next;
                pushKeyboardStatus();
                log(next ? "receive keyboard on" : "receive keyboard off");
              })();
            }}
            trackColor={{
              false: colors.switchTrackOff,
              true: colors.switchTrackOn,
            }}
            thumbColor={colors.switchThumb}
          />
        </View>
        <Pressable
          style={styles.linkBtn}
          onPress={() => void openImeSettings()}
        >
          <Text style={styles.linkText}>Open IME settings</Text>
        </Pressable>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.body}>Receive via accessibility</Text>
            <Text style={styles.muted}>
              {a11yGranted
                ? "Service on — used when IME is not selected"
                : "Needs Accessibility access (opt-in)"}
            </Text>
          </View>
          <Switch
            value={a11yReceive}
            onValueChange={(next) => {
              void (async () => {
                if (next && !(await isA11yServiceGranted())) {
                  log("enable involvex Sync input in Accessibility");
                  await openAccessibilitySettings();
                  const granted = await isA11yServiceGranted();
                  setA11yGranted(granted);
                  a11yGrantedRef.current = granted;
                  pushKeyboardStatus();
                  return;
                }
                await setA11yReceiveEnabled(next);
                setA11yReceive(next);
                a11yReceiveRef.current = next;
                const granted = await isA11yServiceGranted();
                setA11yGranted(granted);
                a11yGrantedRef.current = granted;
                pushKeyboardStatus();
                log(
                  next
                    ? "a11y keyboard receive on"
                    : "a11y keyboard receive off",
                );
              })();
            }}
            trackColor={{
              false: colors.switchTrackOff,
              true: colors.switchTrackOn,
            }}
            thumbColor={colors.switchThumb}
          />
        </View>
        <Pressable
          style={styles.linkBtn}
          onPress={() => {
            void openAccessibilitySettings().then(async () => {
              const granted = await isA11yServiceGranted();
              setA11yGranted(granted);
              a11yGrantedRef.current = granted;
              pushKeyboardStatus();
            });
          }}
        >
          <Text style={styles.linkText}>
            {a11yGranted
              ? "Manage Accessibility access"
              : "Open Accessibility settings"}
          </Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Notifications</Text>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.body}>Notification mirror</Text>
            <Text style={styles.muted}>
              {listenerGranted ? "Access granted" : "Needs Notification access"}
            </Text>
          </View>
          <Switch
            value={mirrorNotifs}
            onValueChange={(next) => {
              void (async () => {
                if (next && !(await isNotifyListenerGranted())) {
                  log("enable Notification access for involvex Sync");
                  await openNotifyListenerSettings();
                  setListenerGranted(await isNotifyListenerGranted());
                  return;
                }
                await setNotifyMirrorEnabled(next);
                setMirrorNotifs(next);
                setListenerGranted(await isNotifyListenerGranted());
                log(
                  next ? "notification mirror on" : "notification mirror off",
                );
              })();
            }}
            trackColor={{
              false: colors.switchTrackOff,
              true: colors.switchTrackOn,
            }}
            thumbColor={colors.switchThumb}
          />
        </View>
        <Pressable
          style={styles.linkBtn}
          onPress={() => {
            void openNotifyListenerSettings().then(async () => {
              setListenerGranted(await isNotifyListenerGranted());
            });
          }}
        >
          <Text style={styles.linkText}>
            {listenerGranted
              ? "Manage Notification access"
              : "Open Notification access"}
          </Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Remote · Termux</Text>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.body}>Allow remote Termux</Text>
            <Text style={styles.muted}>
              Let the PC run bash via InVx Termux
            </Text>
          </View>
          <Switch
            value={appSettings.allowRemoteTermux}
            onValueChange={(next) => {
              void saveAppSettings({ allowRemoteTermux: next }).then(
                setAppSettings,
              );
              log(next ? "remote termux on" : "remote termux off");
            }}
            trackColor={{
              false: colors.switchTrackOff,
              true: colors.switchTrackOn,
            }}
            thumbColor={colors.switchThumb}
          />
        </View>
        <Text style={styles.muted}>
          Required in Termux: set allow-external-apps=true in
          ~/.termux/termux.properties, then restart Termux. For termux-toast /
          termux-open-url install Termux:API (com.involvex.termux_app.api) and
          pkg install termux-api. Test Termux should show real stdout/exit — not
          just “started”.
        </Text>
        <Pressable style={styles.linkBtn} onPress={() => void testTermux()}>
          <Text style={styles.linkText}>Test Termux RUN_COMMAND</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Remote · PC</Text>
        <Text style={styles.muted}>
          PC must enable “Allow remote PowerShell”.
        </Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          multiline
          placeholder="Get-Date"
          placeholderTextColor={colors.placeholder}
          value={pwshCmd}
          onChangeText={setPwshCmd}
          onFocus={scrollOnFocus}
        />
        <Pressable style={styles.btn} onPress={runPwshOnPc}>
          <Text style={styles.btnText}>Run on PC</Text>
        </Pressable>
        <Pressable style={styles.btn} onPress={requestPcScreenshot}>
          <Text style={styles.btnText}>Request PC screenshot (ADB)</Text>
        </Pressable>
        <Text style={styles.muted}>
          PC must enable “Allow phone to request ADB screenshot” and have
          USB/Wi‑Fi debugging. Image returns via clipboard sync (≤2 MiB).
        </Text>
        {cmdOutput ? (
          <Text style={styles.mono} selectable>
            {cmdOutput}
          </Text>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Google Drive</Text>
        <Text style={styles.muted}>
          Use the Web OAuth client. Redirect + token Worker (awesome-github-app
          pattern):
        </Text>
        <Text style={styles.mono} selectable>
          https://involvex-sync-oauth.involvex.workers.dev/oauth
        </Text>
        <Text style={styles.muted}>
          Do not add involvex-sync:// on the Web client. Optional override of
          app.json client ID:
        </Text>
        <TextInput
          style={styles.input}
          placeholder="Web OAuth client ID (optional override)"
          placeholderTextColor={colors.placeholder}
          value={appSettings.driveOAuthClientId}
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={(text) => {
            void saveAppSettings({ driveOAuthClientId: text }).then(
              setAppSettings,
            );
          }}
          onFocus={scrollOnFocus}
        />
        <TextInput
          style={styles.input}
          placeholder="Drive folder ID (optional)"
          placeholderTextColor={colors.placeholder}
          value={appSettings.driveFolderId}
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={(text) => {
            void saveAppSettings({ driveFolderId: text }).then(setAppSettings);
          }}
          onFocus={scrollOnFocus}
        />
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.body}>Drive upload shortcut</Text>
            <Text style={styles.muted}>
              Show Drive actions as preferred on Files tab
            </Text>
          </View>
          <Switch
            value={appSettings.driveUploadEnabled}
            onValueChange={(next) => {
              void saveAppSettings({ driveUploadEnabled: next }).then(
                setAppSettings,
              );
              log(next ? "drive upload on" : "drive upload off");
            }}
            trackColor={{
              false: colors.switchTrackOff,
              true: colors.switchTrackOn,
            }}
            thumbColor={colors.switchThumb}
          />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Notes & secrets</Text>
        <Text style={styles.muted}>
          Synced notes and the vault live on the Files tab. They fan out to
          every connected host when Live.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Background clipboard (Shizuku)</Text>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.body}>Background clipboard (Shizuku)</Text>
            <Text style={styles.muted}>
              {shizukuStatusLabel(shizukuStatus)}
            </Text>
          </View>
          <Switch
            value={appSettings.shizukuClipboardEnabled}
            disabled={!appSettings.autoClipboardSync}
            onValueChange={(next) => {
              void saveAppSettings({ shizukuClipboardEnabled: next }).then(
                setAppSettings,
              );
              log(next ? "shizuku clipboard on" : "shizuku clipboard off");
            }}
            trackColor={{
              false: colors.switchTrackOff,
              true: colors.switchTrackOn,
            }}
            thumbColor={colors.switchThumb}
          />
        </View>
        <Text style={styles.muted}>
          Needs the Shizuku app authorized (re-auth after reboot). OEM battery
          killers may still stop background work. Text-only via Shizuku; images
          still need foreground / IME. Share / IME remain the defaults.
          {!appSettings.autoClipboardSync
            ? " Turn on Auto sync clipboard first."
            : ""}
        </Text>
      </View>

      <View style={styles.card}>
        <Pressable
          style={styles.headerRow}
          onPress={() => setShowActivity((v) => !v)}
        >
          <Text style={styles.h2}>Activity</Text>
          <Text style={styles.chevron}>{showActivity ? "▾" : "▸"}</Text>
        </Pressable>
        {showActivity ? (
          logs.map((line) => (
            <Text key={line} style={styles.mono}>
              {line}
            </Text>
          ))
        ) : logs[0] ? (
          <Text style={styles.mono} numberOfLines={1}>
            {logs[0]}
          </Text>
        ) : (
          <Text style={styles.muted}>No events yet.</Text>
        )}
      </View>
    </KeyboardScreen>
  );
}
