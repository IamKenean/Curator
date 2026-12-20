import { useMemo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import type { ArenaFilmRef, FeaturedRanking } from "../../../lib/rankingsArenaTypes";
import { useTheme } from "../../../providers/ThemeProvider";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { spacing, type } from "../../../theme";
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
          {isDev ? <Text style={styles.devLabel}>Dev preview</Text> : null}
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
        {ranking.films.map((film, index) => (
          <FeaturedRankingFilmCard
            key={`${film.media_type}-${film.tmdb_id}`}
            film={film}
            first={index === 0}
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
      gap: spacing.xs
    },
    labelRow: {
      alignItems: "baseline",
      flexDirection: "row",
      gap: spacing.sm
    },
    sectionLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    devLabel: {
      ...type.display,
      color: colors.accent,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    title: {
      ...type.display,
      color: colors.text,
      fontSize: 22,
      lineHeight: 26
    },
    hook: {
      ...type.quote,
      color: colors.muted,
      fontSize: 14,
      lineHeight: 19
    },
    carouselBleed: {
      marginHorizontal: -spacing.lg
    },
    carouselContent: {
      paddingHorizontal: spacing.lg
    }
  });
}
