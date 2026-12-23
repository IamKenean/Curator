import { useMemo } from "react";
import { Image } from "expo-image";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import type { PublishedRankingFilm } from "../../lib/publishedRankings";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import { POSTER_RADIUS, posterBaseUrl, posterHeight, spacing } from "../../theme";

const SLOT_COUNT = 10;

type RankingPosterStripProps = {
  films: PublishedRankingFilm[];
  posterWidth: number;
  scrollable?: boolean;
};

export function RankingPosterStrip({ films, posterWidth, scrollable = false }: RankingPosterStripProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const posterH = posterHeight(posterWidth);
  const byRank = new Map(films.map((film) => [film.rank_position, film]));

  const slots = Array.from({ length: SLOT_COUNT }, (_, index) => byRank.get(index + 1) ?? null);

  const content = (
    <View style={styles.row}>
      {slots.map((film, index) => {
        const uri = film?.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;

        return (
          <View
            key={film ? `${film.media_type}-${film.tmdb_id}` : `slot-${index}`}
            style={[styles.slot, { width: posterWidth, height: posterH }]}
          >
            {uri ? (
              <Image source={{ uri }} style={[styles.poster, { width: posterWidth, height: posterH }]} transition={220} />
            ) : (
              <View style={[styles.poster, styles.emptySlot, { width: posterWidth, height: posterH }]} />
            )}
          </View>
        );
      })}
    </View>
  );

  if (scrollable) {
    return (
      <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false}>
        {content}
      </ScrollView>
    );
  }

  return content;
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    row: {
      flexDirection: "row",
      gap: 4
    },
    slot: {
      borderRadius: POSTER_RADIUS,
      overflow: "hidden"
    },
    poster: {
      borderRadius: POSTER_RADIUS
    },
    emptySlot: {
      backgroundColor: colors.border,
      borderColor: colors.border,
      borderStyle: "dashed",
      borderWidth: 1,
      opacity: 0.55
    }
  });
}

export const PUBLISHED_POSTER = {
  compact: 24,
  search: 46,
  detail: 58
} as const;
