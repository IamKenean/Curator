import { useMemo } from "react";
import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import type { PublishedRankingFilm } from "../../lib/publishedRankings";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import { POSTER_RADIUS, posterBaseUrl, posterHeight } from "../../theme";

const SLOT_COUNT = 10;
const GRID_COLUMNS = 5;

type RankingPosterGridProps = {
  films: PublishedRankingFilm[];
  posterWidth: number;
};

export function RankingPosterGrid({ films, posterWidth }: RankingPosterGridProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const posterH = posterHeight(posterWidth);
  const byRank = new Map(films.map((film) => [film.rank_position, film]));
  const slots = Array.from({ length: SLOT_COUNT }, (_, index) => byRank.get(index + 1) ?? null);
  const topRow = slots.slice(0, GRID_COLUMNS);
  const bottomRow = slots.slice(GRID_COLUMNS, SLOT_COUNT);

  function renderSlot(film: PublishedRankingFilm | null, index: number) {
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
  }

  return (
    <View style={styles.grid}>
      <View style={styles.row}>{topRow.map((film, index) => renderSlot(film, index))}</View>
      <View style={styles.row}>{bottomRow.map((film, index) => renderSlot(film, index + GRID_COLUMNS))}</View>
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    grid: {
      gap: 4
    },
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

export const SEARCH_GRID_POSTER_WIDTH = 44;
