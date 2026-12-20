import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";
import { Button } from "./Button";

export function EmptyState({
  title,
  body,
  actionLabel,
  onAction
}: {
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{title}</Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {actionLabel && onAction ? <Button title={actionLabel} variant="ghost" icon="arrow-forward" onPress={onAction} style={styles.action} /> : null}
    </View>
  );
}

/** Open on the page like the rest of the theater: display title, quiet accent action, no box. */
function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    wrap: {
      alignItems: "flex-start",
      gap: spacing.sm,
      paddingVertical: spacing.lg
    },
    title: {
      ...type.display,
      color: colors.text,
      fontSize: 18,
      letterSpacing: 0.3
    },
    body: {
      ...type.ui,
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20
    },
    action: {
      marginLeft: -spacing.lg,
      marginTop: -spacing.xs
    }
  });
}
