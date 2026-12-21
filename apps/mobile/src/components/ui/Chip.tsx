import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { useTheme } from "../../themeContext";
import { FONTS } from "./fonts";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

type Props = {
  label: string;
  selected?: boolean;
  icon?: IconName;
  iconColor?: string;
  compact?: boolean;
  bordered?: boolean;
  onPress: () => void;
};

export function Chip({
  label,
  selected,
  icon,
  iconColor,
  compact,
  bordered,
  onPress,
}: Props) {
  const { colors } = useTheme();
  const bg = selected
    ? colors.primaryContainer
    : compact
      ? colors.surfaceContainer
      : colors.surfaceContainerHigh;
  const fg = selected ? colors.onPrimaryContainer : colors.onSurface;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      onPress={onPress}
      style={({ pressed }) => [
        local.chip,
        compact ? local.compact : local.normal,
        {
          backgroundColor: bg,
          borderColor:
            selected || !bordered ? "transparent" : colors.outlineVariant,
          borderWidth: bordered && !selected ? 1 : 0,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      {icon ? (
        <MaterialIcons
          name={icon}
          size={16}
          color={selected ? colors.onPrimaryContainer : (iconColor ?? fg)}
        />
      ) : null}
      <Text style={[local.label, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const local = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 9999,
    flexShrink: 0,
  },
  normal: {
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  compact: {
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  label: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.2,
  },
});
