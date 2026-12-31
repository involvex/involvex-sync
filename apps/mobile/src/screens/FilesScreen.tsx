import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import type { SecretKind } from "@involvex/protocol";
import { saveAppSettings } from "../appSettings";
import {
  KeyboardScreen,
  useScrollInputOnFocus,
} from "../components/KeyboardScreen";
import { PillSwitch } from "../components/ui/PillSwitch";
import {
  clearDriveTokens,
  connectGoogleDrive,
  downloadDriveFile,
  ensureDriveAccessToken,
  listDriveFiles,
  loadDriveTokens,
  resolveDriveClientId,
  uploadLocalFile,
  type DriveFileMeta,
  type DriveTokens,
} from "../drive";
import {
  scheduleSecretClipboardClear,
  SECRET_CLIPBOARD_CLEAR_MS,
} from "../secretsStore";
import { useSession } from "../sessionContext";
import { useTheme } from "../themeContext";
import { makeStyles } from "../ui/styles";

const SECRET_KINDS: SecretKind[] = ["api_key", "password", "token", "text"];

type Props = {
  onOpenSettings: () => void;
};

export function FilesScreen({ onOpenSettings }: Props) {
  const { colors } = useTheme();
  const styles = makeStyles(colors);
  const { onFocus: scrollOnFocus } = useScrollInputOnFocus();
  const {
    appSettings,
    setAppSettings,
    pickIncomingFolder,
    clearIncomingFolder,
    pickAndSendFile,
    pendingFiles,
    sendPendingFiles,
    transferProgress,
    abortTransfer,
    folderSyncStatus,
    folderSyncPeerTwoWay,
    pickFolderSyncFolder,
    clearFolderSyncFolder,
    setFolderSyncFromIncoming,
    scanFolderSyncNow,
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
    connected,
    log,
  } = useSession();

  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | undefined>();
  const [secretLabel, setSecretLabel] = useState("");
  const [secretValue, setSecretValue] = useState("");
  const [secretKind, setSecretKind] = useState<SecretKind>("api_key");
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!vaultUnlocked) setRevealed({});
  }, [vaultUnlocked]);
  const [driveTokens, setDriveTokens] = useState<DriveTokens | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFileMeta[]>([]);
  const [driveBusy, setDriveBusy] = useState(false);

  const refreshDriveSession = useCallback(async () => {
    const tokens = await loadDriveTokens();
    setDriveTokens(tokens);
  }, []);

  useEffect(() => {
    void refreshDriveSession();
  }, [refreshDriveSession]);

  const requireDriveToken = async (): Promise<string> => {
    const token = await ensureDriveAccessToken(appSettings.driveOAuthClientId);
    if (!token) {
      throw new Error("Connect Google Drive in Settings first");
    }
    return token;
  };

  const onConnectDrive = async () => {
    try {
      setDriveBusy(true);
      const tokens = await connectGoogleDrive(appSettings.driveOAuthClientId);
      setDriveTokens(tokens);
      log(`drive connected ${tokens.email ?? ""}`.trim());
      Alert.alert(
        "Google Drive",
        `Connected${tokens.email ? ` as ${tokens.email}` : ""}`,
      );
    } catch (e) {
      Alert.alert("Google Drive", String(e));
    } finally {
      setDriveBusy(false);
    }
  };

  const onDisconnectDrive = async () => {
    await clearDriveTokens();
    setDriveTokens(null);
    setDriveFiles([]);
    log("drive disconnected");
  };

  const onUploadToDrive = async () => {
    try {
      setDriveBusy(true);
      const token = await requireDriveToken();
      const picked = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const asset = picked.assets[0];
      const meta = await uploadLocalFile(token, {
        uri: asset.uri,
        name: asset.name || "upload.bin",
        mimeType: asset.mimeType || "application/octet-stream",
        parentId: appSettings.driveFolderId,
      });
      log(`drive upload ${meta.name || asset.name} (${meta.id})`);
      Alert.alert("Google Drive", `Uploaded ${asset.name}`);
      void onListDrive();
    } catch (e) {
      Alert.alert("Google Drive", String(e));
    } finally {
      setDriveBusy(false);
    }
  };

  const onListDrive = async () => {
    try {
      setDriveBusy(true);
      const token = await requireDriveToken();
      const files = await listDriveFiles(token, appSettings.driveFolderId);
      setDriveFiles(files);
      log(`drive list ${files.length} file(s)`);
      if (files.length === 0) {
        Alert.alert(
          "Google Drive",
          appSettings.driveFolderId.trim()
            ? "No files in that folder (or none this app can see with drive.file scope)."
            : "No files visible yet. With drive.file scope you only see files this app uploaded or opened — try Upload first.",
        );
      }
    } catch (e) {
      Alert.alert("Google Drive", String(e));
    } finally {
      setDriveBusy(false);
    }
  };

  const onDownloadDriveFile = async (file: DriveFileMeta) => {
    try {
      setDriveBusy(true);
      const token = await requireDriveToken();
      const cacheRoot = FileSystem.cacheDirectory;
      if (!cacheRoot) throw new Error("no cache directory");
      const dest = `${cacheRoot}drive-${file.id}-${file.name}`;
      const localUri = await downloadDriveFile(token, file.id, dest);
      const folderUri = appSettings.incomingFilesUri;
      if (folderUri) {
        const created = await FileSystem.StorageAccessFramework.createFileAsync(
          folderUri,
          file.name,
          file.mimeType || "application/octet-stream",
        );
        const b64 = await FileSystem.readAsStringAsync(localUri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        await FileSystem.StorageAccessFramework.writeAsStringAsync(
          created,
          b64,
          { encoding: FileSystem.EncodingType.Base64 },
        );
        log(`drive download → SAF ${file.name}`);
        Alert.alert("Google Drive", `Saved ${file.name} to save folder`);
      } else {
        log(`drive download → cache ${file.name}`);
        Alert.alert(
          "Google Drive",
          `Downloaded to cache. Pick a save folder to keep files.`,
        );
      }
    } catch (e) {
      Alert.alert("Google Drive", String(e));
    } finally {
      setDriveBusy(false);
    }
  };

  const onSaveNote = async () => {
    if (!noteTitle.trim() && !noteBody.trim()) return;
    await saveNote({
      id: editingNoteId,
      title: noteTitle.trim() || "Untitled",
      body: noteBody,
    });
    setNoteTitle("");
    setNoteBody("");
    setEditingNoteId(undefined);
  };

  const onSaveSecret = async () => {
    if (!secretLabel.trim() || !secretValue.trim()) return;
    try {
      await saveSecret({
        label: secretLabel.trim(),
        kind: secretKind,
        value: secretValue,
      });
      setSecretLabel("");
      setSecretValue("");
    } catch (e) {
      Alert.alert("Secrets", String(e));
    }
  };

  return (
    <View style={styles.flex}>
      <View style={styles.topBar}>
        <View style={styles.topBarTitleWrap}>
          <Text style={styles.topBarTitle}>Files &amp; Vault</Text>
          <Text style={styles.monoSoft}>
            {connected ? "Connected · Sync ready" : "Offline · Queue enabled"}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          style={styles.iconBtn}
          onPress={onOpenSettings}
        >
          <MaterialIcons name="settings" size={20} color={colors.onSurface} />
        </Pressable>
      </View>
      <KeyboardScreen contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.h2}>Files</Text>
          <Text style={styles.muted}>
            {appSettings.incomingFilesUri
              ? `Saves to ${appSettings.incomingFilesLabel || "picked folder"}`
              : "No folder picked — files land in private app storage."}
          </Text>
          <Pressable
            style={styles.btn}
            onPress={() => void pickIncomingFolder()}
          >
            <Text style={styles.btnText}>
              {appSettings.incomingFilesUri
                ? "Change save folder"
                : "Pick save folder (SD / Files)"}
            </Text>
          </Pressable>
          {appSettings.incomingFilesUri ? (
            <Pressable
              style={styles.linkBtn}
              onPress={() => void clearIncomingFolder()}
            >
              <Text style={styles.linkText}>Clear save folder</Text>
            </Pressable>
          ) : null}
          <Pressable
            style={styles.btnGhost}
            onPress={() => void pickAndSendFile()}
          >
            <Text style={styles.btnGhostText}>Send file to PC</Text>
          </Pressable>
          {transferProgress ? (
            <View style={styles.settingRow}>
              <View style={styles.settingCopy}>
                <Text style={styles.body}>
                  {transferProgress.direction === "out"
                    ? "Sending"
                    : "Receiving"}{" "}
                  {transferProgress.name}
                </Text>
                <Text style={styles.muted}>{transferProgress.percent}%</Text>
              </View>
              <Pressable
                style={styles.linkBtn}
                onPress={() => abortTransfer(transferProgress.transferId)}
              >
                <Text style={styles.linkText}>Cancel</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.h2}>Folder sync → PC</Text>
          <Text style={styles.muted}>
            Opt-in: watch a folder while Sync is Live. Root files only (no
            subfolders). Continues in the background while the keepalive
            notification is up — OEM battery killers may still pause it. Soft
            cap 100 MiB. PC saves into its incoming folder.
          </Text>
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Enable folder sync</Text>
              <Text style={styles.muted}>
                {appSettings.folderSyncUri
                  ? `Watching ${appSettings.folderSyncLabel || "picked folder"}`
                  : "Pick a watch folder first"}
              </Text>
            </View>
            <PillSwitch
              value={appSettings.folderSyncEnabled}
              disabled={!appSettings.folderSyncUri.trim()}
              accessibilityLabel="Enable folder sync"
              onValueChange={(next) => {
                void saveAppSettings({ folderSyncEnabled: next }).then(
                  setAppSettings,
                );
                log(next ? "folder sync on" : "folder sync off");
              }}
            />
          </View>
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Two-way folder sync</Text>
              <Text style={styles.muted}>
                Only active when the PC also opts in. Changes on both sides keep
                the original plus a conflict copy; deletions are never synced;
                two-way bytes stay on LAN.
              </Text>
            </View>
            <PillSwitch
              value={appSettings.folderSyncTwoWayEnabled}
              disabled={
                !appSettings.folderSyncEnabled ||
                !appSettings.folderSyncUri.trim()
              }
              accessibilityLabel="Enable two-way folder sync"
              onValueChange={(next) => {
                void saveAppSettings({
                  folderSyncTwoWayEnabled: next,
                }).then(setAppSettings);
                log(
                  next ? "folder sync two-way on" : "folder sync two-way off",
                );
              }}
            />
          </View>
          <Pressable
            style={styles.btn}
            onPress={() => void pickFolderSyncFolder()}
          >
            <Text style={styles.btnText}>
              {appSettings.folderSyncUri
                ? "Change watch folder"
                : "Pick watch folder"}
            </Text>
          </Pressable>
          {appSettings.incomingFilesUri ? (
            <Pressable
              style={styles.linkBtn}
              onPress={() => void setFolderSyncFromIncoming()}
            >
              <Text style={styles.linkText}>
                Use save folder as watch folder
              </Text>
            </Pressable>
          ) : null}
          {appSettings.folderSyncUri ? (
            <Pressable
              style={styles.linkBtn}
              onPress={() => void clearFolderSyncFolder()}
            >
              <Text style={styles.linkText}>Clear watch folder</Text>
            </Pressable>
          ) : null}
          <Pressable
            style={styles.btnGhost}
            disabled={!appSettings.folderSyncUri.trim()}
            onPress={() => void scanFolderSyncNow()}
          >
            <Text style={styles.btnGhostText}>Scan now</Text>
          </Pressable>
          <Text style={styles.muted}>
            Status: {folderSyncStatus}
            {!connected ? " · not Live" : ""}
          </Text>
          <Text style={styles.muted}>
            PC two-way:{" "}
            {folderSyncPeerTwoWay == null
              ? "not reported"
              : folderSyncPeerTwoWay
                ? "on"
                : "off"}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.h2}>Google Drive</Text>
          <Text style={styles.muted}>
            {driveTokens
              ? `Signed in${driveTokens.email ? ` as ${driveTokens.email}` : ""}`
              : resolveDriveClientId(appSettings.driveOAuthClientId)
                ? "Not connected — tap Connect Google Drive."
                : "Not connected — set OAuth client ID in Settings."}
          </Text>
          {driveTokens ? (
            <>
              <Pressable
                style={styles.btn}
                disabled={driveBusy}
                onPress={() => void onUploadToDrive()}
              >
                <Text style={styles.btnText}>Upload file to Drive</Text>
              </Pressable>
              <Pressable
                style={styles.btnGhost}
                disabled={driveBusy}
                onPress={() => void onListDrive()}
              >
                <Text style={styles.btnGhostText}>List folder</Text>
              </Pressable>
              <Pressable
                style={styles.linkBtn}
                onPress={() => void onDisconnectDrive()}
              >
                <Text style={styles.linkText}>Disconnect Google</Text>
              </Pressable>
              {driveFiles.map((f) => (
                <View key={f.id} style={{ marginTop: 8, gap: 4 }}>
                  <Text style={styles.mono}>{f.name}</Text>
                  <Pressable onPress={() => void onDownloadDriveFile(f)}>
                    <Text style={styles.linkText}>Download</Text>
                  </Pressable>
                </View>
              ))}
            </>
          ) : (
            <Pressable
              style={styles.btn}
              disabled={
                driveBusy ||
                !resolveDriveClientId(appSettings.driveOAuthClientId)
              }
              onPress={() => void onConnectDrive()}
            >
              <Text style={styles.btnText}>Connect Google Drive</Text>
            </Pressable>
          )}
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Prefer Drive uploads</Text>
              <Text style={styles.muted}>
                Highlight Drive actions on this tab (manual upload still
                required)
              </Text>
            </View>
            <PillSwitch
              value={appSettings.driveUploadEnabled}
              accessibilityLabel="Prefer Drive uploads"
              onValueChange={(next) => {
                void saveAppSettings({ driveUploadEnabled: next }).then(
                  setAppSettings,
                );
              }}
            />
          </View>
        </View>

        {pendingFiles.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.h2}>Pending share</Text>
            {pendingFiles.map((f) => (
              <Text key={f.uri} style={styles.mono}>
                {f.name} ({f.mimeType})
              </Text>
            ))}
            <Pressable
              style={styles.btn}
              onPress={() => void sendPendingFiles()}
            >
              <Text style={styles.btnText}>Send when connected</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.h2}>Notes</Text>
          <Text style={styles.muted}>
            Quick notes sync to your PC when connected
            {connected ? "." : " (offline — will queue)."}
          </Text>
          <TextInput
            style={styles.input}
            placeholder="Title"
            placeholderTextColor={colors.placeholder}
            value={noteTitle}
            onChangeText={setNoteTitle}
            onFocus={scrollOnFocus}
          />
          <TextInput
            style={[styles.input, { minHeight: 72, textAlignVertical: "top" }]}
            placeholder="Note"
            placeholderTextColor={colors.placeholder}
            value={noteBody}
            onChangeText={setNoteBody}
            multiline
            onFocus={scrollOnFocus}
          />
          <Pressable style={styles.btn} onPress={() => void onSaveNote()}>
            <Text style={styles.btnText}>
              {editingNoteId ? "Update note" : "Save note"}
            </Text>
          </Pressable>
          {editingNoteId ? (
            <Pressable
              style={styles.linkBtn}
              onPress={() => {
                setEditingNoteId(undefined);
                setNoteTitle("");
                setNoteBody("");
              }}
            >
              <Text style={styles.linkText}>Cancel edit</Text>
            </Pressable>
          ) : null}
          {notes.map((n) => (
            <View key={n.id} style={{ marginTop: 10, gap: 4 }}>
              <Text style={styles.mono}>{n.title}</Text>
              <Text style={styles.muted} numberOfLines={3}>
                {n.body || "(empty)"}
              </Text>
              <View style={{ flexDirection: "row", gap: 12 }}>
                <Pressable
                  onPress={() => {
                    setEditingNoteId(n.id);
                    setNoteTitle(n.title);
                    setNoteBody(n.body);
                  }}
                >
                  <Text style={styles.linkText}>Edit</Text>
                </Pressable>
                <Pressable onPress={() => void removeNote(n.id)}>
                  <Text style={styles.linkText}>Delete</Text>
                </Pressable>
              </View>
            </View>
          ))}
          {notes.length === 0 ? (
            <Text style={styles.muted}>No notes yet.</Text>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.h2}>Secrets</Text>
          <Text style={styles.muted}>
            API keys and passwords — encrypted at rest, biometric unlock, syncs
            ciphertext to PC.
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {vaultUnlocked ? (
              <Pressable style={styles.btnGhost} onPress={lockSecrets}>
                <Text style={styles.btnGhostText}>Lock</Text>
              </Pressable>
            ) : (
              <Pressable
                style={styles.btn}
                onPress={() => void unlockSecrets()}
              >
                <Text style={styles.btnText}>Unlock</Text>
              </Pressable>
            )}
            <Pressable
              style={styles.btnGhost}
              onPress={() => void enableSecretsVault()}
            >
              <Text style={styles.btnGhostText}>Enable vault</Text>
            </Pressable>
          </View>

          {vaultUnlocked ? (
            <>
              <TextInput
                style={styles.input}
                placeholder="Label (e.g. OpenAI)"
                placeholderTextColor={colors.placeholder}
                value={secretLabel}
                onChangeText={setSecretLabel}
                onFocus={scrollOnFocus}
              />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {SECRET_KINDS.map((k) => (
                  <Pressable
                    key={k}
                    style={secretKind === k ? styles.btn : styles.btnGhost}
                    onPress={() => setSecretKind(k)}
                  >
                    <Text
                      style={
                        secretKind === k ? styles.btnText : styles.btnGhostText
                      }
                    >
                      {k}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                style={styles.input}
                placeholder="Secret value"
                placeholderTextColor={colors.placeholder}
                value={secretValue}
                onChangeText={setSecretValue}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                onFocus={scrollOnFocus}
              />
              <Pressable style={styles.btn} onPress={() => void onSaveSecret()}>
                <Text style={styles.btnText}>Save secret</Text>
              </Pressable>
            </>
          ) : (
            <Text style={styles.muted}>
              Unlock to add or reveal secret values. Labels stay visible.
            </Text>
          )}

          {secrets.map((s) => (
            <View key={s.id} style={{ marginTop: 10, gap: 4 }}>
              <Text style={styles.mono}>
                {s.label} · {s.kind}
              </Text>
              {revealed[s.id] ? (
                <Text style={styles.muted} selectable>
                  {revealed[s.id]}
                </Text>
              ) : (
                <Text style={styles.muted}>••••••••</Text>
              )}
              <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
                <Pressable
                  onPress={() => {
                    void (async () => {
                      try {
                        const value = await revealSecret(s);
                        setRevealed((prev) => ({ ...prev, [s.id]: value }));
                      } catch (e) {
                        Alert.alert("Secrets", String(e));
                      }
                    })();
                  }}
                >
                  <Text style={styles.linkText}>Reveal</Text>
                </Pressable>
                {revealed[s.id] ? (
                  <Pressable
                    onPress={() => {
                      const value = revealed[s.id];
                      if (!value) return;
                      void (async () => {
                        await Clipboard.setStringAsync(value);
                        scheduleSecretClipboardClear(value, {
                          read: () => Clipboard.getStringAsync(),
                          write: async (next) => {
                            await Clipboard.setStringAsync(next);
                          },
                        });
                        Alert.alert(
                          "Copied",
                          `Clipboard clears in ${SECRET_CLIPBOARD_CLEAR_MS / 1000}s if unchanged.`,
                        );
                      })();
                    }}
                  >
                    <Text style={styles.linkText}>Copy</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => {
                    setRevealed((prev) => {
                      const next = { ...prev };
                      delete next[s.id];
                      return next;
                    });
                    void removeSecret(s.id);
                  }}
                >
                  <Text style={styles.linkText}>Delete</Text>
                </Pressable>
              </View>
            </View>
          ))}
          {secrets.length === 0 ? (
            <Text style={styles.muted}>No secrets yet.</Text>
          ) : null}
        </View>
      </KeyboardScreen>
    </View>
  );
}
