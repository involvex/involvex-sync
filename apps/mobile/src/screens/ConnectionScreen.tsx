import { DEFAULT_PORT } from "@involvex/protocol";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Pressable, Text, TextInput, View } from "react-native";
import {
  KeyboardScreen,
  useScrollInputOnFocus,
} from "../components/KeyboardScreen";
import { useSession } from "../sessionContext";
import { useTheme } from "../themeContext";
import { type TransportMode } from "../transport";
import {
  PEER_COLOR_HEX,
  PEER_COLOR_IDS,
  parsePeerColor,
  peerDisplayName,
} from "../peerDisplay";
import { makeStyles } from "../ui/styles";

type Props = {
  onOpenSettings: () => void;
};

export function ConnectionScreen({ onOpenSettings }: Props) {
  const { colors } = useTheme();
  const styles = makeStyles(colors);
  const { onFocus: scrollOnFocus } = useScrollInputOnFocus();
  const {
    mode,
    setMode,
    host,
    setHost,
    port,
    setPort,
    persistTransport,
    connected,
    connect,
    disconnect,
    pairingBusy,
    pairingPhase,
    pairingSasCode,
    confirmSasPairing,
    rejectSasPairing,
    cancelPairing,
    nearby,
    peer,
    peers,
    isPeerOpen,
    peerPath,
    pairWithNearby,
    openScanner,
    onUnpair,
    onUnpairAll,
    onUsePeer,
    onConnectPeer,
    onUpdatePeerDisplay,
    showAdvanced,
    setShowAdvanced,
    pairingJson,
    copyPairingJson,
    pairPaste,
    setPairPaste,
    onPair,
    startMdnsBrowse,
    stopMdnsBrowse,
    log,
  } = useSession();

  return (
    <View style={styles.flex}>
      <View style={styles.topBar}>
        <View style={styles.topBarTitleWrap}>
          <Text style={styles.topBarTitle}>Connection</Text>
          <Text style={styles.monoSoft}>
            {connected
              ? `Connected · ${mode.toUpperCase()}`
              : `${mode.toUpperCase()} · Offline`}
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
          <Text style={styles.h2}>Transport mode</Text>
          <Text style={styles.muted}>
            Host and mode are saved on this phone. LAN mode tries the PC on
            Wi‑Fi first, then the Cloudflare relay automatically.
          </Text>
          <View style={styles.segment}>
            {(["lan", "relay", "myfritz"] as TransportMode[]).map((m) => (
              <Pressable
                key={m}
                style={[styles.segmentItem, mode === m && styles.segmentOn]}
                onPress={() => {
                  setMode(m);
                  persistTransport({ mode: m });
                }}
              >
                <Text
                  style={[
                    styles.segmentText,
                    mode === m && styles.segmentTextOn,
                  ]}
                >
                  {m}
                </Text>
              </Pressable>
            ))}
          </View>
          {mode === "relay" ? (
            <Text style={styles.muted}>
              Force-relay skips LAN. Prefer LAN mode at home (auto-fallback when
              away). Large files need both sides online; screen mirroring stays
              on USB/Wi‑Fi ADB via the PC (scrcpy / Escrcpy).
            </Text>
          ) : null}
          {mode !== "relay" ? (
            <View style={styles.fieldGrid}>
              <View style={styles.fieldGrow}>
                <Text style={styles.label}>Host</Text>
                <TextInput
                  style={styles.input}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="192.168.1.10"
                  placeholderTextColor={colors.placeholder}
                  value={host}
                  onChangeText={(value) => {
                    setHost(value);
                    persistTransport({ host: value });
                  }}
                  onEndEditing={() => persistTransport({ host })}
                  onFocus={scrollOnFocus}
                />
              </View>
              <View style={styles.fieldPort}>
                <Text style={styles.label}>Port</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  value={port}
                  onChangeText={(value) => {
                    setPort(value);
                    const n = Number(value);
                    if (n > 0) persistTransport({ port: n });
                  }}
                  onEndEditing={() =>
                    persistTransport({
                      port: Number(port) || DEFAULT_PORT,
                    })
                  }
                  onFocus={scrollOnFocus}
                />
              </View>
            </View>
          ) : (
            <Text style={styles.muted}>
              Relay · wss://involvex-sync.involvex.workers.dev
            </Text>
          )}
          <View style={styles.row}>
            <Pressable style={[styles.btn, styles.btnFlex]} onPress={connect}>
              <Text style={styles.btnText}>
                {connected ? "Reconnect" : "Connect"}
              </Text>
            </Pressable>
            <Pressable
              style={[styles.btnGhost, styles.btnFlex]}
              onPress={disconnect}
            >
              <Text style={styles.btnGhostText}>Disconnect</Text>
            </Pressable>
          </View>
        </View>

        {pairingBusy ? (
          <View style={[styles.card, styles.pairWait]}>
            {pairingPhase === "confirm" ? (
              <>
                <Text style={styles.h2}>Confirm pairing code</Text>
                <Text style={styles.mono}>{pairingSasCode || "······"}</Text>
                <Text style={styles.muted}>
                  Check that the PC shows the same code, then confirm on both
                  devices.
                </Text>
                <View style={styles.row}>
                  <Pressable
                    style={[styles.btn, styles.btnFlex]}
                    onPress={() => void confirmSasPairing()}
                  >
                    <Text style={styles.btnText}>Codes match</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.btnGhost, styles.btnFlex]}
                    onPress={rejectSasPairing}
                  >
                    <Text style={styles.btnGhostText}>Codes differ</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <Text style={styles.h2}>Waiting for PC to accept…</Text>
                <Text style={styles.muted}>
                  {pairingPhase === "waiting"
                    ? "Request sent — confirm the code on the desktop banner."
                    : "Connecting to the PC over LAN…"}
                </Text>
                <Pressable style={styles.btnGhost} onPress={cancelPairing}>
                  <Text style={styles.btnGhostText}>Cancel</Text>
                </Pressable>
              </>
            )}
          </View>
        ) : null}

        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.h2}>Nearby</Text>
            <Pressable
              style={styles.btnGhostSm}
              onPress={() => {
                void stopMdnsBrowse().then(() => startMdnsBrowse());
                log("rescanning LAN…");
              }}
            >
              <Text style={styles.btnTextSm}>Rescan</Text>
            </Pressable>
          </View>
          <View style={styles.row}>
            <Pressable
              style={[styles.btn, styles.btnFlex]}
              onPress={() => void openScanner()}
            >
              <Text style={styles.btnText}>Scan PC QR</Text>
            </Pressable>
          </View>
          {nearby.length === 0 ? (
            <Text style={styles.muted}>
              Searching for _invxconnect._tcp on your LAN…
            </Text>
          ) : (
            nearby.map((svc) => {
              const isPaired = peers.some(
                (p) =>
                  (svc.deviceId && p.deviceId === svc.deviceId) ||
                  (p.host === svc.host &&
                    (p.port ?? DEFAULT_PORT) === (svc.port || DEFAULT_PORT)),
              );
              return (
                <View
                  key={`${svc.deviceId}-${svc.host}`}
                  style={styles.nearbyRow}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.body}>
                      {svc.name}
                      {isPaired ? " · paired" : ""}
                    </Text>
                    <Text style={styles.mono}>
                      {svc.host}:{svc.port}
                    </Text>
                  </View>
                  <Pressable
                    style={styles.btn}
                    disabled={pairingBusy}
                    onPress={() => pairWithNearby(svc)}
                  >
                    <Text style={styles.btnText}>
                      {pairingBusy
                        ? "…"
                        : isPaired
                          ? connected
                            ? "Reconnect"
                            : "Connect"
                          : "Pair"}
                    </Text>
                  </Pressable>
                </View>
              );
            })
          )}
          {peers.map((p) => {
            const open = isPeerOpen(p.deviceId);
            const path = peerPath(p.deviceId);
            return (
              <View key={p.deviceId} style={styles.peerRow}>
                <View style={styles.peerInfo}>
                  <Text style={styles.peerName}>
                    {parsePeerColor(p.color) ? (
                      <Text
                        style={{
                          color: PEER_COLOR_HEX[parsePeerColor(p.color)!],
                        }}
                      >
                        ●{" "}
                      </Text>
                    ) : null}
                    {peerDisplayName(p)}
                    {p.deviceId === peer?.deviceId ? " · active" : ""}
                  </Text>
                  {p.label ? (
                    <Text style={styles.muted}>Paired as {p.name}</Text>
                  ) : null}
                  <Text style={styles.muted}>
                    {open ? `connected (${path ?? "?"})` : "offline"}
                    {p.host ? ` · ${p.host}:${p.port ?? 17391}` : ""}
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={p.label ?? ""}
                    placeholder={`Nickname for ${p.name}`}
                    placeholderTextColor={colors.placeholder}
                    onChangeText={(label) => {
                      void onUpdatePeerDisplay(p.deviceId, {
                        label,
                        color: p.color,
                      });
                    }}
                    autoCapitalize="none"
                    accessibilityLabel={`Nickname for ${p.name}`}
                  />
                  <View style={styles.peerColorRow}>
                    {PEER_COLOR_IDS.map((id) => (
                      <Pressable
                        key={id}
                        accessibilityRole="button"
                        accessibilityLabel={`Colour ${id}`}
                        onPress={() => {
                          void onUpdatePeerDisplay(p.deviceId, {
                            label: p.label,
                            color: parsePeerColor(p.color) === id ? "" : id,
                          });
                        }}
                        style={[
                          styles.peerColorDot,
                          { backgroundColor: PEER_COLOR_HEX[id] },
                          parsePeerColor(p.color) === id
                            ? styles.peerColorDotOn
                            : null,
                        ]}
                      />
                    ))}
                  </View>
                </View>
                <View style={styles.peerActions}>
                  {p.deviceId !== peer?.deviceId ? (
                    <Pressable
                      style={styles.linkBtn}
                      onPress={() => onUsePeer(p.deviceId)}
                    >
                      <Text style={styles.linkText}>Use</Text>
                    </Pressable>
                  ) : null}
                  {!open ? (
                    <Pressable
                      style={styles.linkBtn}
                      onPress={() => onConnectPeer(p.deviceId)}
                    >
                      <Text style={styles.linkText}>Connect</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    style={styles.linkBtn}
                    onPress={() => void onUnpair(p.deviceId)}
                  >
                    <Text style={styles.linkText}>Remove</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
          {peers.length > 1 ? (
            <Pressable
              style={styles.linkBtn}
              onPress={() => void onUnpairAll()}
            >
              <Text style={styles.linkText}>Forget all devices</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.card}>
          <Pressable
            style={styles.headerRow}
            onPress={() => setShowAdvanced((v) => !v)}
          >
            <Text style={styles.h2}>Advanced</Text>
            <Text style={styles.chevron}>{showAdvanced ? "▾" : "▸"}</Text>
          </Pressable>
          {showAdvanced ? (
            <>
              <Text style={styles.label}>Your pairing JSON</Text>
              <TextInput
                style={[styles.input, styles.multiline]}
                multiline
                value={pairingJson}
                editable={false}
                selectTextOnFocus
                showSoftInputOnFocus={false}
              />
              <Pressable
                style={styles.btnGhost}
                onPress={() => void copyPairingJson()}
              >
                <Text style={styles.btnGhostText}>Copy pairing JSON</Text>
              </Pressable>
              <Text style={styles.label}>Paste desktop JSON</Text>
              <Text style={styles.muted}>
                Prefer Scan PC QR above. Paste only if the camera is
                unavailable.
              </Text>
              <TextInput
                style={[styles.input, styles.multiline]}
                multiline
                placeholder='{"kind":"involvex-sync-pair",...}'
                placeholderTextColor={colors.placeholder}
                value={pairPaste}
                onChangeText={setPairPaste}
                onFocus={scrollOnFocus}
              />
              <Pressable style={styles.btn} onPress={() => void onPair()}>
                <Text style={styles.btnText}>Pair from JSON</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      </KeyboardScreen>
    </View>
  );
}
