import { useMemo } from "react";
import { Image } from "expo-image";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import type { ArenaFilmRef } from "../../../lib/rankingsArenaTypes";
import type { PublishedRanking } from "../../../lib/publishedRankings";
import { useTheme } from "../../../providers/ThemeProvider";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../../../theme";

import { UserAvatar } from "../../UserAvatar";

const FEATURED_POSTER_WIDTH = 34;

type FeaturedPublishedRankingRowProps = {
  ranking: PublishedRanking;
  onPress?: () => void;
  onOpenFilm?: (film: ArenaFilmRef) => void;
  onOpenProfile?: (userId: string) => void;
};

export function FeaturedPublishedRankingRow({
  ranking,
  onPress,
  onOpenFilm,
  onOpenProfile
}: FeaturedPublishedRankingRowProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const posterWidth = FEATURED_POSTER_WIDTH;
  const posterH = posterHeight(posterWidth);
  const films = ranking.films.slice().sort((a, b) => a.rank_position - b.rank_position);

  return (
    <View style={styles.wrap}>
      <Pressable
        disabled={!onPress}
        onPress={onPress}
        style={({ pressed }) => [styles.body, pressed && onPress && styles.pressed]}
      >
        <View style={styles.titleRow}>
          <Text numberOfLines={2} style={styles.title}>
            {ranking.title}
          </Text>
          <Pressable
            hitSlop={8}
            onPress={(event) => {
              event.stopPropagation();
              onOpenProfile?.(ranking.user_id);
            }}
            style={styles.avatarButton}
          >
            <UserAvatar
              user={{
                id: ranking.user_id,
                username: ranking.username,
                avatar_url: ranking.avatar_url ?? null,
                created_at: ""
              }}
              size={28}
            />
          </Pressable>
        </View>
        <ScrollView
          horizontal
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          style={styles.carouselBleed}
          contentContainerStyle={styles.posterRow}
        >
          {films.map((film) => {
            const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;

            return (
              <Pressable
                key={`${film.media_type}-${film.tmdb_id}`}
                onPress={(event) => {
                  event.stopPropagation();
                  onOpenFilm?.(film);
                }}
                style={styles.posterSlot}
              >
                {uri ? (
                  <Image source={{ uri }} style={[styles.poster, { width: posterWidth, height: posterH }]} transition={220} />
                ) : (
                  <View style={[styles.poster, styles.posterFallback, { width: posterWidth, height: posterH }]}>
                    <Text style={styles.posterFallbackText}>{film.title.slice(0, 1)}</Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      </Pressable>
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    wrap: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth
    },
    pressed: {
      opacity: 0.7
    },
    body: {
      gap: spacing.sm,
      paddingVertical: spacing.md
    },
    titleRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm,
      justifyContent: "space-between"
    },
    title: {
      ...type.uiMedium,
      color: colors.text,
      flex: 1,
      fontSize: 15,
      lineHeight: 19
    },
    avatarButton: {
      flexShrink: 0
    },
    carouselBleed: {
      marginHorizontal: -spacing.lg
    },
    posterRow: {
      gap: 2,
      paddingHorizontal: spacing.lg
    },
    posterSlot: {
      flexShrink: 0
    },
    poster: {
      borderRadius: POSTER_RADIUS
    },
    posterFallback: {
      backgroundColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    posterFallbackText: {
      ...type.ui,
      color: colors.muted,
      fontSize: 9
    }
  });
}
