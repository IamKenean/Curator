import { useMemo } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { formatStarRating } from "../lib/ratings";
import { HOME_HIERARCHY_ARCHIVE_WIDTH } from "../lib/homeHierarchyDemoSettings";
import { useHomeHierarchyDemo } from "../providers/HomeHierarchyDemoProvider";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { fonts, POSTER_ASPECT,
  POSTER_CARD_WIDTH,
  POSTER_RADIUS,
  posterBaseUrl,
  posterHeight,
  spacing } from "../theme";
import type { TmdbSearchResult, UserProfile } from "../types";
import { UserAvatar } from "./UserAvatar";

export const FEED_CARD_WIDTH = POSTER_CARD_WIDTH;
export const FEED_POSTER_ASPECT = POSTER_ASPECT;
export const FEED_POSTER_RADIUS = POSTER_RADIUS;

type FeedTitleCardProps = {
  tmdb?: TmdbSearchResult;
  caption?: string;
  subtitle?: string;
  meta?: string;
  avatarUrl?: string | null;
  user?: Pick<UserProfile, "username" | "avatar_url">;
  onPress?: () => void;
  onLongPress?: () => void;
};

export function FeedTitleCard({
  tmdb,
  caption,
  subtitle,
  meta,
  avatarUrl,
  user,
  onPress,
  onLongPress
}: FeedTitleCardProps) {
  const { colors } = useTheme();
  const hierarchyDemo = useHomeHierarchyDemo();
  const cardWidth = hierarchyDemo ? HOME_HIERARCHY_ARCHIVE_WIDTH : FEED_CARD_WIDTH;
  const styles = useMemo(() => createStyles(colors, cardWidth), [cardWidth, colors]);
  const posterUri = tmdb?.poster_path ? `${posterBaseUrl}${tmdb.poster_path}` : undefined;
  const height = posterHeight(cardWidth);
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }]
  }));
  const disabled = !onPress && !onLongPress;
  const line = (caption ?? [subtitle, meta].filter(Boolean).join(" · ")).trim();
  const faceUrl = avatarUrl ?? user?.avatar_url ?? null;

  function setPressed(pressed: boolean) {
    scale.value = withTiming(pressed ? 0.97 : 1, {
      duration: 120,
      easing: Easing.out(Easing.cubic)
    });
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[tmdb?.title, line].filter(Boolean).join(", ") || undefined}
      disabled={disabled}
      delayLongPress={320}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={styles.pressable}
    >
      <Animated.View style={[styles.card, animatedStyle]}>
        {posterUri ? (
          <Image source={{ uri: posterUri }} style={[styles.poster, { height }]} transition={220} />
        ) : (
          <View style={[styles.poster, styles.posterFallback, { height }]}>
            <Text style={styles.fallbackText}>No Poster</Text>
          </View>
        )}
        {line || faceUrl ? (
          <View style={styles.captionRow}>
            {faceUrl ? (
              <UserAvatar
                user={{ id: user?.username ?? "friend", username: user?.username ?? "friend", avatar_url: faceUrl, created_at: "" }}
                size={14}
              />
            ) : null}
            {line ? (
              <Text numberOfLines={1} style={styles.caption}>
                {line}
              </Text>
            ) : null}
          </View>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

export function TrustFriendCard({
  tmdb,
  username,
  avatarUrl,
  trustScore: _trustScore,
  rating,
  onPress,
  onLongPress
}: {
  tmdb?: TmdbSearchResult;
  username: string;
  avatarUrl: string | null;
  trustScore: number;
  rating: number;
  onPress?: () => void;
  onLongPress?: () => void;
}) {
  return (
    <FeedTitleCard
      tmdb={tmdb}
      caption={`${formatStarRating(rating)} ★`}
      avatarUrl={avatarUrl}
      user={{ username, avatar_url: avatarUrl }}
      onPress={onPress}
      onLongPress={onLongPress}
    />
  );
}

function createStyles(colors: ColorScheme, cardWidth: number) {
  return StyleSheet.create({
    pressable: {
      width: cardWidth
    },
    card: {
      gap: 4,
      width: cardWidth
    },
    poster: {
      borderRadius: FEED_POSTER_RADIUS,
      width: cardWidth
    },
    posterFallback: {
      backgroundColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    fallbackText: {
      color: colors.muted,
      fontSize: 10
    },
    captionRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.xs,
      minHeight: 16
    },
    caption: {
      color: colors.muted,
      flex: 1,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    }
  });
}
