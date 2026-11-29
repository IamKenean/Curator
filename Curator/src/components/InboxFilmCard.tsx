import { useMemo } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { formatStarRating } from "../lib/ratings";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { posterBaseUrl, POSTER_RADIUS, posterHeight, spacing, type } from "../theme";
import type { Recommendation, TmdbSearchResult } from "../types";
import { UserAvatar } from "./UserAvatar";

type InboxFilmCardProps = {
  recommendation: Recommendation;
  tmdb?: TmdbSearchResult;
  width: number;
  onPress: () => void;
  primary?: boolean;
  /** Accent outline + Swap badge — same language as the film-swap inbox container. */
  fromSwap?: boolean;
  /** Accent outline + PMO request badge for put-me-on responses. */
  fromPmo?: boolean;
};

export function InboxFilmCard({
  recommendation,
  tmdb,
  width,
  onPress,
  primary = false,
  fromSwap = false,
  fromPmo = false
}: InboxFilmCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, primary, fromSwap, fromPmo),
    [colors, primary, fromSwap, fromPmo]
  );
  const posterUri = tmdb?.poster_path ? `${posterBaseUrl}${tmdb.poster_path}` : undefined;
  const height = posterHeight(width);
  const badgeLabel = fromSwap ? "Film swap" : fromPmo ? "PMO request" : null;

  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.card, { width }]}>
      <View>
        {posterUri ? (
          <Image source={{ uri: posterUri }} style={[styles.poster, { width, height }]} />
        ) : (
          <View style={[styles.poster, styles.posterFallback, { width, height }]}>
            <Text style={styles.posterFallbackText}>No Poster</Text>
          </View>
        )}
        {badgeLabel ? (
          <View style={[styles.badge, fromPmo && styles.badgePmo]}>
            <Text style={styles.badgeText}>{badgeLabel}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.senderRow}>
        <UserAvatar user={recommendation.from_user} size={14} />
        <Text numberOfLines={1} style={styles.username}>
          {[
            fromSwap ? "Swap" : fromPmo ? "Request" : null,
            `@${recommendation.from_user?.username ?? "unknown"}`,
            recommendation.sender_rating
              ? `${formatStarRating(recommendation.sender_rating)} ★`
              : recommendation.estimated_rating
                ? `${formatStarRating(recommendation.estimated_rating)} ★`
                : null
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>
    </Pressable>
  );
}

function createStyles(colors: ColorScheme, primary: boolean, fromSwap: boolean, fromPmo: boolean) {
  const borderColor = fromPmo ? colors.accent : fromSwap ? colors.text : colors.border;
  const borderWidth = fromSwap || fromPmo ? 1.5 : 1;

  return StyleSheet.create({
    card: {
      gap: spacing.xs
    },
    poster: {
      backgroundColor: colors.border,
      borderColor,
      borderRadius: POSTER_RADIUS,
      borderWidth
    },
    badge: {
      backgroundColor: "rgba(0,0,0,0.78)",
      left: spacing.xs,
      paddingHorizontal: 7,
      paddingVertical: 3,
      position: "absolute",
      top: spacing.xs
    },
    badgePmo: {
      backgroundColor: colors.accent
    },
    badgeText: {
      ...type.display,
      color: "#fff",
      fontSize: 9,
      letterSpacing: 1.1,
      textTransform: "uppercase"
    },
    posterFallback: {
      alignItems: "center",
      justifyContent: "center"
    },
    posterFallbackText: {
      color: colors.muted,
      fontSize: 9
    },
    senderRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.xs
    },
    username: {
      ...type.ui,
      color: colors.muted,
      flex: 1,
      fontSize: primary ? 12 : 10
    }
  });
}
