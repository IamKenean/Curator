import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import { isLightSurface } from "../../../lib/colorUtils";
import { getTmdbTitleDetail } from "../../../lib/tmdb";
import type { ArenaRankedFilm } from "../../../lib/rankingsArenaTypes";
import { useTheme } from "../../../providers/ThemeProvider";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { fonts, backdropBaseUrl, posterBaseUrl, spacing } from "../../../theme";
import type { TmdbTitleDetail } from "../../../types";

export const FEATURED_RANK_CARD_WIDTH_FIRST = 200;
export const FEATURED_RANK_CARD_WIDTH = 164;
const HERO_HEIGHT_FIRST = 72;
const HERO_HEIGHT_DEFAULT = 60;

type FeaturedRankingFilmCardProps = {
  film: ArenaRankedFilm;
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

export function FeaturedRankingFilmCard({ film, onPress }: FeaturedRankingFilmCardProps) {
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

  const posterUri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;
  const backdropUri = detail?.backdrop_path ? `${backdropBaseUrl}${detail.backdrop_path}` : null;
  const yearLabel = film.year && film.year !== "Unknown" ? film.year : null;
  const overview = detail?.overview ?? "";

  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={[styles.card, { width: cardWidth }, isFirst && styles.cardFirst]}
    >
      <View style={styles.rankHeader}>
        <View style={styles.rankTitleGroup}>
          <Text style={[styles.rankText, isFirst && styles.rankTextFirst]}>#{film.rank_position}</Text>
          <View style={styles.titleGroup}>
            <Text numberOfLines={2} style={[styles.headerTitle, isFirst && styles.headerTitleFirst]}>
              {film.title}
            </Text>
            {yearLabel ? <Text style={styles.headerYear}>{yearLabel}</Text> : null}
          </View>
        </View>
      </View>

      <View style={[styles.hero, { height: heroHeight }]}>
        <View style={styles.bannerClip} pointerEvents="none">
          {backdropUri ? (
            <Image resizeMode="cover" source={{ uri: backdropUri }} style={styles.banner} />
          ) : posterUri ? (
            <Image resizeMode="cover" source={{ uri: posterUri }} style={styles.banner} blurRadius={12} />
          ) : (
            <View style={[styles.banner, styles.bannerFallback]} />
          )}
          <View style={styles.bannerShade} />
          {lightRoom ? null : <HeroFade backgroundColor={colors.card} height={heroHeight} />}
        </View>
      </View>

      <View style={styles.body}>
        {detail?.tagline ? (
          <Text numberOfLines={1} style={styles.tagline}>
            {detail.tagline.toUpperCase()}
          </Text>
        ) : null}
        {overview ? (
          <Text numberOfLines={isFirst ? 3 : 2} style={styles.overview}>
            {overview}
          </Text>
        ) : (
          <Text style={styles.overviewMuted}>No summary available yet.</Text>
        )}
      </View>
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 14,
      borderWidth: 1,
      overflow: "hidden"
    },
    cardFirst: {
      borderColor: colors.accent,
      borderWidth: 1.5
    },
    rankHeader: {
      alignItems: "center",
      backgroundColor: colors.background,
      flexDirection: "row",
      gap: spacing.sm,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.sm
    },
    rankTitleGroup: {
      alignItems: "center",
      flex: 1,
      flexDirection: "row",
      gap: spacing.sm,
      minWidth: 0
    },
    titleGroup: {
      flex: 1,
      gap: 1,
      minWidth: 0
    },
    headerTitle: {
      color: colors.text,
      fontSize: 13,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 16
    },
    headerTitleFirst: {
      fontSize: 15,
      lineHeight: 18
    },
    headerYear: {
      color: colors.muted,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    hero: {
      position: "relative"
    },
    bannerClip: {
      ...StyleSheet.absoluteFill,
      overflow: "hidden"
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
    rankText: {
      color: colors.text,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    rankTextFirst: {
      color: colors.accent,
      fontSize: 18
    },
    body: {
      gap: spacing.xs,
      paddingBottom: spacing.sm,
      paddingHorizontal: spacing.sm + 2,
      paddingTop: spacing.sm
    },
    tagline: {
      color: colors.muted,
      fontSize: 9,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      letterSpacing: 0.5
    },
    overview: {
      color: colors.text,
      fontSize: 11,
      lineHeight: 15
    },
    overviewMuted: {
      color: colors.muted,
      fontSize: 11,
      lineHeight: 15
    }
  });
}
