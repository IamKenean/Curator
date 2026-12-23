import { useMemo } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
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
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        tmdb?.title,
        badgeLabel,
        recommendation.from_user?.username ? `from @${recommendation.from_user.username}` : null
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={onPress}
      style={[styles.card, { width }]}
    >
      <View>
        {posterUri ? (
          <Image source={{ uri: posterUri }} style={[styles.poster, { width, height }]} transition={220} />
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
      <View style={styles.stub}>
        <View style={[styles.notch, styles.notchLeft]} />
        <View style={[styles.notch, styles.notchRight]} />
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

/** Ticket-stub notch: a background-colored bite where the poster meets the stub. */
const NOTCH_SIZE = 8;

function createStyles(colors: ColorScheme, primary: boolean, fromSwap: boolean, fromPmo: boolean) {
  const borderColor = fromPmo ? colors.accent : fromSwap ? colors.text : colors.border;
  const borderWidth = fromSwap || fromPmo ? 1.5 : 1;

  return StyleSheet.create({
    card: {},
    poster: {
      borderColor,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      borderRadius: POSTER_RADIUS,
      borderWidth
    },
    stub: {
      alignItems: "center",
      backgroundColor: colors.card,
      borderBottomLeftRadius: POSTER_RADIUS,
      borderBottomRightRadius: POSTER_RADIUS,
      borderColor,
      borderTopWidth: 0,
      borderWidth,
      flexDirection: "row",
      gap: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm
    },
    notch: {
      backgroundColor: colors.background,
      borderRadius: NOTCH_SIZE / 2,
      height: NOTCH_SIZE,
      position: "absolute",
      top: -NOTCH_SIZE / 2,
      width: NOTCH_SIZE
    },
    notchLeft: {
      left: -NOTCH_SIZE / 2 - borderWidth
    },
    notchRight: {
      right: -NOTCH_SIZE / 2 - borderWidth
    },
    badge: {
      backgroundColor: "rgba(0,0,0,0.78)",
      left: spacing.xs,
      paddingHorizontal: 8,
      paddingVertical: 4,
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
      backgroundColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    posterFallbackText: {
      color: colors.muted,
      fontSize: 9
    },
    username: {
      ...type.ui,
      color: colors.muted,
      flex: 1,
      fontSize: primary ? 12 : 10
    }
  });
}
