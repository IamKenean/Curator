import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import { isLightSurface } from "../../lib/colorUtils";
import { timeAgoLabel } from "../../lib/friendsFeed";
import { formatStarRating } from "../../lib/ratings";
import { getTmdbBackdropStill } from "../../lib/tmdb";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import {
  POSTER_CARD_WIDTH,
  POSTER_RADIUS,
  backdropBaseUrl,
  posterBaseUrl,
  posterHeight,
  spacing,
  type
} from "../../theme";
import type { FriendActivityFeedItem, FriendsTop10Pick, TmdbSearchResult } from "../../types";
import { UserAvatar } from "../UserAvatar";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const REVIEW_STILL = 168;
const MAX_REVIEWS = 5;
const MAX_RATED = 8;
const MAX_TOP10 = 5;

type FriendsLedgerProps = {
  activity: FriendActivityFeedItem[];
  top10?: FriendsTop10Pick[];
  onOpenProfile: (userId: string) => void;
  onOpenFilm: (tmdb: TmdbSearchResult) => void;
};

type LovedGroup = {
  key: string;
  tmdb?: TmdbSearchResult;
  rating: number;
  friends: { user_id: string; username: string; avatar_url: string | null }[];
};

function isThisWeek(dateString: string) {
  return Date.now() - new Date(dateString).getTime() < WEEK_MS;
}

function activityKey(item: FriendActivityFeedItem) {
  return `${item.user_id}-${item.media_type}-${item.tmdb_id}-${item.rated_at}`;
}

function titleKey(item: { tmdb_id: number; media_type: string }) {
  return `${item.media_type}-${item.tmdb_id}`;
}

export function FriendsLedger({ activity, top10 = [], onOpenProfile, onOpenFilm }: FriendsLedgerProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const { reviews, loved, rated } = useMemo(() => {
    const sorted = [...activity].sort(
      (left, right) => new Date(right.rated_at).getTime() - new Date(left.rated_at).getTime()
    );
    const nextReviews = sorted.filter((item) => Boolean(item.notes?.trim())).slice(0, MAX_REVIEWS);
    const reviewKeys = new Set(nextReviews.map(activityKey));
    const lovedSource = sorted.filter(
      (item) => !reviewKeys.has(activityKey(item)) && item.rating_value >= 4 && isThisWeek(item.rated_at)
    );
    const groups = new Map<string, LovedGroup>();
    for (const item of lovedSource) {
      const key = titleKey(item);
      const existing = groups.get(key);
      const friend = { user_id: item.user_id, username: item.username, avatar_url: item.avatar_url };
      if (existing) {
        if (!existing.friends.some((entry) => entry.user_id === friend.user_id)) {
          existing.friends.push(friend);
        }
        existing.rating = Math.max(existing.rating, item.rating_value);
        existing.tmdb = existing.tmdb ?? item.tmdb;
        continue;
      }
      groups.set(key, { key, tmdb: item.tmdb, rating: item.rating_value, friends: [friend] });
    }
    const lovedKeys = new Set(lovedSource.map(activityKey));
    const nextRated = sorted
      .filter((item) => !reviewKeys.has(activityKey(item)) && !lovedKeys.has(activityKey(item)))
      .slice(0, MAX_RATED);
    return { reviews: nextReviews, loved: [...groups.values()], rated: nextRated };
  }, [activity]);

  const listPicks = top10.slice(0, MAX_TOP10);
  const empty = reviews.length === 0 && loved.length === 0 && rated.length === 0 && listPicks.length === 0;

  if (empty) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      {reviews.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.kicker}>Reviews</Text>
          {reviews.map((item) => (
            <ReviewCard
              key={activityKey(item)}
              item={item}
              styles={styles}
              onOpenFilm={onOpenFilm}
              onOpenProfile={onOpenProfile}
            />
          ))}
        </View>
      ) : null}

      {loved.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.kicker}>High ratings this week</Text>
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.lovedScroll}
          >
            {loved.map((group) => (
              <LovedCard
                key={group.key}
                group={group}
                styles={styles}
                onOpenFilm={onOpenFilm}
                onOpenProfile={onOpenProfile}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {rated.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.kicker}>Rated</Text>
          <View style={styles.bill}>
            {rated.map((item, index) => (
              <RatedPlaybill
                key={activityKey(item)}
                item={item}
                last={index === rated.length - 1}
                styles={styles}
                onOpenFilm={onOpenFilm}
                onOpenProfile={onOpenProfile}
              />
            ))}
          </View>
        </View>
      ) : null}

      {listPicks.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.kicker}>On a top 10</Text>
          {listPicks.map((pick) => (
            <Top10Card
              key={titleKey(pick)}
              pick={pick}
              styles={styles}
              onOpenFilm={onOpenFilm}
              onOpenProfile={onOpenProfile}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function ReviewCard({
  item,
  styles,
  onOpenFilm,
  onOpenProfile
}: {
  item: FriendActivityFeedItem;
  styles: ReturnType<typeof createStyles>;
  onOpenFilm: (tmdb: TmdbSearchResult) => void;
  onOpenProfile: (userId: string) => void;
}) {
  const { colors } = useTheme();
  const lightRoom = isLightSurface(colors.background);
  const posterUri = item.tmdb?.poster_path ? `${posterBaseUrl}${item.tmdb.poster_path}` : undefined;
  const [backdropPath, setBackdropPath] = useState<string | null>(null);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const backdropUri = !backdropFailed && backdropPath ? `${backdropBaseUrl}${backdropPath}` : null;
  const stillUri = backdropUri ?? posterUri;
  const note = item.notes?.trim() ?? "";

  useEffect(() => {
    setBackdropPath(null);
    setBackdropFailed(false);
    let cancelled = false;
    void getTmdbBackdropStill(item.tmdb_id, item.media_type)
      .then((path) => {
        if (!cancelled) {
          setBackdropPath(path);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBackdropFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [item.media_type, item.tmdb_id]);

  return (
    <View style={styles.card}>
      <Pressable
        disabled={!item.tmdb}
        onPress={() => item.tmdb && onOpenFilm(item.tmdb)}
        style={styles.screen}
      >
        {stillUri ? (
          <Image
            blurRadius={backdropUri ? 0 : 14}
            onError={() => {
              if (backdropUri) {
                setBackdropFailed(true);
              }
            }}
            contentFit="cover"
            source={{ uri: stillUri }}
            style={styles.still}
          />
        ) : (
          <View style={[styles.still, styles.stillEmpty]} />
        )}
        <View style={styles.screenShade} />
        <View style={[styles.screenCopy, lightRoom && styles.captionPlate]}>
          <Text style={styles.screenStars}>{formatStarRating(item.rating_value)} ★</Text>
          <Text numberOfLines={2} style={styles.screenTitle}>
            {item.tmdb?.title ?? "Untitled"}
          </Text>
        </View>
      </Pressable>

      <View style={styles.program}>
        <Pressable onPress={() => onOpenProfile(item.user_id)} style={styles.who}>
          <UserAvatar
            user={{
              id: item.user_id,
              username: item.username,
              avatar_url: item.avatar_url,
              created_at: ""
            }}
            size={28}
          />
          <View style={styles.programCopy}>
            <Text numberOfLines={1} style={styles.programName}>
              @{item.username}
            </Text>
            <Text style={styles.programWhen}>{timeAgoLabel(item.rated_at)}</Text>
          </View>
        </Pressable>
        <Text numberOfLines={5} style={styles.quote}>
          “{note}”
        </Text>
      </View>
    </View>
  );
}

function LovedCard({
  group,
  styles,
  onOpenFilm,
  onOpenProfile
}: {
  group: LovedGroup;
  styles: ReturnType<typeof createStyles>;
  onOpenFilm: (tmdb: TmdbSearchResult) => void;
  onOpenProfile: (userId: string) => void;
}) {
  const posterUri = group.tmdb?.poster_path ? `${posterBaseUrl}${group.tmdb.poster_path}` : undefined;
  const first = group.friends[0];

  return (
    <Pressable
      disabled={!group.tmdb}
      onPress={() => group.tmdb && onOpenFilm(group.tmdb)}
      style={styles.lovedCard}
    >
      {posterUri ? (
        <Image source={{ uri: posterUri }} style={styles.lovedPoster} />
      ) : (
        <View style={[styles.lovedPoster, styles.stillEmpty]} />
      )}
      <Text numberOfLines={2} style={styles.lovedTitle}>
        {group.tmdb?.title ?? "Untitled"}
      </Text>
      <Text style={styles.lovedStars}>{formatStarRating(group.rating)} ★</Text>
      {first ? (
        <Pressable onPress={() => onOpenProfile(first.user_id)} style={styles.lovedWho}>
          {group.friends.slice(0, 3).map((friend, index) => (
            <View key={friend.user_id} style={index > 0 ? styles.lovedAvatarOverlap : undefined}>
              <UserAvatar
                user={{
                  id: friend.user_id,
                  username: friend.username,
                  avatar_url: friend.avatar_url,
                  created_at: ""
                }}
                size={18}
              />
            </View>
          ))}
          <Text numberOfLines={1} style={styles.lovedName}>
            {group.friends.length === 1
              ? `@${first.username}`
              : `${group.friends.length} friends`}
          </Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

function RatedPlaybill({
  item,
  last,
  styles,
  onOpenFilm,
  onOpenProfile
}: {
  item: FriendActivityFeedItem;
  last: boolean;
  styles: ReturnType<typeof createStyles>;
  onOpenFilm: (tmdb: TmdbSearchResult) => void;
  onOpenProfile: (userId: string) => void;
}) {
  return (
    <Pressable
      onPress={() => item.tmdb && onOpenFilm(item.tmdb)}
      style={({ pressed }) => [styles.playbill, !last && styles.playbillRule, pressed && styles.pressed]}
    >
      <View style={styles.playbillMain}>
        <Text numberOfLines={2} style={styles.playbillTitle}>
          {item.tmdb?.title ?? "Untitled"}
        </Text>
        <Pressable onPress={() => onOpenProfile(item.user_id)} style={styles.playbillWho}>
          <UserAvatar
            user={{
              id: item.user_id,
              username: item.username,
              avatar_url: item.avatar_url,
              created_at: ""
            }}
            size={20}
          />
          <Text numberOfLines={1} style={styles.playbillName}>
            @{item.username}
          </Text>
          <Text style={styles.playbillWhen}>{timeAgoLabel(item.rated_at)}</Text>
        </Pressable>
      </View>
      <Text style={styles.playbillStars}>{formatStarRating(item.rating_value)}</Text>
    </Pressable>
  );
}

function Top10Card({
  pick,
  styles,
  onOpenFilm,
  onOpenProfile
}: {
  pick: FriendsTop10Pick;
  styles: ReturnType<typeof createStyles>;
  onOpenFilm: (tmdb: TmdbSearchResult) => void;
  onOpenProfile: (userId: string) => void;
}) {
  const posterUri = pick.tmdb?.poster_path ? `${posterBaseUrl}${pick.tmdb.poster_path}` : undefined;
  const ranks = [...pick.friends].sort((left, right) => left.rank_position - right.rank_position).slice(0, 3);

  return (
    <View style={styles.card}>
      <Pressable
        disabled={!pick.tmdb}
        onPress={() => pick.tmdb && onOpenFilm(pick.tmdb)}
        style={styles.top10Body}
      >
        {posterUri ? (
          <Image source={{ uri: posterUri }} style={styles.top10Poster} />
        ) : (
          <View style={[styles.top10Poster, styles.stillEmpty]} />
        )}
        <View style={styles.top10Copy}>
          <Text numberOfLines={2} style={styles.top10Title}>
            {pick.tmdb?.title ?? "Untitled"}
          </Text>
          {ranks.map((friend) => (
            <Pressable key={friend.friend_id} onPress={() => onOpenProfile(friend.friend_id)} style={styles.rankLine}>
              <Text style={styles.rankNo}>No. {friend.rank_position}</Text>
              <UserAvatar
                user={{
                  id: friend.friend_id,
                  username: friend.username,
                  avatar_url: friend.avatar_url,
                  created_at: ""
                }}
                size={18}
              />
              <Text numberOfLines={1} style={styles.rankName}>
                @{friend.username}
              </Text>
            </Pressable>
          ))}
        </View>
      </Pressable>
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    wrap: {
      gap: spacing.xl
    },
    section: {
      gap: spacing.md
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    card: {
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      overflow: "hidden"
    },
    screen: {
      height: REVIEW_STILL,
      justifyContent: "flex-end",
      overflow: "hidden"
    },
    still: {
      ...StyleSheet.absoluteFill
    },
    stillEmpty: {
      backgroundColor: colors.border
    },
    screenShade: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.28)"
    },
    screenCopy: {
      gap: 2,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    captionPlate: {
      backgroundColor: "#000"
    },
    screenStars: {
      ...type.ui,
      color: "rgba(255,255,255,0.72)",
      fontSize: 11,
      letterSpacing: 1.1
    },
    screenTitle: {
      ...type.display,
      color: "#fff",
      fontSize: 20,
      lineHeight: 24
    },
    program: {
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md
    },
    who: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm,
      minWidth: 0
    },
    programCopy: {
      flex: 1,
      gap: 1,
      minWidth: 0
    },
    programName: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 14
    },
    programWhen: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11
    },
    quote: {
      ...type.quote,
      color: colors.text,
      fontSize: 17,
      lineHeight: 24
    },
    lovedScroll: {
      gap: spacing.md,
      paddingRight: spacing.sm
    },
    lovedCard: {
      gap: spacing.xs,
      width: POSTER_CARD_WIDTH
    },
    lovedPoster: {
      backgroundColor: colors.border,
      borderRadius: POSTER_RADIUS,
      height: posterHeight(POSTER_CARD_WIDTH),
      width: POSTER_CARD_WIDTH
    },
    lovedTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13,
      lineHeight: 17
    },
    lovedStars: {
      ...type.uiMedium,
      color: colors.star,
      fontSize: 12
    },
    lovedWho: {
      alignItems: "center",
      flexDirection: "row",
      gap: 4
    },
    lovedAvatarOverlap: {
      marginLeft: -6
    },
    lovedName: {
      ...type.ui,
      color: colors.muted,
      flex: 1,
      fontSize: 11
    },
    bill: {
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth
    },
    playbill: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md
    },
    playbillRule: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth
    },
    playbillMain: {
      flex: 1,
      gap: spacing.xs,
      minWidth: 0
    },
    playbillTitle: {
      ...type.display,
      color: colors.text,
      fontSize: 18,
      lineHeight: 22
    },
    playbillWho: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.xs
    },
    playbillName: {
      ...type.uiMedium,
      color: colors.text,
      flexShrink: 1,
      fontSize: 13
    },
    playbillWhen: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11
    },
    playbillStars: {
      ...type.uiMedium,
      color: colors.star,
      fontSize: 16,
      paddingTop: 2
    },
    top10Body: {
      flexDirection: "row",
      gap: spacing.md,
      padding: spacing.md
    },
    top10Poster: {
      backgroundColor: colors.border,
      borderRadius: POSTER_RADIUS,
      height: posterHeight(64),
      width: 64
    },
    top10Copy: {
      flex: 1,
      gap: spacing.sm,
      minWidth: 0
    },
    top10Title: {
      ...type.display,
      color: colors.text,
      fontSize: 16,
      lineHeight: 20
    },
    rankLine: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.xs
    },
    rankNo: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 0.8,
      width: 44
    },
    rankName: {
      ...type.uiMedium,
      color: colors.text,
      flex: 1,
      fontSize: 13
    },
    pressed: {
      opacity: 0.88
    }
  });
}
