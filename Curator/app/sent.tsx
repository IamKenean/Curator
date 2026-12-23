import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../src/components/AppText";
import { TextAction } from "../src/components/TextAction";
import { EmptyState } from "../src/components/EmptyState";
import { PosterCard } from "../src/components/PosterCard";
import { HouseLights } from "../src/components/HouseLights";
import { Reveal } from "../src/components/Reveal";
import { Screen } from "../src/components/Screen";
import { BackTopBar } from "../src/components/TabTopBar";
import { SortChip, SortChipRow } from "../src/components/SortChip";
import { formatComparison, formatStarRating } from "../src/lib/ratings";
import { getSentRecommendations } from "../src/lib/recommendations";
import { useSavedState } from "../src/lib/savedState";
import { useAuth } from "../src/providers/AuthProvider";
import { useTheme } from "../src/providers/ThemeProvider";
import type { ColorScheme } from "../src/theme";
import { spacing, type } from "../src/theme";
import type { RatedRecommendation, UserProfile } from "../src/types";
import { showError } from "../src/components/Toast";

const PREVIEW_LIMIT = 3;

type SortOption = "newest" | "oldest" | "rating_high" | "rating_low";

type SentStyles = ReturnType<typeof createStyles>;

function SentRecommendationCard({ item, styles }: { item: RatedRecommendation; styles: SentStyles }) {
  const isWatched = item.status === "watched";
  const actual = item.rating?.rating_value ?? 0;
  const comparison = isWatched ? formatComparison(item.estimated_rating, actual) : null;

  return (
    <View style={styles.card}>
      {item.tmdb ? <PosterCard item={item.tmdb} /> : null}
      <View style={styles.meta}>
        <Text style={styles.recipient}>To @{item.to_user?.username ?? "Unknown"}</Text>
        {item.reason ? <Text style={styles.reason}>“{item.reason}”</Text> : null}
        {item.estimated_rating ? (
          <Text style={styles.estimate}>Your estimate: {formatStarRating(item.estimated_rating)} ★</Text>
        ) : null}
        {item.sender_rating ? (
          <Text style={styles.senderRating}>You rated it: {formatStarRating(item.sender_rating)} ★</Text>
        ) : null}
        <Text style={[styles.status, isWatched ? styles.statusWatched : styles.statusPending]}>
          {isWatched ? "Watched" : "Pending"}
        </Text>
      </View>
      {isWatched && item.rating ? (
        <View style={styles.response}>
          <Text style={styles.responseLine}>
            Their rating: {formatStarRating(actual)} ★ {item.rating.is_favorite ? "♥" : ""}
          </Text>
          {comparison ? <Text style={styles.diff}>{comparison.diffText}</Text> : null}
          {item.rating.notes ? <Text style={styles.notes}>“{item.rating.notes}”</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const DEFAULT_SORT: SortOption = "newest";

export default function SentScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [items, saveItems, loaded] = useSavedState<RatedRecommendation[]>(user ? `sent.${user.id}` : null, []);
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
      saveItems(await getSentRecommendations(user.id));
    } catch (error) {
      showError("Could not load sent recommendations", (error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [saveItems, user]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const recipients = useMemo(() => {
    const byId = new Map<string, UserProfile>();
    items.forEach((item) => {
      if (item.to_user) {
        byId.set(item.to_user.id, item.to_user);
      }
    });
    return [...byId.values()].sort((a, b) => a.username.localeCompare(b.username));
  }, [items]);

  const filteredItems = useMemo(() => {
    let list = friendFilter === "all" ? [...items] : items.filter((item) => item.to_user_id === friendFilter);

    list.sort((a, b) => {
      if (sortBy === "newest") {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }

      if (sortBy === "oldest") {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }

      const aRating = a.rating?.rating_value ?? -1;
      const bRating = b.rating?.rating_value ?? -1;

      if (sortBy === "rating_high") {
        return bRating - aRating;
      }

      const aSort = a.rating?.rating_value ?? Number.POSITIVE_INFINITY;
      const bSort = b.rating?.rating_value ?? Number.POSITIVE_INFINITY;
      return aSort - bSort;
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
    <Screen edges={["left", "right", "bottom"]} header={<BackTopBar title="Sent" />}>
      {ready ? null : <HouseLights />}

      {ready && items.length === 0 ? (
        <EmptyState title="Nothing sent yet" body="Recommendations you send to friends will show up here." />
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
            {recipients.map((recipient) => (
              <SortChip
                key={recipient.id}
                label={`@${recipient.username}`}
                selected={friendFilter === recipient.id}
                onPress={() => toggleFriend(recipient.id)}
              />
            ))}
          </SortChipRow>
        </View>
      ) : null}

      {ready && items.length > 0 && filteredItems.length === 0 ? (
        <EmptyState title="No matches" body="Try a different friend filter." />
      ) : null}

      {visibleItems.map((item, index) => (
        <Reveal key={item.id} index={index}>
          <SentRecommendationCard item={item} styles={styles} />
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
  recipient: {
    ...type.uiMedium,
    color: colors.text,
    fontSize: 16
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
  senderRating: {
    ...type.ui,
    color: colors.muted,
    fontSize: 14
  },
  status: {
    ...type.uiMedium,
    fontSize: 12
  },
  statusPending: {
    color: colors.muted
  },
  statusWatched: {
    color: colors.accent
  },
  response: {
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
    marginTop: spacing.xs,
    paddingTop: spacing.sm
  },
  responseLine: {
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
