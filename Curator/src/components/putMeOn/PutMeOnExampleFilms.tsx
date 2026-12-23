import { useMemo } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { fonts, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing } from "../../theme";
import type { TmdbSearchResult } from "../../types";

type PutMeOnExampleFilmsProps = {
  films: TmdbSearchResult[];
  /** Put-on responses — same size as examples, with accent outline. */
  responseFilms?: TmdbSearchResult[];
  responseExtraCount?: number;
  onOpenFilm?: (film: TmdbSearchResult) => void;
};

const POSTER_WIDTH = 34;

export function PutMeOnExampleFilms({
  films,
  responseFilms = [],
  responseExtraCount = 0,
  onOpenFilm
}: PutMeOnExampleFilmsProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const height = posterHeight(POSTER_WIDTH);
  const showResponses = responseFilms.length > 0 || responseExtraCount > 0;
  const showExamples = films.length > 0;

  if (!showResponses && !showExamples) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>
        {showResponses ? <Text style={styles.labelAccent}>Put on you</Text> : null}
        {showResponses && showExamples ? " · " : null}
        {showExamples ? "In the vein of" : null}
      </Text>
      <View style={styles.row}>
        {responseFilms.map((film, index) => {
          const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;

          return (
            <Pressable
              // Index too: two friends can put on the same film.
              key={`response-${index}-${film.media_type}-${film.id}`}
              disabled={!onOpenFilm}
              onPress={() => onOpenFilm?.(film)}
              style={({ pressed }) => [
                styles.item,
                styles.itemAccent,
                onOpenFilm && pressed && styles.itemPressed
              ]}
            >
              {uri ? (
                <Image source={{ uri }} style={[styles.poster, { height }]} transition={220} />
              ) : (
                <View style={[styles.poster, styles.posterFallback, { height }]} />
              )}
            </Pressable>
          );
        })}
        {responseExtraCount > 0 ? (
          <View style={[styles.more, styles.itemAccent, { height }]}>
            <Text style={styles.moreText}>+{responseExtraCount}</Text>
          </View>
        ) : null}
        {films.map((film) => {
          const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;

          return (
            <Pressable
              key={`example-${film.media_type}-${film.id}`}
              disabled={!onOpenFilm}
              onPress={() => onOpenFilm?.(film)}
              style={({ pressed }) => [styles.item, onOpenFilm && pressed && styles.itemPressed]}
            >
              {uri ? (
                <Image source={{ uri }} style={[styles.poster, { height }]} transition={220} />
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
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      letterSpacing: 0.4,
      textTransform: "lowercase"
    },
    labelAccent: {
      color: colors.accent,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.xs
    },
    item: {
      borderRadius: POSTER_RADIUS,
      overflow: "hidden"
    },
    itemAccent: {
      borderColor: colors.accent,
      borderRadius: POSTER_RADIUS,
      borderWidth: 1.5,
      overflow: "hidden"
    },
    itemPressed: {
      opacity: 0.85
    },
    poster: {
      width: POSTER_WIDTH
    },
    posterFallback: {
      backgroundColor: colors.border
    },
    more: {
      alignItems: "center",
      backgroundColor: colors.background,
      justifyContent: "center",
      width: POSTER_WIDTH
    },
    moreText: {
      color: colors.muted,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    }
  });
}
