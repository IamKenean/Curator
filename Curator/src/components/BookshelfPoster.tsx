import { useMemo } from "react";
import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { fonts, POSTER_RADIUS, posterBaseUrlFor, posterHeight, spacing } from "../theme";
import type { TmdbSearchResult } from "../types";

type BookshelfPosterProps = {
  tmdb?: TmdbSearchResult;
  subtitle?: string;
  meta?: string;
  width: number;
};

export function BookshelfPoster({ tmdb, subtitle, meta, width }: BookshelfPosterProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const posterUri = tmdb?.poster_path ? `${posterBaseUrlFor(width)}${tmdb.poster_path}` : undefined;
  const height = posterHeight(width);

  return (
    <View style={[styles.card, { width }]}>
      {posterUri ? (
        <Image source={{ uri: posterUri }} style={[styles.poster, { width, height }]} transition={220} />
      ) : (
        <View style={[styles.poster, styles.fallback, { width, height }]}>
          <Text style={styles.fallbackText}>No Poster</Text>
        </View>
      )}
      {tmdb ? (
        <Text numberOfLines={2} style={styles.title}>
          {tmdb.title}
        </Text>
      ) : null}
      {subtitle ? (
        <Text numberOfLines={1} style={styles.subtitle}>
          {subtitle}
        </Text>
      ) : null}
      {meta ? (
        <Text numberOfLines={1} style={styles.meta}>
          {meta}
        </Text>
      ) : null}
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      gap: spacing.xs
    },
    poster: {
      borderRadius: POSTER_RADIUS
    },
    fallback: {
      backgroundColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    fallbackText: {
      color: colors.muted,
      fontSize: 10
    },
    title: {
      color: colors.text,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 14
    },
    subtitle: {
      color: colors.star,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    meta: {
      color: colors.muted,
      fontSize: 9,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    }
  });
}
