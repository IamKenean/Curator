import { Ionicons } from "@expo/vector-icons";
import { forwardRef, useMemo, type ComponentRef } from "react";
import { StyleSheet, TextInput, type TextInputProps, View } from "react-native";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";

type SearchFieldProps = TextInputProps & {
  compact?: boolean;
  fill?: boolean;
};

export const SearchField = forwardRef<ComponentRef<typeof TextInput>, SearchFieldProps>(function SearchField(
  { style, compact = false, fill = false, ...props },
  ref
) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact, fill && styles.wrapFill]}>
      <Ionicons name="search" size={compact ? 16 : 18} color={colors.subtle} style={styles.icon} />
      <TextInput
        ref={ref}
        placeholderTextColor={colors.subtle}
        selectionColor={colors.accent}
        style={[styles.input, compact && styles.inputCompact, style]}
        {...props}
      />
    </View>
  );
});

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    wrap: {
      alignItems: "center",
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderRadius: 10,
      borderWidth: 1,
      flexDirection: "row",
      minHeight: 48,
      paddingHorizontal: spacing.md
    },
    wrapCompact: {
      borderRadius: 10,
      minHeight: 40,
      paddingHorizontal: spacing.sm + 2
    },
    wrapFill: {
      flex: 1,
      minWidth: 0
    },
    icon: {
      marginRight: spacing.sm
    },
    input: {
      ...type.ui,
      color: colors.text,
      flex: 1,
      fontSize: 16,
      minWidth: 0,
      paddingVertical: spacing.sm
    },
    inputCompact: {
      fontSize: 14,
      paddingVertical: spacing.xs
    }
  });
}
