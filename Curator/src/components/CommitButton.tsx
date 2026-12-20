import { useMemo } from "react";
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { Text } from "./AppText";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";

type CommitButtonProps = {
  label: string;
  onPress: () => void;
  /** Muted and inert until the action can happen, then accent. */
  ready: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * The theater primary action (same as Send's commit bar): a full-width hairline row whose label
 * turns accent once it can be pressed. Use this instead of the filled `Button` in new screens.
 */
export function CommitButton({ label, onPress, ready, style }: CommitButtonProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !ready }}
      disabled={!ready}
      onPress={onPress}
      style={({ pressed }) => [styles.commit, pressed && styles.pressed, style]}
    >
      <Text style={[styles.label, ready && styles.labelReady]}>{label}</Text>
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    commit: {
      alignItems: "center",
      alignSelf: "stretch",
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      minHeight: 52,
      paddingVertical: spacing.md
    },
    pressed: {
      opacity: 0.7
    },
    label: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 15
    },
    labelReady: {
      color: colors.accent
    }
  });
}
