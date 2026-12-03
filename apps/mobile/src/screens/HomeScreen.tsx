import * as Clipboard from "expo-clipboard";
import * as FileSystem from "expo-file-system/legacy";
import { useMemo, useState } from "react";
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
    log,
  } = useSession();
  const [historyQuery, setHistoryQuery] = useState("");

  const visibleHistory = useMemo(
    () => sortClipboardHistory(filterClipboardHistory(history, historyQuery)),
    [history, historyQuery],
  );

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

  const statusTone = connected
    ? styles.statusLive
    : status === "idle"
      ? styles.statusIdle
      : styles.statusBusy;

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
