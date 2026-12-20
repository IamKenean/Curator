import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import type { PublishedRanking } from "../../lib/publishedRankings";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import { fonts, spacing } from "../../theme";
import { RankingPosterGrid, SEARCH_GRID_POSTER_WIDTH } from "./RankingPosterGrid";

type PublishedRankingSearchCardProps = {
  ranking: PublishedRanking;
  showDivider?: boolean;
  onPress?: () => void;
};

export function PublishedRankingSearchCard({
  ranking,
  showDivider = false,
  onPress
}: PublishedRankingSearchCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={[styles.card, showDivider && styles.cardDivider]}
    >
      <View style={styles.copy}>
        <Text numberOfLines={4} style={styles.title}>
          {ranking.title}
        </Text>
        <Text numberOfLines={1} style={styles.meta}>
          @{ranking.username}
        </Text>
      </View>
      <RankingPosterGrid films={ranking.films} posterWidth={SEARCH_GRID_POSTER_WIDTH} />
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm,
      paddingBottom: spacing.sm
    },
    cardDivider: {
      borderColor: colors.border,
      borderTopWidth: 1,
      paddingTop: spacing.sm
    },
    copy: {
      flexShrink: 0,
      gap: 4,
      justifyContent: "center",
      width: 104
    },
    title: {
      color: colors.text,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 18
    },
    meta: {
      color: colors.muted,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    }
  });
}
