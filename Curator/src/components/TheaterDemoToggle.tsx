import { useMemo } from "react";
import { StyleSheet, Switch, View } from "react-native";
import { Text } from "./AppText";
import { SHOW_DEV_FEATURES } from "../lib/betaFeatures";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme";
import { fonts, spacing } from "../theme";

type TheaterDemoToggleProps = {
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
};

export function TheaterDemoToggle({ enabled, onEnabledChange }: TheaterDemoToggleProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (!SHOW_DEV_FEATURES) {
    return null;
  }

  return (
    <View style={styles.card}>
      <View style={styles.copy}>
        <Text style={styles.title}>Mock seats</Text>
        <Text style={styles.body}>
          {enabled ? "Filling empty seats with demo people." : "Only real friends take a seat."}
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
