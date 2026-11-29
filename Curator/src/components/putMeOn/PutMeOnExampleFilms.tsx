import { useMemo } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { POSTER_RADIUS, posterBaseUrl, posterHeight, spacing } from "../../theme";
import type { TmdbSearchResult } from "../../types";

type PutMeOnExampleFilmsProps = {
  films: TmdbSearchResult[];
  onOpenFilm?: (film: TmdbSearchResult) => void;
};

const POSTER_WIDTH = 34;

export function PutMeOnExampleFilms({ films, onOpenFilm }: PutMeOnExampleFilmsProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const height = posterHeight(POSTER_WIDTH);

  if (films.length === 0) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>In the vein of</Text>
      <View style={styles.row}>
        {films.map((film) => {
          const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;

          return (
            <Pressable
              key={`${film.media_type}-${film.id}`}
              disabled={!onOpenFilm}
              onPress={() => onOpenFilm?.(film)}
              style={({ pressed }) => [styles.item, onOpenFilm && pressed && styles.itemPressed]}
            >
              {uri ? (
                <Image source={{ uri }} style={[styles.poster, { height }]} />
              ) : (
                <View style={[styles.poster, styles.posterFallback, { height }]} />
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    wrap: {
      gap: spacing.xs,
      marginTop: spacing.xs
    },
    label: {
      color: colors.muted,
      fontSize: 9,
      fontWeight: "600",
      letterSpacing: 0.4,
      textTransform: "lowercase"
    },
    row: {
      flexDirection: "row",
      gap: spacing.xs
    },
    item: {
      borderRadius: POSTER_RADIUS,
      overflow: "hidden"
    },
    itemPressed: {
      opacity: 0.85
    },
    poster: {
      backgroundColor: colors.border,
      width: POSTER_WIDTH
    },
    posterFallback: {
      backgroundColor: colors.border
    }
  });
}
