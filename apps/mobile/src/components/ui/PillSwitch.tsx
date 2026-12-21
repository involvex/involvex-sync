import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "../../themeContext";

type Props = {
  value: boolean;
  disabled?: boolean;
  onValueChange: (next: boolean) => void;
  accessibilityLabel: string;
};

/** Material 3 pill switch matching the Stitch design mockups (48x28). */
export function PillSwitch({
  value,
  disabled,
  onValueChange,
  accessibilityLabel,
}: Props) {
  const { colors } = useTheme();

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={[
        local.track,
        {
          backgroundColor: value ? colors.primary : colors.surfaceContainerHigh,
          borderColor: value ? colors.primary : colors.outlineVariant,
          justifyContent: value ? "flex-end" : "flex-start",
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <View
        style={[
          local.thumb,
          {
            backgroundColor: value ? colors.onPrimary : colors.onSurfaceVariant,
          },
        ]}
      />
    </Pressable>
  );
}

const local = StyleSheet.create({
  track: {
    width: 48,
    height: 28,
    borderRadius: 9999,
    borderWidth: 1,
    padding: 3,
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
  },
  thumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
});
