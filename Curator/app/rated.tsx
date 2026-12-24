import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../src/components/AppText";
import { TextAction } from "../src/components/TextAction";
import { EmptyState } from "../src/components/EmptyState";
import { ReportButton } from "../src/components/ReportButton";
import { PosterCard } from "../src/components/PosterCard";
import { HouseLights } from "../src/components/HouseLights";
import { Reveal } from "../src/components/Reveal";
import { Screen } from "../src/components/Screen";
import { BackTopBar } from "../src/components/TabTopBar";
import { SortChip, SortChipRow } from "../src/components/SortChip";
import { formatComparison, formatStarRating } from "../src/lib/ratings";
import { getUserRatedFilms } from "../src/lib/recommendations";
import { useSavedState } from "../src/lib/savedState";
import { useAuth } from "../src/providers/AuthProvider";
import { useTheme } from "../src/providers/ThemeProvider";
import type { ColorScheme } from "../src/theme";
import { spacing, type } from "../src/theme";
import type { UserProfile, UserRatedItem } from "../src/types";
import { showError } from "../src/components/Toast";

const PREVIEW_LIMIT = 3;

type SortOption = "newest" | "oldest" | "rating_high" | "rating_low";

type RatedStyles = ReturnType<typeof createStyles>;

function RatedRecommendationCard({ item, styles }: { item: UserRatedItem; styles: RatedStyles }) {
  const isSelf = item.rated_source === "self";
  const comparison = !isSelf ? formatComparison(item.estimated_rating, item.personal_rating) : null;

  return (
    <View style={styles.card}>
      {item.tmdb ? <PosterCard item={item.tmdb} /> : null}
      <View style={styles.meta}>
        {isSelf ? (
          <Text style={styles.sender}>Sent to @{item.to_user?.username ?? "Unknown"}</Text>
        ) : (
          <Text style={styles.sender}>From @{item.from_user?.username ?? "Unknown"}</Text>
        )}
        {item.reason ? (
          <View style={styles.noteRow}>
            <Text style={[styles.reason, styles.noteText]}>“{item.reason}”</Text>
            {item.from_user ? (
              <ReportButton
                userId={item.from_user.id}
                username={item.from_user.username}
                contentType="recommendation"
                contentId={item.id}
                excerpt={item.reason}
                noun="note"
              />
            ) : null}
          </View>
        ) : null}
        {!isSelf && item.estimated_rating ? (
          <Text style={styles.estimate}>Their estimate: {formatStarRating(item.estimated_rating)} ★</Text>
        ) : null}
        {comparison ? (
          <>
            <Text style={styles.ratingLine}>
              Your rating: {formatStarRating(comparison.actual)} ★ {item.rating?.is_favorite ? "♥" : ""}
            </Text>
            <Text style={styles.diff}>{comparison.diffText}</Text>
          </>
        ) : (
          <Text style={styles.ratingLine}>
            Your rating: {formatStarRating(item.personal_rating)} ★ {item.rating?.is_favorite ? "♥" : ""}
          </Text>
        )}
        {!isSelf && item.rating?.notes ? <Text style={styles.notes}>“{item.rating.notes}”</Text> : null}
      </View>
    </View>
  );
}

const DEFAULT_SORT: SortOption = "newest";

export default function RatedScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [items, saveItems, loaded] = useSavedState<UserRatedItem[]>(user ? `rated.${user.id}` : null, []);
  const [loading, setLoading] = useState(true);
  const ready = loaded || !loading;
  const [showAll, setShowAll] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [friendFilter, setFriendFilter] = useState("all");

  const load = useCallback(async () => {
    if (!user) {
      return;
    }

    setLoading(true);
    try {
      saveItems(await getUserRatedFilms(user.id));
    } catch (error) {
      showError("Could not load rated films", (error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [saveItems, user]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const friends = useMemo(() => {
    const byId = new Map<string, UserProfile>();
    items.forEach((item) => {
      const friend = item.rated_source === "self" ? item.to_user : item.from_user;
      if (friend) {
        byId.set(friend.id, friend);
      }
    });
    return [...byId.values()].sort((a, b) => a.username.localeCompare(b.username));
  }, [items]);

  const filteredItems = useMemo(() => {
    let list =
      friendFilter === "all"
        ? [...items]
        : items.filter((item) => {
            const friendId = item.rated_source === "self" ? item.to_user_id : item.from_user_id;
            return friendId === friendFilter;
          });

    list.sort((a, b) => {
      if (sortBy === "newest") {
        return new Date(b.rated_at_sort).getTime() - new Date(a.rated_at_sort).getTime();
      }

      if (sortBy === "oldest") {
        return new Date(a.rated_at_sort).getTime() - new Date(b.rated_at_sort).getTime();
      }

      if (sortBy === "rating_high") {
        return b.personal_rating - a.personal_rating;
      }

      return a.personal_rating - b.personal_rating;
    });

    return list;
  }, [friendFilter, items, sortBy]);

  const visibleItems = showAll ? filteredItems : filteredItems.slice(0, PREVIEW_LIMIT);
  const hasHiddenItems = filteredItems.length > PREVIEW_LIMIT;

  function toggleSort(option: SortOption) {
    setSortBy((current) => (current === option ? DEFAULT_SORT : option));
  }

  function toggleFriend(friendId: string) {
    setFriendFilter((current) => (current === friendId ? "all" : friendId));
  }

  return (
    <Screen edges={["left", "right", "bottom"]} header={<BackTopBar title="Rated" />}>
      {ready ? null : <HouseLights />}

      {ready && items.length === 0 ? (
        <EmptyState
          title="Nothing rated yet"
          body="Films you rate from friends, or when you send a recommendation with your own rating, show up here."
        />
      ) : null}

      {ready && items.length > 0 ? (
        <View style={styles.filters}>
          <Text style={styles.filterLabel}>Sort</Text>
          <SortChipRow>
            <SortChip label="Newest" selected={sortBy === "newest"} onPress={() => toggleSort("newest")} />
            <SortChip label="Oldest" selected={sortBy === "oldest"} onPress={() => toggleSort("oldest")} />
            <SortChip label="Highest rated" selected={sortBy === "rating_high"} onPress={() => toggleSort("rating_high")} />
            <SortChip label="Lowest rated" selected={sortBy === "rating_low"} onPress={() => toggleSort("rating_low")} />
          </SortChipRow>

          <Text style={styles.filterLabel}>Friend</Text>
          <SortChipRow>
            <SortChip label="All" selected={friendFilter === "all"} onPress={() => setFriendFilter("all")} />
            {friends.map((friend) => (
              <SortChip
                key={friend.id}
                label={`@${friend.username}`}
                selected={friendFilter === friend.id}
                onPress={() => toggleFriend(friend.id)}
              />
            ))}
          </SortChipRow>
        </View>
      ) : null}

      {ready && items.length > 0 && filteredItems.length === 0 ? (
        <EmptyState title="No matches" body="Try a different friend filter." />
      ) : null}

      {visibleItems.map((item, index) => (
        <Reveal key={`${item.media_type}-${item.tmdb_id}`} index={index}>
          <RatedRecommendationCard item={item} styles={styles} />
        </Reveal>
      ))}

      {ready && hasHiddenItems && !showAll ? (
        <TextAction label={`Show all ${filteredItems.length}`} icon="chevron-down" onPress={() => setShowAll(true)} />
      ) : null}

      {ready && hasHiddenItems && showAll ? (
        <TextAction label="Show less" icon="chevron-up" muted onPress={() => setShowAll(false)} />
      ) : null}
    </Screen>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
  filters: {
    gap: spacing.sm
  },
  filterLabel: {
    ...type.display,
    color: colors.muted,
    fontSize: 10,
    letterSpacing: 1.6,
    textTransform: "uppercase"
  },
  card: {
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
    paddingVertical: spacing.md
  },
  meta: {
    gap: spacing.xs
  },
  sender: {
    ...type.uiMedium,
    color: colors.text,
    fontSize: 16
  },
  noteRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.sm
  },
  noteText: {
    flex: 1
  },
  reason: {
    ...type.quote,
    color: colors.text,
    fontSize: 15,
    lineHeight: 22
  },
  estimate: {
    ...type.ui,
    color: colors.muted,
    fontSize: 14
  },
  ratingLine: {
    ...type.ui,
    color: colors.text,
    fontSize: 14
  },
  diff: {
    ...type.uiMedium,
    color: colors.star,
    fontSize: 13
  },
  notes: {
    ...type.quote,
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20
  },
  });
}
