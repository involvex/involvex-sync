import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import type { ComponentProps } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../themeContext";
import { makeStyles } from "../ui/styles";

export type AppTab = "home" | "files" | "commands" | "connection";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

const TABS: { id: AppTab; label: string; icon: IconName }[] = [
  { id: "home", label: "Home", icon: "home" },
  { id: "files", label: "Files", icon: "folder-open" },
  { id: "commands", label: "Commands", icon: "terminal" },
  { id: "connection", label: "Connection", icon: "hub" },
];

type Props = {
  active: AppTab | null;
  onChange: (tab: AppTab) => void;
};

export function TabBar({ active, onChange }: Props) {
  const { colors } = useTheme();
  const styles = makeStyles(colors);
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 8) }]}
    >
      {TABS.map((tab) => {
        const on = tab.id === active;
        return (
          <Pressable
            key={tab.id}
            style={styles.tabItem}
            onPress={() => onChange(tab.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
          >
            <View style={[styles.tabPill, on && styles.tabPillOn]}>
              <MaterialIcons
                name={tab.icon}
                size={20}
                color={on ? colors.onPrimaryContainer : colors.onSurfaceVariant}
              />
            </View>
            <Text style={[styles.tabLabel, on && styles.tabLabelOn]}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
