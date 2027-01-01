import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCameraPermissions } from "expo-camera";
import Constants from "expo-constants";
import * as Location from "expo-location";
import { useEffect, useState } from "react";
import { Linking, Pressable, Text, TextInput, View } from "react-native";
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
  canWriteSettings,
  isNotificationPolicyGranted,
  isNotifyListenerGranted,
  openNotificationPolicySettings,
  openNotifyListenerSettings,
  openWriteSettings,
  setMediaControlEnabled,
  setNotifyMirrorEnabled,
  setPhoneControlEnabled,
} from "../../modules/invx-notify/src";
import {
  getPhotoPermissionState,
  requestPhotoPermission,
} from "../../modules/invx-photos/src";
import { requestSmsPermission } from "../../modules/invx-sms/src";
import {
  getCallPermissionState,
  requestCallPermission,
} from "../../modules/invx-calls/src";
import {
  parseClipboardHistoryMax,
  parseRelayFileBytesPerSec,
  RELAY_FILE_RATE_PRESETS,
  saveAppSettings,
  type ClipboardHistoryMax,
} from "../appSettings";
import { setClipboardHistoryMax } from "../clipboardHistory";
import {
  KeyboardScreen,
  useScrollInputOnFocus,
} from "../components/KeyboardScreen";
import { Chip } from "../components/ui/Chip";
import { PillSwitch } from "../components/ui/PillSwitch";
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

type Props = {
  onBack: () => void;
};

export function SettingsScreen({ onBack }: Props) {
  const { colors, preference, setPreference } = useTheme();
  const styles = makeStyles(colors);
  const { onFocus: scrollOnFocus } = useScrollInputOnFocus();
  const [, requestCameraPermission] = useCameraPermissions();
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
  const [policyGranted, setPolicyGranted] = useState(false);
  const [writeSettingsGranted, setWriteSettingsGranted] = useState(false);
  const [callAccessDenied, setCallAccessDenied] = useState(false);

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

  useEffect(() => {
    let cancelled = false;
    void getCallPermissionState().then((perm) => {
      if (!cancelled) {
        setCallAccessDenied(!perm.stateGranted && !perm.logGranted);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [appSettings.callsEnabled]);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      void Promise.all([
        isNotificationPolicyGranted(),
        canWriteSettings(),
      ]).then(([policy, write]) => {
        if (cancelled) return;
        setPolicyGranted(policy);
        setWriteSettingsGranted(write);
      });
    };
    refresh();
    const id = setInterval(refresh, 3000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [appSettings.phoneQuickControlsEnabled]);

  const versionLabel = Constants.expoConfig?.version
    ? `v${Constants.expoConfig.version}`
    : "v0.1.0";

  return (
    <View style={styles.flex}>
      {/* Contextual Top App Bar */}
      <View style={styles.topBar}>
        <View style={styles.topBarLeft}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={styles.iconBtn}
            onPress={onBack}
          >
            <MaterialIcons
              name="arrow-back"
              size={20}
              color={colors.onSurface}
            />
          </Pressable>
          <Text style={styles.topBarTitle}>Settings</Text>
        </View>
        <Text style={styles.monoAccent}>{versionLabel}</Text>
      </View>

      <KeyboardScreen contentContainerStyle={styles.content}>
        {/* Appearance */}
        <View style={styles.card}>
          <View style={{ gap: 2 }}>
            <Text style={styles.h2}>Appearance</Text>
            <Text style={styles.muted}>Theme palette for this device.</Text>
          </View>
          <View style={styles.themeChips}>
            {THEME_OPTIONS.map((opt) => (
              <Chip
                key={opt.id}
                label={opt.label}
                selected={preference === opt.id}
                onPress={() => void setPreference(opt.id)}
              />
            ))}
          </View>
        </View>

        {/* Clipboard & sync */}
        <View style={styles.card}>
          <Text style={styles.h2}>Clipboard &amp; sync</Text>
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Auto sync clipboard</Text>
              <Text style={styles.muted}>
                Push copied text to active peer (foreground / IME / Shizuku)
              </Text>
            </View>
            <PillSwitch
              value={appSettings.autoClipboardSync}
              accessibilityLabel="Auto sync clipboard"
              onValueChange={(next) => {
                void saveAppSettings({ autoClipboardSync: next }).then(
                  setAppSettings,
                );
                log(next ? "auto clipboard on" : "auto clipboard off");
              }}
            />
          </View>

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Include images</Text>
              <Text style={styles.muted}>
                Screenshots and copied images (≤2 MiB)
              </Text>
            </View>
            <PillSwitch
              value={appSettings.autoClipboardImages}
              disabled={!appSettings.autoClipboardSync}
              accessibilityLabel="Include images"
              onValueChange={(next) => {
                void saveAppSettings({ autoClipboardImages: next }).then(
                  setAppSettings,
                );
                log(next ? "clipboard images on" : "clipboard images off");
              }}
            />
          </View>

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Shizuku clipboard</Text>
              <Text style={styles.monoAccent}>
                {shizukuStatusLabel(shizukuStatus)}
              </Text>
            </View>
            <PillSwitch
              value={appSettings.shizukuClipboardEnabled}
              disabled={!appSettings.autoClipboardSync}
              accessibilityLabel="Shizuku clipboard"
              onValueChange={(next) => {
                void saveAppSettings({ shizukuClipboardEnabled: next }).then(
                  setAppSettings,
                );
                log(next ? "shizuku clipboard on" : "shizuku clipboard off");
              }}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.rowBetween}>
            <Text style={styles.body}>History retention</Text>
            <View style={styles.row}>
              {(
                [10, 25, 50] as const satisfies readonly ClipboardHistoryMax[]
              ).map((n) => (
                <Chip
                  key={n}
                  compact
                  label={`${n}`}
                  selected={appSettings.clipboardHistoryMax === n}
                  onPress={() => {
                    const max = parseClipboardHistoryMax(n);
                    setClipboardHistoryMax(max);
                    void saveAppSettings({ clipboardHistoryMax: max }).then(
                      setAppSettings,
                    );
                    log(`clipboard history max → ${max}`);
                  }}
                />
              ))}
            </View>
          </View>

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>LAN only for files</Text>
              <Text style={styles.muted}>
                Keep file and folder transfers on the local network. Clipboard
                images can still use the relay.
              </Text>
            </View>
            <PillSwitch
              value={appSettings.fileLanOnly}
              accessibilityLabel="LAN only for files"
              onValueChange={(next) => {
                void saveAppSettings({ fileLanOnly: next }).then(
                  setAppSettings,
                );
                log(next ? "files LAN only" : "files LAN or relay");
              }}
            />
          </View>
          <View style={{ gap: 8 }}>
            <Text style={styles.body}>Relay file speed</Text>
            <View style={styles.row}>
              {RELAY_FILE_RATE_PRESETS.map((rate) => (
                <Chip
                  key={rate}
                  compact
                  label={rate === 0 ? "Off" : `${Math.round(rate / 1024)}K`}
                  selected={appSettings.relayFileBytesPerSec === rate}
                  onPress={() => {
                    const next = parseRelayFileBytesPerSec(rate);
                    void saveAppSettings({
                      relayFileBytesPerSec: next,
                    }).then(setAppSettings);
                    log(
                      next === 0
                        ? "relay file speed unlimited"
                        : `relay file speed ${Math.round(next / 1024)} KiB/s`,
                    );
                  }}
                />
              ))}
            </View>
          </View>
        </View>

        {/* Android integrations */}
        <View style={styles.card}>
          <Text style={styles.h2}>Android integrations</Text>

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Notification mirroring</Text>
              <Text style={listenerGranted ? styles.monoAccent : styles.mono}>
                {listenerGranted
                  ? "Listener granted"
                  : "Needs Notification access"}
              </Text>
            </View>
            <PillSwitch
              value={mirrorNotifs}
              accessibilityLabel="Notification mirroring"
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

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Media session control</Text>
              <Text style={styles.mono}>
                Share now playing with the PC and accept play / pause / skip
              </Text>
            </View>
            <PillSwitch
              value={appSettings.mediaControlEnabled}
              accessibilityLabel="Media session control"
              onValueChange={(next) => {
                void (async () => {
                  if (next && !(await isNotifyListenerGranted())) {
                    log("enable Notification access for media control");
                    await openNotifyListenerSettings();
                    setListenerGranted(await isNotifyListenerGranted());
                    return;
                  }
                  await setMediaControlEnabled(next);
                  const saved = await saveAppSettings({
                    mediaControlEnabled: next,
                  });
                  setAppSettings(saved);
                  log(next ? "media control on" : "media control off");
                })();
              }}
            />
          </View>

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Phone quick controls</Text>
              <Text style={styles.mono}>
                Let the PC toggle torch, DND, ringer, volume, and brightness
              </Text>
            </View>
            <PillSwitch
              value={appSettings.phoneQuickControlsEnabled}
              accessibilityLabel="Phone quick controls"
              onValueChange={(next) => {
                void (async () => {
                  await setPhoneControlEnabled(next);
                  const saved = await saveAppSettings({
                    phoneQuickControlsEnabled: next,
                  });
                  setAppSettings(saved);
                  log(
                    next
                      ? "phone quick controls on"
                      : "phone quick controls off",
                  );
                })();
              }}
            />
          </View>
          {appSettings.phoneQuickControlsEnabled && !policyGranted ? (
            <Pressable
              style={styles.linkBtn}
              onPress={() => {
                void openNotificationPolicySettings().then(async () => {
                  setPolicyGranted(await isNotificationPolicyGranted());
                });
              }}
            >
              <Text style={styles.linkText}>
                Notification access for DND/ringer
              </Text>
            </Pressable>
          ) : null}
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Share photos with PC</Text>
              <Text style={styles.mono}>
                Let the PC browse this phone camera roll. Needs photo access.
              </Text>
            </View>
            <PillSwitch
              value={appSettings.photosEnabled}
              accessibilityLabel="Share photos with PC"
              onValueChange={(next) => {
                void (async () => {
                  if (next) {
                    const perm = await requestPhotoPermission();
                    if (!perm.granted) {
                      log("photo access denied");
                      return;
                    }
                  }
                  const saved = await saveAppSettings({
                    photosEnabled: next,
                    photoBackupEnabled: next
                      ? appSettings.photoBackupEnabled
                      : false,
                  });
                  setAppSettings(saved);
                  log(next ? "photos on" : "photos off");
                })();
              }}
            />
          </View>
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Photo backup to PC</Text>
              <Text style={styles.mono}>
                Allow the PC to copy new camera-roll photos. Never deletes.
              </Text>
            </View>
            <PillSwitch
              value={appSettings.photoBackupEnabled}
              accessibilityLabel="Photo backup to PC"
              onValueChange={(next) => {
                void (async () => {
                  if (next && !appSettings.photosEnabled) {
                    log("enable Share photos first");
                    return;
                  }
                  if (next) {
                    const perm = await getPhotoPermissionState();
                    if (!perm.granted) {
                      const asked = await requestPhotoPermission();
                      if (!asked.granted) {
                        log("photo access denied");
                        return;
                      }
                    }
                  }
                  const saved = await saveAppSettings({
                    photoBackupEnabled: next,
                  });
                  setAppSettings(saved);
                  log(next ? "photo backup on" : "photo backup off");
                })();
              }}
            />
          </View>
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Share messages with PC</Text>
              <Text style={styles.mono}>
                Let the PC read SMS/MMS threads and send SMS. Chat apps stay on
                notification reply. Needs SMS access.
              </Text>
            </View>
            <PillSwitch
              value={appSettings.messagesEnabled}
              accessibilityLabel="Share messages with PC"
              onValueChange={(next) => {
                void (async () => {
                  if (next) {
                    const perm = await requestSmsPermission();
                    if (!perm.readGranted) {
                      log(
                        "SMS access denied — inbox will use notifications only",
                      );
                    }
                  }
                  const saved = await saveAppSettings({
                    messagesEnabled: next,
                  });
                  setAppSettings(saved);
                  log(next ? "messages on" : "messages off");
                })();
              }}
            />
          </View>
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Share calls with PC</Text>
              <Text style={styles.mono}>
                Let the PC see ringing/active calls, recent CallLog history, and
                dial out. No call audio. Answer/decline needs the default phone
                app, which this Sync client does not take over.
              </Text>
            </View>
            <PillSwitch
              value={appSettings.callsEnabled}
              accessibilityLabel="Share calls with PC"
              onValueChange={(next) => {
                void (async () => {
                  if (next) {
                    const perm = await requestCallPermission();
                    setCallAccessDenied(!perm.stateGranted && !perm.logGranted);
                    if (!perm.stateGranted && !perm.logGranted) {
                      log(
                        "call access denied — enable phone permissions in system settings",
                      );
                    }
                  }
                  const saved = await saveAppSettings({
                    callsEnabled: next,
                  });
                  setAppSettings(saved);
                  log(next ? "calls on" : "calls off");
                })();
              }}
            />
          </View>
          {appSettings.callsEnabled && callAccessDenied ? (
            <Pressable
              style={styles.linkBtn}
              onPress={() => {
                void Linking.openSettings();
              }}
            >
              <Text style={styles.linkText}>
                Open system settings for phone / call log / dial
              </Text>
            </Pressable>
          ) : null}
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Share location with PC</Text>
              <Text style={styles.mono}>
                One-shot current location only. Never tracks continuously.
              </Text>
            </View>
            <PillSwitch
              value={appSettings.allowLocationShare}
              accessibilityLabel="Share location with PC"
              onValueChange={(next) => {
                void (async () => {
                  if (next) {
                    const perm =
                      await Location.requestForegroundPermissionsAsync();
                    if (!perm.granted) {
                      log(
                        "location permission denied — enable location in system settings",
                      );
                      return;
                    }
                  }
                  const saved = await saveAppSettings({
                    allowLocationShare: next,
                  });
                  setAppSettings(saved);
                  log(next ? "location share on" : "location share off");
                })();
              }}
            />
          </View>
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Allow camera capture from PC</Text>
              <Text style={styles.mono}>
                Each PC request asks you to approve a still photo. Document scan
                is not included.
              </Text>
            </View>
            <PillSwitch
              value={appSettings.allowCameraCapture}
              accessibilityLabel="Allow camera capture from PC"
              onValueChange={(next) => {
                void (async () => {
                  if (next) {
                    const perm = await requestCameraPermission();
                    if (!perm?.granted) {
                      log(
                        "camera permission denied — enable camera in system settings",
                      );
                      return;
                    }
                  }
                  const saved = await saveAppSettings({
                    allowCameraCapture: next,
                  });
                  setAppSettings(saved);
                  log(next ? "camera capture on" : "camera capture off");
                })();
              }}
            />
          </View>
          {appSettings.phoneQuickControlsEnabled && !writeSettingsGranted ? (
            <Pressable
              style={styles.linkBtn}
              onPress={() => {
                void openWriteSettings().then(async () => {
                  setWriteSettingsGranted(await canWriteSettings());
                });
              }}
            >
              <Text style={styles.linkText}>
                Modify system settings (brightness)
              </Text>
            </Pressable>
          ) : null}

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Sync Keyboard (IME)</Text>
              <Text style={imeActive ? styles.monoAccent : styles.mono}>
                {imeActive ? "Active input method" : "Inactive input method"}
              </Text>
            </View>
            <PillSwitch
              value={imeReceive}
              accessibilityLabel="Sync Keyboard"
              onValueChange={(next) => {
                void (async () => {
                  await setImeReceiveEnabled(next);
                  setImeReceive(next);
                  imeReceiveRef.current = next;
                  pushKeyboardStatus();
                  log(next ? "receive keyboard on" : "receive keyboard off");
                })();
              }}
            />
          </View>
          <Pressable
            style={styles.linkBtn}
            onPress={() => void openImeSettings()}
          >
            <Text style={styles.linkText}>Open IME settings</Text>
          </Pressable>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Accessibility receive</Text>
              <Text style={a11yGranted ? styles.monoAccent : styles.mono}>
                {a11yGranted
                  ? "Service granted"
                  : "Optional fallback when IME inactive"}
              </Text>
            </View>
            <PillSwitch
              value={a11yReceive}
              accessibilityLabel="Accessibility receive"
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

        {/* Google Drive */}
        <View style={styles.card}>
          <Text style={styles.h2}>Google Drive</Text>
          <Text style={styles.muted}>
            Web OAuth redirect Worker (optional overrides):
          </Text>
          <Text style={styles.mono} selectable>
            https://involvex-sync-oauth.involvex.workers.dev/oauth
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
              void saveAppSettings({ driveFolderId: text }).then(
                setAppSettings,
              );
            }}
            onFocus={scrollOnFocus}
          />
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Drive upload shortcut</Text>
              <Text style={styles.muted}>
                Highlight Drive actions on the Files tab
              </Text>
            </View>
            <PillSwitch
              value={appSettings.driveUploadEnabled}
              accessibilityLabel="Drive upload shortcut"
              onValueChange={(next) => {
                void saveAppSettings({ driveUploadEnabled: next }).then(
                  setAppSettings,
                );
                log(next ? "drive upload on" : "drive upload off");
              }}
            />
          </View>
        </View>

        {/* Diagnostics */}
        <View style={styles.card}>
          <View style={styles.settingRow}>
            <Text style={styles.body}>Show activity logs</Text>
            <PillSwitch
              value={showActivity}
              accessibilityLabel="Show activity logs"
              onValueChange={setShowActivity}
            />
          </View>
          {showActivity ? (
            <View style={styles.codeBlock}>
              {logs.length === 0 ? (
                <Text style={styles.muted}>No events yet.</Text>
              ) : (
                logs.map((line) => (
                  <Text key={line} style={styles.mono}>
                    {line}
                  </Text>
                ))
              )}
            </View>
          ) : null}
          <Pressable style={styles.btnGhost} onPress={() => void testTermux()}>
            <Text style={styles.btnGhostText}>Test Termux bridge</Text>
          </Pressable>
        </View>
      </KeyboardScreen>
    </View>
  );
}
