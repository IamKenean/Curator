import { useMemo } from "react";
import { StyleSheet, View, type DimensionValue } from "react-native";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { POSTER_CARD_WIDTH, posterHeight, spacing } from "../theme";

type FeedSkeletonProps = {
  sections?: number;
  cards?: number;
};

type GridSkeletonProps = {
  count?: number;
  columns?: number;
};

export function FeedSkeleton({ sections = 3, cards = 4 }: FeedSkeletonProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.feedWrap}>
      {Array.from({ length: sections }).map((_, sectionIndex) => (
        <View key={`section-${sectionIndex}`} style={styles.section}>
          <View style={styles.heading} />
          <View style={styles.cardRow}>
            {Array.from({ length: cards }).map((__, cardIndex) => (
              <View key={`card-${sectionIndex}-${cardIndex}`} style={styles.feedCard}>
                <View style={styles.poster} />
                <View style={styles.lineWide} />
                <View style={styles.lineShort} />
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

export function GridSkeleton({ count = 12, columns = 4 }: GridSkeletonProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const width = `${100 / columns}%` as DimensionValue;

  return (
    <View style={styles.grid}>
      {Array.from({ length: count }).map((_, index) => (
        <View key={`grid-${index}`} style={[styles.gridCell, { width }]}>
          <View style={styles.gridPoster} />
          <View style={styles.lineWide} />
          <View style={styles.lineShort} />
        </View>
      ))}
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  const fill = colors.card;
  const border = colors.border;

  return StyleSheet.create({
    feedWrap: {
      gap: spacing.xl
    },
    section: {
      gap: spacing.sm
    },
    heading: {
      backgroundColor: fill,
      borderRadius: 999,
      height: 20,
      width: 160
    },
    cardRow: {
      flexDirection: "row",
      gap: spacing.sm,
      marginHorizontal: -spacing.lg,
      overflow: "hidden",
      paddingHorizontal: spacing.lg
    },
    feedCard: {
      gap: spacing.xs,
      width: POSTER_CARD_WIDTH
    },
    poster: {
      backgroundColor: fill,
      borderColor: border,
      borderRadius: 10,
      borderWidth: 1,
      height: posterHeight(POSTER_CARD_WIDTH),
      width: POSTER_CARD_WIDTH
    },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
      paddingTop: spacing.sm
    },
    gridCell: {
      gap: spacing.xs,
      paddingRight: spacing.sm
    },
    gridPoster: {
      aspectRatio: 2 / 3,
      backgroundColor: fill,
      borderColor: border,
      borderRadius: 8,
      borderWidth: 1,
      width: "100%"
    },
    lineWide: {
      backgroundColor: fill,
      borderRadius: 999,
      height: 10,
      width: "84%"
    },
    lineShort: {
      backgroundColor: fill,
      borderRadius: 999,
      height: 10,
      width: "52%"
    }
  });
}
