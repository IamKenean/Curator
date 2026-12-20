import { useMemo } from "react";
import { StyleSheet, Switch, View } from "react-native";
import { Text } from "./AppText";
import { SHOW_DEV_FEATURES } from "../lib/betaFeatures";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme";
import { fonts, spacing } from "../theme";

type HomeHierarchyToggleProps = {
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
};

export function HomeHierarchyToggle({ enabled, onEnabledChange }: HomeHierarchyToggleProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (!SHOW_DEV_FEATURES) {
    return null;
  }

  return (
    <View style={styles.card}>
      <View style={styles.copy}>
        <Text style={styles.title}>Home hierarchy</Text>
        <Text style={styles.body}>
          {enabled
            ? "Inbox is primary. Archive rows are quieter. Live data is unchanged."
            : "Films uses equal rows. Turn on to preview P0-B hierarchy."}
        </Text>
      </View>
      <Switch
        value={enabled}
        onValueChange={onEnabledChange}
        trackColor={{ false: colors.border, true: colors.accent }}
        thumbColor={colors.text}
      />
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      alignItems: "center",
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 14,
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    copy: {
      flex: 1,
      gap: spacing.xs
    },
    title: {
      color: colors.text,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    body: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 17
    }
  });
}
