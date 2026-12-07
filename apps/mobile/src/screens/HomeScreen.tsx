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
  filterClipboardHistory,
  sortClipboardHistory,
  type ClipboardHistoryEntry,
} from "../clipboardHistory";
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
import { useSession } from "../sessionContext";
import { useTheme } from "../themeContext";
import { makeStyles } from "../ui/styles";

export function HomeScreen() {
  const { colors } = useTheme();
  const styles = makeStyles(colors);
  const {
    status,
    peer,
    identity,
    fp,
    connected,
    history,
    sendClipboardLink,
    resendHistory,
    removeHistory,
    clearHistory,
    toggleHistoryPin,
    announceScreenStream,
    log,
  } = useSession();
  const [historyQuery, setHistoryQuery] = useState("");
  const [streamBusy, setStreamBusy] = useState(false);
  const [stream, setStream] = useState<ScreenStreamStatus | null>(null);
  const [maxEdge, setMaxEdge] = useState("1280");
  const [jpegQuality, setJpegQuality] = useState("60");
  const [fps, setFps] = useState("10");

  const visibleHistory = useMemo(
    () => sortClipboardHistory(filterClipboardHistory(history, historyQuery)),
    [history, historyQuery],
  );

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

  async function copyHistoryEntry(entry: ClipboardHistoryEntry): Promise<void> {
    try {
      if (entry.kind === "image" && entry.imageUri) {
        const b64 = await FileSystem.readAsStringAsync(entry.imageUri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        await Clipboard.setImageAsync(b64);
        log("copied image from history");
        return;
      }
      await Clipboard.setStringAsync(entry.text);
      log("copied from history");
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
    } catch (e) {
      log(`copy url failed: ${String(e)}`);
    }
  }

  const statusTone = connected
    ? styles.statusLive
    : status === "idle"
      ? styles.statusIdle
      : styles.statusBusy;

  const streaming = Boolean(stream?.listening);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.hero}>
        <View style={styles.heroGlow} />
        <Text style={styles.brand}>involvex</Text>
        <Text style={styles.title}>Sync</Text>
        <View style={styles.statusRow}>
          <View style={[styles.statusDot, statusTone]} />
          <Text style={styles.statusText} numberOfLines={1}>
            {status}
          </Text>
          {peer ? (
            <View style={styles.peerChip}>
              <Text style={styles.peerChipText} numberOfLines={1}>
                {peer.name}
              </Text>
            </View>
          ) : null}
        </View>
        {identity ? (
          <Text style={styles.monoSoft}>fp {fp}</Text>
        ) : (
          <Text style={styles.muted}>Loading identity…</Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Clipboard</Text>
        <Text style={styles.muted}>
          Send text or image from the phone clipboard to the PC. Auto sync is
          under Settings.
        </Text>
        <Pressable style={styles.btn} onPress={() => void sendClipboardLink()}>
          <Text style={styles.btnText}>Send clipboard to PC</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>LAN screen stream</Text>
        <Text style={styles.muted}>
          Phone hosts an HTTP watch page on the local network (MJPEG). Approve
          Android’s screen-share prompt. Frames stay on LAN — not the relay.
        </Text>
        <View style={styles.row}>
          <Pressable
            style={[styles.btn, styles.btnFlex]}
            disabled={streamBusy || streaming}
            onPress={() => void onStartStream()}
          >
            <Text style={styles.btnText}>
              {streamBusy && !streaming ? "Starting…" : "Start stream"}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.btnGhost, styles.btnFlex]}
            disabled={streamBusy || !streaming}
            onPress={() => void onStopStream()}
          >
            <Text style={styles.btnTextSm}>Stop</Text>
          </Pressable>
        </View>
        {streaming ? (
          <>
            <Text style={styles.label}>PIN (shown only here)</Text>
            <Text style={styles.mono}>{stream?.pin || "—"}</Text>
            <Text style={styles.label}>Addresses</Text>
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
            {stream?.capturing ? (
              <Text style={styles.muted}>
                Capturing — open a URL in a browser on this Wi‑Fi.
              </Text>
            ) : (
              <Text style={styles.muted}>Waiting for capture…</Text>
            )}
          </>
        ) : null}
        <Text style={styles.label}>Max edge (px)</Text>
        <TextInput
          style={styles.input}
          keyboardType="number-pad"
          value={maxEdge}
          onChangeText={setMaxEdge}
          onBlur={() => void onApplyImageSettings()}
        />
        <View style={styles.fieldGrid}>
          <View style={styles.fieldGrow}>
            <Text style={styles.label}>JPEG quality</Text>
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={jpegQuality}
              onChangeText={setJpegQuality}
              onBlur={() => void onApplyImageSettings()}
            />
          </View>
          <View style={styles.fieldGrow}>
            <Text style={styles.label}>FPS cap</Text>
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={fps}
              onChangeText={setFps}
              onBlur={() => void onApplyImageSettings()}
            />
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Clipboard history</Text>
        <TextInput
          style={styles.input}
          placeholder="Search history…"
          placeholderTextColor={colors.textMuted}
          value={historyQuery}
          onChangeText={setHistoryQuery}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
        {history.length === 0 ? (
          <Text style={styles.muted}>Nothing yet.</Text>
        ) : visibleHistory.length === 0 ? (
          <Text style={styles.muted}>No matches for that query.</Text>
        ) : (
          visibleHistory.map((entry) => (
            <View key={entry.id} style={styles.historyRow}>
              <Pressable
                style={{ flex: 1 }}
                onPress={() => void copyHistoryEntry(entry)}
              >
                <Text style={styles.historyText} numberOfLines={2}>
                  {entry.pinned ? "📌 " : ""}[{entry.direction}]
                  {entry.kind === "image" ? " 🖼 " : " "}
                  {entry.text}
                </Text>
              </Pressable>
              <Pressable
                style={styles.btnGhostSm}
                onPress={() => void copyHistoryEntry(entry)}
              >
                <Text style={styles.btnTextSm}>Copy</Text>
              </Pressable>
              <Pressable
                style={styles.btnGhostSm}
                onPress={() => void toggleHistoryPin(entry.id)}
              >
                <Text style={styles.btnTextSm}>
                  {entry.pinned ? "Unpin" : "Pin"}
                </Text>
              </Pressable>
              <Pressable
                style={styles.btnGhostSm}
                onPress={() => void resendHistory(entry)}
              >
                <Text style={styles.btnTextSm}>Send</Text>
              </Pressable>
              <Pressable
                style={styles.btnGhostSm}
                onPress={() => void removeHistory(entry.id)}
              >
                <Text style={styles.btnTextSm}>Remove</Text>
              </Pressable>
            </View>
          ))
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
  );
}
