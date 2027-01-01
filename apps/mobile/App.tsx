import {
  Commissioner_400Regular,
  Commissioner_500Medium,
  Commissioner_600SemiBold,
} from "@expo-google-fonts/commissioner";
import { Outfit_600SemiBold } from "@expo-google-fonts/outfit";
import { RedHatMono_500Medium } from "@expo-google-fonts/red-hat-mono";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { CameraView } from "expo-camera";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { TabBar, type AppTab } from "./src/components/TabBar";
import { CommandsScreen } from "./src/screens/CommandsScreen";
import { ConnectionScreen } from "./src/screens/ConnectionScreen";
import { FilesScreen } from "./src/screens/FilesScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { SessionProvider, useSession } from "./src/sessionContext";
import { ThemeProvider, useTheme } from "./src/themeContext";
import { makeStyles } from "./src/ui/styles";

function AppShell() {
  const { colors, resolved, ready: themeReady } = useTheme();
  const styles = makeStyles(colors);
  const {
    finding,
    stopFindPhone,
    scanOpen,
    setScanOpen,
    cameraPermission,
    onScanPayload,
    hydrated,
    cameraCapturePending,
    cameraCaptureReady,
    approveCameraCapture,
    declineCameraCapture,
    onCameraCaptureReady,
    setCameraCaptureRef,
  } = useSession();
  const [fontsLoaded, fontError] = useFonts({
    Outfit_600SemiBold,
    Commissioner_400Regular,
    Commissioner_500Medium,
    Commissioner_600SemiBold,
    RedHatMono_500Medium,
  });
  const [tab, setTab] = useState<AppTab>("home");
  const [settingsOpen, setSettingsOpen] = useState(false);

  const fontsReady = fontsLoaded || Boolean(fontError);

  useEffect(() => {
    if (!themeReady || !hydrated || !fontsReady) return;
    void SplashScreen.hideAsync().catch(() => {
      /* already hidden */
    });
  }, [themeReady, hydrated, fontsReady]);

  const handleTabChange = (next: AppTab) => {
    setSettingsOpen(false);
    setTab(next);
  };

  return (
    <SafeAreaView style={styles.root} edges={["top", "left", "right"]}>
      <StatusBar style={resolved === "light" ? "dark" : "light"} />
      <Modal visible={finding} animationType="fade" transparent={false}>
        <View style={styles.findRoot}>
          <MaterialIcons
            name="notifications-active"
            size={48}
            color={colors.secondary}
          />
          <Text style={styles.findTitle}>Find phone</Text>
          <Text style={styles.findBody}>
            Your PC is looking for this device.
          </Text>
          <Pressable style={styles.btn} onPress={stopFindPhone}>
            <Text style={styles.btnText}>Dismiss</Text>
          </Pressable>
        </View>
      </Modal>
      <Modal
        visible={cameraCapturePending}
        animationType="slide"
        transparent={false}
      >
        <SafeAreaView style={styles.scanRoot}>
          <Text style={styles.h2}>PC requested a photo</Text>
          <Text style={styles.muted}>
            Approve to take one still with the rear camera. Nothing is captured
            until you allow it.
          </Text>
          {cameraCaptureReady && cameraPermission?.granted ? (
            <CameraView
              ref={(node) => {
                setCameraCaptureRef(
                  node
                    ? {
                        takePictureAsync: async (opts) => {
                          const shot = await node.takePictureAsync(opts ?? {});
                          if (!shot?.uri)
                            throw new Error("camera returned no image");
                          return { uri: shot.uri };
                        },
                      }
                    : null,
                );
              }}
              style={styles.scanCamera}
              facing="back"
              onCameraReady={() => onCameraCaptureReady()}
            />
          ) : (
            <View style={styles.row}>
              <Pressable style={styles.btn} onPress={approveCameraCapture}>
                <Text style={styles.btnText}>Allow photo</Text>
              </Pressable>
              <Pressable style={styles.btnGhost} onPress={declineCameraCapture}>
                <Text style={styles.btnGhostText}>Decline</Text>
              </Pressable>
            </View>
          )}
          {cameraCaptureReady ? (
            <Pressable style={styles.btnGhost} onPress={declineCameraCapture}>
              <Text style={styles.btnGhostText}>Cancel</Text>
            </Pressable>
          ) : null}
        </SafeAreaView>
      </Modal>
      <Modal visible={scanOpen} animationType="slide" transparent={false}>
        <SafeAreaView style={styles.scanRoot}>
          <Text style={styles.h2}>Scan PC QR</Text>
          <Text style={styles.muted}>
            Point at the pairing QR on the desktop Connection tab.
          </Text>
          {cameraPermission?.granted ? (
            <CameraView
              style={styles.scanCamera}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={(result) => {
                if (result.data) void onScanPayload(result.data);
              }}
            />
          ) : (
            <Text style={styles.muted}>Camera permission required.</Text>
          )}
          <Pressable style={styles.btnGhost} onPress={() => setScanOpen(false)}>
            <Text style={styles.btnGhostText}>Cancel</Text>
          </Pressable>
        </SafeAreaView>
      </Modal>
      <View style={styles.flex}>
        {settingsOpen ? (
          <SettingsScreen onBack={() => setSettingsOpen(false)} />
        ) : (
          <>
            {tab === "home" ? (
              <HomeScreen onOpenSettings={() => setSettingsOpen(true)} />
            ) : null}
            {tab === "files" ? (
              <FilesScreen onOpenSettings={() => setSettingsOpen(true)} />
            ) : null}
            {tab === "commands" ? (
              <CommandsScreen onOpenSettings={() => setSettingsOpen(true)} />
            ) : null}
            {tab === "connection" ? (
              <ConnectionScreen onOpenSettings={() => setSettingsOpen(true)} />
            ) : null}
          </>
        )}
      </View>
      <TabBar active={settingsOpen ? null : tab} onChange={handleTabChange} />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SessionProvider>
          <AppShell />
        </SessionProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
