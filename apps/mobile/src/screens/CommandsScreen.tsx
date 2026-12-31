import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Pressable, Text, TextInput, View } from "react-native";
import { saveAppSettings } from "../appSettings";
import {
  KeyboardScreen,
  useScrollInputOnFocus,
} from "../components/KeyboardScreen";
import { PillSwitch } from "../components/ui/PillSwitch";
import { useSession } from "../sessionContext";
import { useTheme } from "../themeContext";
import { makeStyles } from "../ui/styles";

type Props = {
  onOpenSettings: () => void;
};

export function CommandsScreen({ onOpenSettings }: Props) {
  const { colors } = useTheme();
  const styles = makeStyles(colors);
  const { onFocus: scrollOnFocus } = useScrollInputOnFocus();
  const {
    appSettings,
    setAppSettings,
    connected,
    pwshCmd,
    setPwshCmd,
    runPwshOnPc,
    requestPcScreenshot,
    cmdOutput,
    testTermux,
    log,
  } = useSession();

  return (
    <View style={styles.flex}>
      <View style={styles.topBar}>
        <View style={styles.topBarTitleWrap}>
          <Text style={styles.topBarTitle}>Commands</Text>
          <Text style={styles.monoSoft}>
            {connected ? "Connected · Ready" : "Offline · Connect peer first"}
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
          <View style={styles.headerRow}>
            <Text style={styles.h2}>Remote PC · PowerShell</Text>
            <MaterialIcons name="terminal" size={18} color={colors.primary} />
          </View>
          <Text style={styles.muted}>
            PC must enable “Allow remote PowerShell from phone”.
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
          <View style={styles.row}>
            <Pressable
              style={[styles.btn, styles.btnFlex]}
              onPress={runPwshOnPc}
            >
              <MaterialIcons
                name="play-arrow"
                size={18}
                color={colors.onPrimary}
              />
              <Text style={styles.btnText}>Run on PC</Text>
            </Pressable>
            <Pressable
              style={[styles.btnGhost, styles.btnFlex]}
              onPress={requestPcScreenshot}
            >
              <MaterialIcons
                name="screenshot"
                size={18}
                color={colors.onSurface}
              />
              <Text style={styles.btnGhostText}>ADB shot</Text>
            </Pressable>
          </View>
          <Text style={styles.muted}>
            ADB screenshot requires USB/Wi‑Fi debugging and opt-in on PC. Image
            returns via clipboard sync (≤2 MiB).
          </Text>
          {cmdOutput ? (
            <Text style={styles.codeBlock} selectable>
              {cmdOutput}
            </Text>
          ) : null}
        </View>

        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.h2}>Remote Termux</Text>
            <MaterialIcons name="code" size={18} color={colors.secondary} />
          </View>
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Allow remote Termux</Text>
              <Text style={styles.muted}>
                Let the PC run bash via InVx Termux and speak text on this phone
              </Text>
            </View>
            <PillSwitch
              value={appSettings.allowRemoteTermux}
              accessibilityLabel="Allow remote Termux"
              onValueChange={(next) => {
                void saveAppSettings({ allowRemoteTermux: next }).then(
                  setAppSettings,
                );
                log(next ? "remote termux on" : "remote termux off");
              }}
            />
          </View>
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.body}>Allow remote terminal from PC</Text>
              <Text style={styles.muted}>
                Interactive Termux PTY on the same LAN. Needs pkg install
                python. Separate from one-shot remote Termux.
              </Text>
            </View>
            <PillSwitch
              value={appSettings.allowRemoteTerminal}
              accessibilityLabel="Allow remote terminal from PC"
              onValueChange={(next) => {
                void saveAppSettings({ allowRemoteTerminal: next }).then(
                  setAppSettings,
                );
                log(next ? "remote terminal on" : "remote terminal off");
              }}
            />
          </View>
          <Text style={styles.muted}>
            Set allow-external-apps=true in ~/.termux/termux.properties and
            restart Termux. Install Termux:API for toast/open-url commands.
          </Text>
          <Pressable style={styles.btnGhost} onPress={() => void testTermux()}>
            <MaterialIcons name="build" size={16} color={colors.onSurface} />
            <Text style={styles.btnGhostText}>Test Termux RUN_COMMAND</Text>
          </Pressable>
        </View>
      </KeyboardScreen>
    </View>
  );
}
