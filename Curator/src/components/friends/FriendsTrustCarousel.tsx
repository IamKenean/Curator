import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import { trustColorForPercent } from "../../lib/trustColors";
import type { FriendsTrustCarouselItem } from "../../lib/friendsFeed";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { fonts, spacing } from "../../theme";
import { UserAvatar } from "../UserAvatar";

type FriendsTrustCarouselProps = {
  items: FriendsTrustCarouselItem[];
  onPressFriend: (friendId: string) => void;
};

const AVATAR_SIZE = 52;

export function FriendsTrustCarousel({ items, onPressFriend }: FriendsTrustCarouselProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const visibleItems = useMemo(() => {
    const byFriendId = new Map<string, FriendsTrustCarouselItem>();
    for (const item of items) {
      if (item.friend?.id && item.friend.username && !byFriendId.has(item.friend.id)) {
        byFriendId.set(item.friend.id, item);
      }
    }

    return [...byFriendId.values()];
  }, [items]);

  if (visibleItems.length === 0) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        {visibleItems.map((item) => {
          const trustColor =
            item.trustPercent != null ? trustColorForPercent(item.trustPercent, colors) : colors.muted;

          return (
            <Pressable
              key={item.friend.id}
              onPress={() => onPressFriend(item.friend.id)}
              style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
            >
              <View style={styles.avatarRing}>
                <UserAvatar profile={item.friend} size={AVATAR_SIZE} />
              </View>
              <Text style={[styles.trustPercent, { color: trustColor }]}>
                {item.trustPercent != null ? `${item.trustPercent}%` : "—"}
              </Text>
              <Text numberOfLines={1} style={styles.username}>
                @{item.friend.username}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    wrap: {
      gap: spacing.xs
    },
    scroll: {
      gap: spacing.md,
      paddingHorizontal: spacing.xs,
      paddingVertical: spacing.xs
    },
    chip: {
      alignItems: "center",
      gap: 4,
      width: 72
    },
    chipPressed: {
      opacity: 0.86
    },
    avatarRing: {
      borderColor: colors.accent,
      borderRadius: 999,
      borderWidth: 1.5,
      padding: 2
    },
    trustPercent: {
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    username: {
      color: colors.text,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      maxWidth: 72,
      textAlign: "center"
    }
  });
}
