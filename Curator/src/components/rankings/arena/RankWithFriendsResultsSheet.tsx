import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import type {
  ArenaFilmRef,
  ArenaFriendRef,
  ArenaRankedFilm,
  RankWithFriendsPrompt
} from "../../../lib/rankingsArenaTypes";
import { useTheme } from "../../../providers/ThemeProvider";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { fonts, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing } from "../../../theme";
import { UserAvatar } from "../../UserAvatar";

export type FriendPromptRanking = {
  friend: ArenaFriendRef;
  rankings: ArenaRankedFilm[];
};

export type RankWithFriendsResult = {
  prompt: RankWithFriendsPrompt;
  yourRankings: ArenaRankedFilm[];
  friendRankings: FriendPromptRanking[];
};

type RankWithFriendsResultsSheetProps = {
  result: RankWithFriendsResult | null;
  visible: boolean;
  onClose: () => void;
  onOpenFilm: (film: ArenaFilmRef) => void;
  onOpenProfile: (userId: string) => void;
};

function hashSeed(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }
  return Math.abs(hash) || 1;
}

function shuffleFilms(films: ArenaFilmRef[], seed: number): ArenaRankedFilm[] {
  const next = [...films];
  let state = seed;

  for (let index = next.length - 1; index > 0; index -= 1) {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    const swapIndex = state % (index + 1);
    const current = next[index]!;
    next[index] = next[swapIndex]!;
    next[swapIndex] = current;
  }

  return next.map((film, index) => ({ ...film, rank_position: index + 1 }));
}

export function buildFriendPromptRankings(
  prompt: RankWithFriendsPrompt,
  friends: ArenaFriendRef[]
): FriendPromptRanking[] {
  const uniqueFriends = friends.filter(
    (friend, index, list) => list.findIndex((entry) => entry.user_id === friend.user_id) === index
  );

  return uniqueFriends.slice(0, 4).map((friend) => ({
    friend,
    rankings: shuffleFilms(prompt.films, hashSeed(`${prompt.id}:${friend.user_id}:${prompt.mode}`))
  }));
}

function RankingList({
  rankings,
  styles,
  onOpenFilm
}: {
  rankings: ArenaRankedFilm[];
  styles: ReturnType<typeof createStyles>;
  onOpenFilm: (film: ArenaFilmRef) => void;
}) {
  return (
    <View style={styles.rankingList}>
      {rankings.map((film) => {
        const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;
        return (
          <Pressable
            key={`${film.media_type}-${film.tmdb_id}`}
            onPress={() => onOpenFilm(film)}
            style={styles.rankingRow}
          >
            <Text style={styles.rank}>#{film.rank_position}</Text>
            {uri ? (
              <Image source={{ uri }} style={styles.poster} />
            ) : (
              <View style={[styles.poster, styles.posterFallback]}>
                <Text style={styles.posterFallbackText}>{film.title.slice(0, 1)}</Text>
              </View>
            )}
            <Text numberOfLines={2} style={styles.filmTitle}>
              {film.title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function RankWithFriendsResultsSheet({
  result,
  visible,
  onClose,
  onOpenFilm,
  onOpenProfile
}: RankWithFriendsResultsSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (!result) {
    return null;
  }

  const modeLabel = result.prompt.mode === "blind_rank" ? "Blind rank" : "Open rank";

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>{modeLabel} · Friends</Text>
              <Text numberOfLines={2} style={styles.title}>
                {result.prompt.title}
              </Text>
            </View>
            <Pressable hitSlop={8} onPress={onClose}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Your ranking</Text>
              <RankingList rankings={result.yourRankings} styles={styles} onOpenFilm={onOpenFilm} />
            </View>

            {result.friendRankings.map((entry) => (
              <View key={entry.friend.user_id} style={styles.section}>
                <Pressable onPress={() => onOpenProfile(entry.friend.user_id)} style={styles.friendHeader}>
                  <UserAvatar
                    user={{
                      id: entry.friend.user_id,
                      username: entry.friend.username,
                      avatar_url: entry.friend.avatar_url,
                      created_at: ""
                    }}
                    size={36}
                  />
                  <View style={styles.friendCopy}>
                    <Text style={styles.friendName}>@{entry.friend.username}</Text>
                    <Text style={styles.friendMeta}>
                      {result.prompt.mode === "blind_rank" ? "Blind ranking" : "Open ranking"}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={14} color={colors.muted} />
                </Pressable>
                <RankingList rankings={entry.rankings} styles={styles} onOpenFilm={onOpenFilm} />
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function createStyles(colors: ColorScheme) {
  const posterWidth = 40;
  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: "flex-end"
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.5)"
    },
    sheet: {
      backgroundColor: colors.background,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      maxHeight: "86%",
      paddingBottom: spacing.lg
    },
    header: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: spacing.md,
      justifyContent: "space-between",
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md
    },
    headerCopy: {
      flex: 1,
      gap: 4,
      minWidth: 0
    },
    eyebrow: {
      color: colors.accent,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    title: {
      color: colors.text,
      fontSize: 20,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      letterSpacing: -0.3,
      lineHeight: 24
    },
    close: {
      color: colors.accent,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    content: {
      gap: spacing.lg,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      paddingBottom: spacing.xl
    },
    section: {
      gap: spacing.sm
    },
    sectionLabel: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    friendHeader: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm
    },
    friendCopy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    friendName: {
      color: colors.text,
      fontSize: 15,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    friendMeta: {
      color: colors.muted,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    rankingList: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 14,
      borderWidth: 1,
      gap: spacing.xs,
      padding: spacing.sm
    },
    rankingRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm
    },
    rank: {
      color: colors.accent,
      fontSize: 13,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      width: 28
    },
    poster: {
      backgroundColor: colors.border,
      borderRadius: POSTER_RADIUS,
      height: posterHeight(posterWidth),
      width: posterWidth
    },
    posterFallback: {
      alignItems: "center",
      justifyContent: "center"
    },
    posterFallbackText: {
      color: colors.muted,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    filmTitle: {
      color: colors.text,
      flex: 1,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 18
    }
  });
}
