import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import { isLightSurface } from "../../../lib/colorUtils";
import { getTmdbTitleDetail } from "../../../lib/tmdb";
import type { ArenaRankedFilm } from "../../../lib/rankingsArenaTypes";
import { useTheme } from "../../../providers/ThemeProvider";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { POSTER_RADIUS, backdropBaseUrl, posterLargeBaseUrl, spacing, type } from "../../../theme";
import type { TmdbTitleDetail } from "../../../types";

export const FEATURED_RANK_CARD_WIDTH_FIRST = 200;
export const FEATURED_RANK_CARD_WIDTH = 164;
const HERO_HEIGHT_FIRST = 72;
const HERO_HEIGHT_DEFAULT = 60;

type FeaturedRankingFilmCardProps = {
  film: ArenaRankedFilm;
  /** First in the strip: no divider on its left. */
  first?: boolean;
  onPress?: () => void;
};

function HeroFade({ backgroundColor, height }: { backgroundColor: string; height: number }) {
  return (
    <LinearGradient
      colors={["transparent", backgroundColor]}
      locations={[0.2, 1]}
      pointerEvents="none"
      style={[fadeStyles.fade, { height: height * 0.9 }]}
    />
  );
}

const fadeStyles = StyleSheet.create({
  fade: {
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0
  }
});

export function FeaturedRankingFilmCard({ film, first = false, onPress }: FeaturedRankingFilmCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lightRoom = isLightSurface(colors.background);
  const [detail, setDetail] = useState<TmdbTitleDetail | null>(null);
  const isFirst = film.rank_position === 1;
  const cardWidth = isFirst ? FEATURED_RANK_CARD_WIDTH_FIRST : FEATURED_RANK_CARD_WIDTH;
  const heroHeight = isFirst ? HERO_HEIGHT_FIRST : HERO_HEIGHT_DEFAULT;

  useEffect(() => {
    let cancelled = false;
    void getTmdbTitleDetail(film.tmdb_id, film.media_type)
      .then((loaded) => {
        if (!cancelled) {
          setDetail(loaded);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDetail(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [film.media_type, film.tmdb_id]);

  const posterUri = film.poster_path ? `${posterLargeBaseUrl}${film.poster_path}` : undefined;
  const backdropUri = detail?.backdrop_path ? `${backdropBaseUrl}${detail.backdrop_path}` : null;
  const yearLabel = film.year && film.year !== "Unknown" ? film.year : null;
  const overview = detail?.overview ?? "";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`#${film.rank_position}, ${film.title}`}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        first && styles.cardFirst,
        { width: cardWidth },
        pressed && onPress && styles.pressed
      ]}
    >
      <View style={styles.rankHeader}>
        <Text style={[styles.rankText, isFirst && styles.rankTextFirst]}>{film.rank_position}</Text>
        <View style={styles.titleGroup}>
          <Text numberOfLines={2} style={[styles.headerTitle, isFirst && styles.headerTitleFirst]}>
            {film.title}
          </Text>
          {yearLabel ? <Text style={styles.headerYear}>{yearLabel}</Text> : null}
        </View>
      </View>

      <View style={[styles.hero, { height: heroHeight }]} pointerEvents="none">
        {backdropUri ? (
          <Image contentFit="cover" source={{ uri: backdropUri }} style={styles.banner} transition={220} />
        ) : posterUri ? (
          <Image contentFit="cover" source={{ uri: posterUri }} style={styles.banner} blurRadius={12} transition={220} />
        ) : (
          <View style={[styles.banner, styles.bannerFallback]} />
        )}
        <View style={styles.bannerShade} />
        {lightRoom ? null : <HeroFade backgroundColor={colors.background} height={heroHeight} />}
      </View>

      {overview ? (
        <Text numberOfLines={isFirst ? 3 : 2} style={styles.overview}>
          {overview}
        </Text>
      ) : (
        <Text style={styles.overviewMuted}>No summary yet</Text>
      )}
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      borderLeftColor: colors.border,
      borderLeftWidth: StyleSheet.hairlineWidth,
      gap: spacing.sm,
      paddingHorizontal: spacing.md
    },
    cardFirst: {
      borderLeftWidth: 0,
      paddingLeft: 0
    },
    pressed: {
      opacity: 0.7
    },
    rankHeader: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: spacing.sm
    },
    rankText: {
      ...type.display,
      color: colors.muted,
      fontSize: 18,
      fontVariant: ["tabular-nums"],
      lineHeight: 20
    },
    rankTextFirst: {
      color: colors.accent,
      fontSize: 24,
      lineHeight: 26
    },
    titleGroup: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    headerTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 14,
      lineHeight: 18
    },
    headerTitleFirst: {
      fontSize: 16,
      lineHeight: 20
    },
    headerYear: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    hero: {
      borderRadius: POSTER_RADIUS,
      overflow: "hidden",
      position: "relative"
    },
    banner: {
      ...StyleSheet.absoluteFill
    },
    bannerFallback: {
      backgroundColor: colors.border
    },
    bannerShade: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.2)"
    },
    overview: {
      ...type.ui,
      color: colors.text,
      fontSize: 12,
      lineHeight: 17
    },
    overviewMuted: {
      ...type.quote,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 17
    }
  });
}
