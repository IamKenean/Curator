import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { Text } from "./AppText";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";

type TextActionProps = {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  muted?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** The theater secondary action: accent text with a trailing arrow, no box. */
export function TextAction({ label, onPress, icon = "arrow-forward", muted = false, style }: TextActionProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const color = muted ? colors.muted : colors.accent;

  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, style]}
    >
      <Text style={[styles.label, { color }]}>{label}</Text>
      <Ionicons name={icon} size={15} color={color} />
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    row: {
      alignItems: "center",
      alignSelf: "flex-start",
      flexDirection: "row",
      gap: spacing.xs,
      minHeight: 44
    },
    pressed: {
      opacity: 0.6
    },
    label: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 15
    }
  });
}
