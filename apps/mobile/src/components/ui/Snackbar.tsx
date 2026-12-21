import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../themeContext";
import { FONTS } from "./fonts";

type Props = {
  message: string | null;
};

export function Snackbar({ message }: Props) {
  const { colors } = useTheme();
  if (!message) return null;

  return (
    <View pointerEvents="none" style={local.wrap}>
      <View style={[local.pill, { backgroundColor: colors.onSurface }]}>
        <Text style={[local.text, { color: colors.surface }]} numberOfLines={1}>
          {message}
        </Text>
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 16,
    alignItems: "center",
    zIndex: 40,
  },
  pill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 9999,
  },
  text: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
    lineHeight: 16,
  },
});
