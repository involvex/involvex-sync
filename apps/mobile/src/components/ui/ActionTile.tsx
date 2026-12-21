import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../themeContext";
import { FONTS } from "./fonts";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

type Props = {
  icon: IconName;
  iconColor?: string;
  tag: string;
  title: string;
  subtitle: string;
  active?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

export function ActionTile({
  icon,
  iconColor,
  tag,
  title,
  subtitle,
  active,
  disabled,
  onPress,
}: Props) {
  const { colors } = useTheme();
  const bg = active ? colors.primaryContainer : colors.surfaceContainer;
  const fg = active ? colors.onPrimaryContainer : colors.onSurface;
  const muted = active ? colors.onPrimaryContainer : colors.onSurfaceVariant;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{
        disabled: Boolean(disabled),
        selected: Boolean(active),
      }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        local.tile,
        {
          backgroundColor: pressed ? colors.surfaceContainerHigh : bg,
          borderColor: active ? colors.primary : colors.outlineVariant,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <View style={local.topRow}>
        <MaterialIcons
          name={icon}
          size={22}
          color={
            active ? colors.onPrimaryContainer : (iconColor ?? colors.primary)
          }
        />
        <Text style={[local.tag, { color: muted }]}>{tag}</Text>
      </View>
      <View style={local.copy}>
        <Text style={[local.title, { color: fg }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[local.subtitle, { color: muted }]} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

const local = StyleSheet.create({
  tile: {
    flex: 1,
    minHeight: 112,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    justifyContent: "space-between",
    gap: 12,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  tag: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    lineHeight: 16,
  },
  copy: {
    gap: 2,
  },
  title: {
    fontFamily: FONTS.display,
    fontSize: 16,
    lineHeight: 22,
  },
  subtitle: {
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 18,
  },
});
