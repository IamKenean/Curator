import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import type { PublishedRanking } from "../../lib/publishedRankings";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import { fonts, posterHeight, spacing } from "../../theme";
import { PUBLISHED_POSTER, RankingPosterStrip } from "./RankingPosterStrip";

type PublishedRankingRowProps = {
  ranking: PublishedRanking;
  variant: "compact" | "search";
  onPress?: () => void;
};

export function PublishedRankingRow({ ranking, variant, onPress }: PublishedRankingRowProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors, variant), [colors, variant]);
  const posterWidth = variant === "compact" ? PUBLISHED_POSTER.compact : PUBLISHED_POSTER.search;
  const stripHeight = posterHeight(posterWidth);

  return (
    <Pressable disabled={!onPress} onPress={onPress} style={styles.row}>
      <View style={[styles.copy, { minHeight: stripHeight }]}>
        <Text numberOfLines={variant === "compact" ? 2 : 3} style={styles.title}>
          {ranking.title}
        </Text>
        <Text numberOfLines={1} style={styles.meta}>
          @{ranking.username}
        </Text>
      </View>
      <View style={styles.stripWrap}>
        <RankingPosterStrip
          films={ranking.films}
          posterWidth={posterWidth}
          scrollable={variant === "search" || variant === "compact"}
        />
      </View>
    </Pressable>
  );
}

function createStyles(colors: ColorScheme, variant: "compact" | "search") {
  return StyleSheet.create({
    row: {
      alignItems: "center",
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: variant === "search" ? 14 : 12,
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: variant === "search" ? spacing.sm + 2 : spacing.sm
    },
    copy: {
      flex: 1,
      gap: 2,
      justifyContent: "center",
      maxWidth: variant === "compact" ? 112 : 140,
      minWidth: 0
    },
    title: {
      color: colors.text,
      fontSize: variant === "compact" ? 12 : 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: variant === "compact" ? 15 : 18
    },
    meta: {
      color: colors.muted,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    stripWrap: {
      flexShrink: 0
    }
  });
}
