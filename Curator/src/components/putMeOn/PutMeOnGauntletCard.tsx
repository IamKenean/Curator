import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import type { GenreGauntlet } from "../../lib/putMeOnFeed";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { fonts, spacing } from "../../theme";
import { HiddenPosterRow } from "./HiddenPosterRow";

type PutMeOnGauntletCardProps = {
  gauntlet: GenreGauntlet;
  onAnswer: () => void;
};

export function PutMeOnGauntletCard({ gauntlet, onAnswer }: PutMeOnGauntletCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.labelRow}>
          <Ionicons name="skull-outline" size={13} color={colors.accent} />
          <Text style={styles.eyebrow}>{gauntlet.label}</Text>
        </View>
        <Pressable onPress={onAnswer} style={styles.action}>
          <Text style={styles.actionText}>Answer this</Text>
        </Pressable>
      </View>

      <Text style={styles.title}>{gauntlet.title}</Text>
      <Text style={styles.subtitle}>
        {gauntlet.subtitle} ·{" "}
        <Text style={styles.deadline}>Ends in {gauntlet.daysLeft} days</Text>
      </Text>

      <HiddenPosterRow posters={gauntlet.posters} size="md" hidden={false} />
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderColor: colors.accent,
      borderRadius: 14,
      borderWidth: 1,
      gap: spacing.sm,
      padding: spacing.md
    },
    header: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between"
    },
    labelRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.xs
    },
    eyebrow: {
      color: colors.accent,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    title: {
      color: colors.text,
      fontSize: 18,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    subtitle: {
      color: colors.muted,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    deadline: {
      color: colors.accent,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    action: {
      borderColor: colors.accent,
      borderRadius: 8,
      borderWidth: 1,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.xs + 2
    },
    actionText: {
      color: colors.accent,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    }
  });
}
