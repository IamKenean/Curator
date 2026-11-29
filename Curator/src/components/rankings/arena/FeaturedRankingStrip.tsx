import { useMemo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import type { ArenaFilmRef, FeaturedRanking } from "../../../lib/rankingsArenaTypes";
import { useTheme } from "../../../providers/ThemeProvider";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { spacing } from "../../../theme";
import { FeaturedRankingFilmCard } from "./FeaturedRankingFilmCard";

type FeaturedRankingStripProps = {
  ranking: FeaturedRanking;
  onOpenFilm: (film: ArenaFilmRef) => void;
};

export function FeaturedRankingStrip({ ranking, onOpenFilm }: FeaturedRankingStripProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isDev = ranking.id === "dev-featured";
  const byline = isDev ? null : `@${ranking.owner.username}`;

  return (
    <View style={styles.strip}>
      <View style={styles.listMeta}>
        <View style={styles.labelRow}>
          <Text style={styles.sectionLabel}>Featured</Text>
          {isDev ? (
            <View style={styles.devPill}>
              <Text style={styles.devPillText}>Dev</Text>
            </View>
          ) : null}
        </View>
        <Text numberOfLines={2} style={styles.title}>
          {ranking.title}
        </Text>
        {ranking.hook ? (
          <Text numberOfLines={1} style={styles.hook}>
            {ranking.hook}
            {byline ? ` · ${byline}` : ""}
          </Text>
        ) : byline ? (
          <Text numberOfLines={1} style={styles.hook}>
            {byline}
          </Text>
        ) : null}
      </View>

      <ScrollView
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        style={styles.carouselBleed}
        contentContainerStyle={styles.carouselContent}
      >
        {ranking.films.map((film) => (
          <FeaturedRankingFilmCard
            key={`${film.media_type}-${film.tmdb_id}`}
            film={film}
            onPress={() => onOpenFilm(film)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    strip: {
      gap: spacing.sm
    },
    listMeta: {
      gap: 2
    },
    labelRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.xs
    },
    sectionLabel: {
      color: colors.muted,
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 0.5,
      textTransform: "uppercase"
    },
    devPill: {
      backgroundColor: "rgba(230, 57, 70, 0.12)",
      borderRadius: 999,
      paddingHorizontal: 6,
      paddingVertical: 2
    },
    devPillText: {
      color: colors.accent,
      fontSize: 9,
      fontWeight: "800",
      letterSpacing: 0.3,
      textTransform: "uppercase"
    },
    title: {
      color: colors.text,
      fontSize: 22,
      fontWeight: "900",
      letterSpacing: -0.4,
      lineHeight: 26
    },
    hook: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 16
    },
    carouselBleed: {
      marginHorizontal: -spacing.lg
    },
    carouselContent: {
      gap: spacing.sm,
      paddingHorizontal: spacing.lg
    }
  });
}
