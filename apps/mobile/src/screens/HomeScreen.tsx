import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as Clipboard from "expo-clipboard";
import * as FileSystem from "expo-file-system/legacy";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  addScreenStreamStatusListener,
  addScreenStreamStoppedListener,
  getScreenStreamStatus,
  isScreenStreamAvailable,
  setScreenStreamImageSettings,
  startScreenStream,
  stopScreenStream,
  type ScreenStreamStatus,
} from "../../modules/invx-screenstream/src";
import {
  filterClipboardHistory,
  sortClipboardHistory,
  type ClipboardHistoryEntry,
} from "../clipboardHistory";
import { ActionTile } from "../components/ui/ActionTile";
import { Chip } from "../components/ui/Chip";
import { Snackbar } from "../components/ui/Snackbar";
import {
  parsePeerColor,
  PEER_COLOR_HEX,
  peerDisplayName,
} from "../peerDisplay";
import { useSession } from "../sessionContext";
import { useTheme } from "../themeContext";
import { makeStyles } from "../ui/styles";

type Props = {
  onOpenSettings: () => void;
};

type RecentFilter = "all" | "link" | "clip";

function isHttpLink(text: string): boolean {
  return /^https?:\/\/\S+$/i.test(text.trim());
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function HomeScreen({ onOpenSettings }: Props) {
  const { colors } = useTheme();
  const styles = makeStyles(colors);
  const {
    status,
    peer,
    peers,
    isPeerOpen,
    peerPath,
    onUsePeer,
    identity,
    fp,
    connected,
    history,
    sendClipboardLink,
    sendQuickText,
    pickAndSendFile,
    requestPcScreenshot,
    resendHistory,
    removeHistory,
    clearHistory,
    toggleHistoryPin,
    announceScreenStream,
    log,
  } = useSession();

  const [quickInput, setQuickInput] = useState("");
  const [recentFilter, setRecentFilter] = useState<RecentFilter>("all");
  const [historyQuery, setHistoryQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [streamBusy, setStreamBusy] = useState(false);
  const [streamExpanded, setStreamExpanded] = useState(false);
  const [stream, setStream] = useState<ScreenStreamStatus | null>(null);
  const [maxEdge, setMaxEdge] = useState("1280");
  const [jpegQuality, setJpegQuality] = useState("60");
  const [fps, setFps] = useState("10");
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 2000);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const visibleHistory = useMemo(() => {
    const base = sortClipboardHistory(
      filterClipboardHistory(history, historyQuery),
    );
    if (recentFilter === "all") return base;
    return base.filter((entry) => {
      const link = entry.kind !== "image" && isHttpLink(entry.text);
      return recentFilter === "link" ? link : !link;
    });
  }, [history, historyQuery, recentFilter]);

  const announceRef = useRef(announceScreenStream);
  announceRef.current = announceScreenStream;
  const logRef = useRef(log);
  logRef.current = log;
  const lastAnnounceKey = useRef("");

  useEffect(() => {
    if (!isScreenStreamAvailable()) return;
    void getScreenStreamStatus().then((s) => {
      if (s) {
        setStream(s);
        setMaxEdge(String(s.maxEdge));
        setJpegQuality(String(s.jpegQuality));
        setFps(String(s.fps));
      }
    });
    const subStatus = addScreenStreamStatusListener((s) => {
      setStream(s);
      setStreamBusy(false);
      setMaxEdge(String(s.maxEdge));
      setJpegQuality(String(s.jpegQuality));
      setFps(String(s.fps));
      if (!s.listening) return;
      const key = `${s.port}|${s.urls.join(",")}|${s.accessToken}`;
      if (key === lastAnnounceKey.current) return;
      lastAnnounceKey.current = key;
      announceRef.current({
        listening: true,
        port: s.port,
        urls: s.urls,
        accessToken: s.accessToken || undefined,
      });
    });
    const subStopped = addScreenStreamStoppedListener((payload) => {
      setStreamBusy(false);
      lastAnnounceKey.current = "";
      setStream((prev) =>
        prev ? { ...prev, listening: false, capturing: false, urls: [] } : prev,
      );
      announceRef.current({
        listening: false,
        port: 17393,
        urls: [],
      });
      if (payload.reason === "consent_denied") {
        logRef.current("screen stream: consent denied");
      } else {
        logRef.current(`screen stream stopped (${payload.reason})`);
      }
    });
    return () => {
      subStatus.remove();
      subStopped.remove();
    };
  }, []);

  async function onPasteQuick(): Promise<void> {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text.trim()) {
        showToast("Clipboard is empty");
        return;
      }
      setQuickInput(text);
      showToast("Pasted from clipboard");
    } catch (e) {
      log(`paste failed: ${String(e)}`);
      showToast("Paste failed");
    }
  }

  async function onSendQuick(): Promise<void> {
    const trimmed = quickInput.trim();
    if (!trimmed) {
      showToast("Enter a link or snippet first");
      return;
    }
    try {
      const result = await sendQuickText(trimmed);
      setQuickInput("");
      if (result === "link") showToast(`Sent link → ${peer?.name ?? "peer"}`);
      else if (result === "clipboard")
        showToast(`Sent text → ${peer?.name ?? "peer"}`);
      else if (result === "queued") showToast("Queued until peer reconnects");
    } catch (e) {
      log(`quick send failed: ${String(e)}`);
      Alert.alert("Send", String(e));
    }
  }

  async function copyHistoryEntry(entry: ClipboardHistoryEntry): Promise<void> {
    try {
      if (entry.kind === "image" && entry.imageUri) {
        const b64 = await FileSystem.readAsStringAsync(entry.imageUri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        await Clipboard.setImageAsync(b64);
        log("copied image from history");
        showToast("Copied image");
        return;
      }
      await Clipboard.setStringAsync(entry.text);
      log("copied from history");
      showToast("Copied to clipboard");
    } catch (e) {
      log(`copy history failed: ${String(e)}`);
      Alert.alert("Clipboard", "Copy failed.");
    }
  }

  async function onStartStream(): Promise<void> {
    if (!isScreenStreamAvailable()) {
      Alert.alert(
        "Screen stream",
        "Native screen stream module missing — rebuild the Android app.",
      );
      return;
    }
    setStreamBusy(true);
    setStreamExpanded(true);
    try {
      await startScreenStream({
        maxEdge: Number(maxEdge) || 1280,
        jpegQuality: Number(jpegQuality) || 60,
        fps: Number(fps) || 10,
        pinEnabled: true,
      });
      log("screen stream: waiting for consent…");
    } catch (e) {
      log(`screen stream start: ${String(e)}`);
      Alert.alert("Screen stream", String(e));
      setStreamBusy(false);
    }
  }

  async function onStopStream(): Promise<void> {
    setStreamBusy(true);
    try {
      await stopScreenStream();
      announceScreenStream({
        listening: false,
        port: stream?.port ?? 17393,
        urls: [],
      });
      setStream((prev) =>
        prev ? { ...prev, listening: false, capturing: false, urls: [] } : prev,
      );
      log("screen stream stop requested");
      showToast("Stream stopped");
    } catch (e) {
      log(`screen stream stop: ${String(e)}`);
    } finally {
      setStreamBusy(false);
    }
  }

  async function onApplyImageSettings(): Promise<void> {
    try {
      const next = await setScreenStreamImageSettings({
        maxEdge: Number(maxEdge) || 1280,
        jpegQuality: Number(jpegQuality) || 60,
        fps: Number(fps) || 10,
      });
      if (next) setStream(next);
      log("screen stream image settings updated");
    } catch (e) {
      log(`screen stream settings: ${String(e)}`);
    }
  }

  async function copyUrl(url: string): Promise<void> {
    try {
      await Clipboard.setStringAsync(url);
      log(`copied ${url}`);
      showToast("Copied stream URL");
    } catch (e) {
      log(`copy url failed: ${String(e)}`);
    }
  }

  const activePath = peer ? peerPath(peer.deviceId) : null;
  const streaming = Boolean(stream?.listening);
  const statusStripLabel =
    activePath === "lan"
      ? "LAN · X25519"
      : activePath === "relay"
        ? "Relay · X25519"
        : connected
          ? `${status} · X25519`
          : peers.length > 0
            ? "Offline · X25519"
            : "Unpaired · Ready";

  return (
    <View style={styles.flex}>
      {/* Material 3 Top App Bar */}
      <View style={styles.topBar}>
        <View style={styles.topBarTitleWrap}>
          <View style={styles.topBarBrandRow}>
            <MaterialIcons name="sync-lock" size={22} color={colors.primary} />
            <Text style={styles.topBarTitle}>involvex-sync</Text>
          </View>
          <View style={styles.statusStripRow}>
            <MaterialIcons
              name="verified-user"
              size={14}
              color={
                activePath === "relay"
                  ? colors.secondary
                  : connected
                    ? colors.primary
                    : colors.onSurfaceVariant
              }
            />
            <Text
              style={[
                styles.statusStripText,
                activePath === "relay" && styles.statusStripWarn,
                !connected && { color: colors.onSurfaceVariant },
              ]}
              numberOfLines={1}
            >
              {statusStripLabel}
            </Text>
          </View>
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

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Horizontal Peer Strip */}
        <View style={{ gap: 8 }}>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Active peer</Text>
            <Text style={styles.mono}>
              {identity ? `fp ${fp.slice(0, 8)}` : "Loading…"}
            </Text>
          </View>
          {peers.length === 0 ? (
            <Text style={styles.muted}>
              No peers paired yet — open Connection to scan your PC QR.
            </Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.peerStrip}
            >
              {peers.map((p) => {
                const selected = p.deviceId === peer?.deviceId;
                const pPath = peerPath(p.deviceId);
                const open = isPeerOpen(p.deviceId);
                const suffix = open
                  ? pPath === "relay"
                    ? " · Relay"
                    : " · LAN"
                  : "";
                return (
                  <Chip
                    key={p.deviceId}
                    selected={selected}
                    bordered={!selected}
                    icon={
                      p.deviceType === "desktop"
                        ? "desktop-windows"
                        : "smartphone"
                    }
                    iconColor={(() => {
                      const chip = parsePeerColor(p.color);
                      if (chip) return PEER_COLOR_HEX[chip];
                      return pPath === "relay"
                        ? colors.secondary
                        : colors.onSurface;
                    })()}
                    label={`${peerDisplayName(p)}${suffix}`}
                    onPress={() => {
                      onUsePeer(p.deviceId);
                      showToast(`Active peer: ${peerDisplayName(p)}`);
                    }}
                  />
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* Quick-Send Composer Card */}
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.h2}>Quick send</Text>
            <Text style={styles.monoAccent}>
              {peer ? `→ ${peerDisplayName(peer)}` : "No peer"}
            </Text>
          </View>
          <TextInput
            style={[styles.input, styles.multiline]}
            multiline
            placeholder={
              peer
                ? `Paste a link or snippet to send to ${peerDisplayName(peer)}…`
                : "Paste a link or snippet…"
            }
            placeholderTextColor={colors.placeholder}
            value={quickInput}
            onChangeText={setQuickInput}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <View style={styles.rowBetween}>
            <Pressable
              style={styles.btnGhost}
              onPress={() => void onPasteQuick()}
            >
              <Text style={styles.btnGhostText}>Paste</Text>
            </Pressable>
            <Pressable style={styles.btn} onPress={() => void onSendQuick()}>
              <MaterialIcons name="send" size={18} color={colors.onPrimary} />
              <Text style={styles.btnText}>Send link</Text>
            </Pressable>
          </View>
        </View>

        {/* 2x2 Quick Actions Grid */}
        <View style={{ gap: 12 }}>
          <Text style={styles.sectionHeading}>Quick actions</Text>
          <View style={styles.grid2}>
            <ActionTile
              icon="content-paste-go"
              tag="OS"
              title="Push clipboard"
              subtitle="Send current text"
              onPress={() => {
                void sendClipboardLink().then(() =>
                  showToast("Pushed clipboard"),
                );
              }}
            />
            <ActionTile
              icon="upload-file"
              tag="SAF"
              title="Send file"
              subtitle="Pick from storage"
              onPress={() => void pickAndSendFile()}
            />
          </View>
          <View style={styles.grid2}>
            <ActionTile
              icon="cast"
              tag=":17393"
              title={streaming ? "Stop stream" : "Stream screen"}
              subtitle={streaming ? "LAN stream active" : "LAN MJPEG host"}
              active={streaming}
              disabled={streamBusy}
              onPress={() => {
                if (streaming) void onStopStream();
                else void onStartStream();
              }}
            />
            <ActionTile
              icon="screenshot"
              iconColor={colors.secondary}
              tag="ADB"
              title="PC screenshot"
              subtitle="Request capture"
              onPress={() => {
                requestPcScreenshot();
                showToast("Screenshot requested");
              }}
            />
          </View>
        </View>

        {/* Screen Stream Details (shown while active or toggled) */}
        {streaming || streamExpanded ? (
          <View style={styles.card}>
            <Pressable
              style={styles.headerRow}
              onPress={() => setStreamExpanded((v) => !v)}
            >
              <Text style={styles.h2}>LAN screen stream</Text>
              <MaterialIcons
                name={streamExpanded ? "expand-less" : "expand-more"}
                size={20}
                color={colors.onSurfaceVariant}
              />
            </Pressable>
            {streaming ? (
              <>
                <View style={styles.rowBetween}>
                  <Text style={styles.label}>PIN (shown only here)</Text>
                  <Text style={styles.monoAccent}>{stream?.pin || "—"}</Text>
                </View>
                {(stream?.urls ?? []).map((url) => (
                  <View key={url} style={styles.historyRow}>
                    <Text style={[styles.mono, { flex: 1 }]} numberOfLines={2}>
                      {url}
                    </Text>
                    <Pressable
                      style={styles.btnGhostSm}
                      onPress={() => void copyUrl(url)}
                    >
                      <Text style={styles.btnTextSm}>Copy</Text>
                    </Pressable>
                  </View>
                ))}
                <Text style={styles.muted}>
                  {stream?.capturing
                    ? "Capturing — open URL on this Wi‑Fi."
                    : "Waiting for capture…"}
                </Text>
              </>
            ) : null}
            {streamExpanded ? (
              <>
                <View style={styles.fieldGrid}>
                  <View style={styles.fieldGrow}>
                    <Text style={styles.label}>Max edge</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="number-pad"
                      value={maxEdge}
                      onChangeText={setMaxEdge}
                      onBlur={() => void onApplyImageSettings()}
                    />
                  </View>
                  <View style={styles.fieldGrow}>
                    <Text style={styles.label}>Quality</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="number-pad"
                      value={jpegQuality}
                      onChangeText={setJpegQuality}
                      onBlur={() => void onApplyImageSettings()}
                    />
                  </View>
                  <View style={styles.fieldGrow}>
                    <Text style={styles.label}>FPS</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="number-pad"
                      value={fps}
                      onChangeText={setFps}
                      onBlur={() => void onApplyImageSettings()}
                    />
                  </View>
                </View>
              </>
            ) : null}
          </View>
        ) : (
          <Pressable
            style={styles.linkBtn}
            onPress={() => setStreamExpanded(true)}
          >
            <Text style={styles.linkText}>Stream quality settings…</Text>
          </Pressable>
        )}

        {/* Recent Syncs Timeline */}
        <View style={{ gap: 12 }}>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionHeading}>Recent syncs</Text>
            <View style={styles.row}>
              {(
                [
                  ["all", "All"],
                  ["link", "Links"],
                  ["clip", "Clips"],
                ] as const
              ).map(([id, label]) => (
                <Chip
                  key={id}
                  compact
                  selected={recentFilter === id}
                  label={label}
                  onPress={() => setRecentFilter(id)}
                />
              ))}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Search history"
                style={styles.iconBtnSm}
                onPress={() => setShowSearch((v) => !v)}
              >
                <MaterialIcons
                  name="search"
                  size={18}
                  color={colors.onSurfaceVariant}
                />
              </Pressable>
            </View>
          </View>

          {showSearch ? (
            <TextInput
              style={styles.input}
              placeholder="Search history…"
              placeholderTextColor={colors.placeholder}
              value={historyQuery}
              onChangeText={setHistoryQuery}
              autoCapitalize="none"
              autoCorrect={false}
              clearButtonMode="while-editing"
            />
          ) : null}

          {history.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.muted}>Nothing synced yet.</Text>
            </View>
          ) : visibleHistory.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.muted}>No matches for this filter.</Text>
            </View>
          ) : (
            <View style={styles.listCard}>
              {visibleHistory.map((entry, idx) => {
                const isLink = entry.kind !== "image" && isHttpLink(entry.text);
                return (
                  <View
                    key={entry.id}
                    style={[styles.listRow, idx === 0 && styles.listRowFirst]}
                  >
                    <Pressable
                      style={styles.listLeft}
                      onPress={() => void copyHistoryEntry(entry)}
                    >
                      <MaterialIcons
                        name={
                          isLink
                            ? "link"
                            : entry.kind === "image"
                              ? "image"
                              : "content-paste"
                        }
                        size={20}
                        color={
                          entry.kind === "image"
                            ? colors.secondary
                            : colors.primary
                        }
                      />
                      <View style={styles.listTextCol}>
                        <Text
                          style={
                            isLink ? styles.listPrimary : styles.listPrimaryMono
                          }
                          numberOfLines={1}
                        >
                          {entry.pinned ? "★ " : ""}
                          {entry.text}
                        </Text>
                        <Text style={styles.mono}>
                          {entry.direction === "out" ? "Sent" : "Received"} ·{" "}
                          {formatRelativeTime(entry.ts)}
                        </Text>
                      </View>
                    </Pressable>
                    <View style={styles.row}>
                      <Pressable
                        accessibilityLabel="Toggle pin"
                        style={styles.iconBtnSm}
                        onPress={() => void toggleHistoryPin(entry.id)}
                      >
                        <MaterialIcons
                          name="push-pin"
                          size={16}
                          color={
                            entry.pinned
                              ? colors.primary
                              : colors.onSurfaceVariant
                          }
                        />
                      </Pressable>
                      <Pressable
                        accessibilityLabel="Resend entry"
                        style={styles.iconBtnSm}
                        onPress={() => {
                          void resendHistory(entry).then(() =>
                            showToast("Resent"),
                          );
                        }}
                      >
                        <MaterialIcons
                          name="send"
                          size={16}
                          color={colors.onSurfaceVariant}
                        />
                      </Pressable>
                      <Pressable
                        accessibilityLabel="Remove entry"
                        style={styles.iconBtnSm}
                        onPress={() => void removeHistory(entry.id)}
                      >
                        <MaterialIcons
                          name="delete-outline"
                          size={16}
                          color={colors.onSurfaceVariant}
                        />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {history.length > 0 ? (
            <Pressable
              style={styles.btnGhost}
              onPress={() => void clearHistory()}
            >
              <Text style={styles.btnTextSm}>Clear history</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>

      <Snackbar message={toastMsg} />
    </View>
  );
}
