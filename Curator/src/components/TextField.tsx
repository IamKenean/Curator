import { useMemo } from "react";
import { StyleSheet, TextInput, type TextInputProps, View } from "react-native";
import { Text } from "./AppText";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";

type TextFieldProps = TextInputProps & {
  label?: string;
  /** "line": theater style, small uppercase label over a single hairline. */
  tone?: "box" | "line";
};

export function TextField({ label, style, tone = "box", ...props }: TextFieldProps) {
  const line = tone === "line";
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.wrap}>
      {label ? <Text style={line ? styles.lineLabel : styles.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.subtle}
        selectionColor={colors.accent}
        style={[line ? styles.lineInput : styles.input, style]}
        {...props}
      />
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    wrap: {
      gap: spacing.sm
    },
    label: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 13,
    },
    lineLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: "uppercase"
    },
    lineInput: {
      ...type.ui,
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      color: colors.text,
      fontSize: 17,
      minHeight: 44,
      paddingHorizontal: 0,
      paddingVertical: spacing.sm
    },
    input: {
      ...type.ui,
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 12,
      borderWidth: 1,
      color: colors.text,
      fontSize: 16,
      minHeight: 48,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md
    }
  });
}
