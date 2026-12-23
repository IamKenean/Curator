import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { formatStarRating } from "../lib/ratings";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme";
import { fonts, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing } from "../theme";
import type { FriendActivityFeedItem } from "../types";
import { UserAvatar } from "./UserAvatar";

type FriendActivityGridCellProps = {
  item: FriendActivityFeedItem;
  width: number;
  onProfilePress?: () => void;
};

export function FriendActivityGridCell({ item, width, onProfilePress }: FriendActivityGridCellProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const posterUri = item.tmdb?.poster_path ? `${posterBaseUrl}${item.tmdb.poster_path}` : undefined;
  const height = posterHeight(width);

  return (
    <View style={[styles.cell, { width }]}>
      <View style={[styles.posterWrap, { height }]}>
        {posterUri ? (
          <Image source={{ uri: posterUri }} style={[styles.poster, { width, height }]} transition={220} />
        ) : (
          <View style={[styles.poster, styles.posterFallback, { width, height }]}>
            <Text style={styles.fallbackText}>No Poster</Text>
          </View>
        )}
        <Pressable
          disabled={!onProfilePress}
          hitSlop={4}
          onPress={onProfilePress}
          style={styles.avatarBadge}
        >
          <UserAvatar
            user={{
              id: item.user_id,
              username: item.username,
              avatar_url: item.avatar_url,
              created_at: ""
            }}
            size={24}
          />
        </Pressable>
      </View>
      <Pressable disabled={!onProfilePress} onPress={onProfilePress}>
        <Text numberOfLines={1} style={styles.username}>
          @{item.username}
        </Text>
      </Pressable>
      <View style={styles.ratingRow}>
        <Ionicons name="star" size={10} color={colors.star} />
        <Text style={styles.rating}>{formatStarRating(Number(item.rating_value))}</Text>
      </View>
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    cell: {
      gap: spacing.xs
    },
    posterWrap: {
      position: "relative"
    },
    poster: {
      borderRadius: POSTER_RADIUS
    },
    posterFallback: {
      backgroundColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    fallbackText: {
      color: colors.muted,
      fontSize: 10,
      textAlign: "center"
    },
    avatarBadge: {
      borderColor: colors.card,
      borderRadius: 999,
      borderWidth: 2,
      bottom: -4,
      left: -4,
      position: "absolute"
    },
    username: {
      color: colors.text,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 14,
      marginTop: spacing.xs
    },
    ratingRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: 2
    },
    rating: {
      color: colors.star,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    }
  });
}
