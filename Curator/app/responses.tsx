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
import { getSentRatedRecommendations } from "../src/lib/recommendations";
import { useSavedState } from "../src/lib/savedState";
import { useAuth } from "../src/providers/AuthProvider";
import { useTheme } from "../src/providers/ThemeProvider";
import type { ColorScheme } from "../src/theme";
import { spacing, type } from "../src/theme";
import type { RatedRecommendation, UserProfile } from "../src/types";
import { showError } from "../src/components/Toast";

const PREVIEW_LIMIT = 3;

type SortOption = "newest" | "oldest" | "rating_high" | "rating_low";

type ResponseStyles = ReturnType<typeof createStyles>;

function ResponseCard({ item, styles }: { item: RatedRecommendation; styles: ResponseStyles }) {
  const actual = item.rating?.rating_value ?? 0;
  const comparison = formatComparison(item.estimated_rating, actual);

  return (
    <View style={styles.card}>
      {item.tmdb ? <PosterCard item={item.tmdb} /> : null}
      <Text style={styles.friend}>@{item.to_user?.username ?? "Unknown"}</Text>
      {comparison ? (
        <>
          <Text style={styles.responseLine}>Your estimate: {formatStarRating(comparison.estimated)} ★</Text>
          <Text style={styles.responseLine}>
            Their rating: {formatStarRating(comparison.actual)} ★ {item.rating?.is_favorite ? "♥" : ""}
          </Text>
          <Text style={styles.diff}>{comparison.diffText}</Text>
        </>
      ) : (
        <Text style={styles.responseLine}>
          Their rating: {formatStarRating(actual)} ★ {item.rating?.is_favorite ? "♥" : ""}
        </Text>
      )}
      {item.rating?.notes ? (
        <View style={styles.noteRow}>
          <Text style={[styles.notes, styles.noteText]}>“{item.rating.notes}”</Text>
          <ReportButton
            userId={item.to_user_id}
            username={item.to_user?.username ?? "unknown"}
            contentType="review"
            contentId={item.id}
            excerpt={item.rating.notes}
            noun="note"
          />
        </View>
      ) : null}
    </View>
  );
}

const DEFAULT_SORT: SortOption = "newest";

export default function ResponsesScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [items, saveItems, loaded] = useSavedState<RatedRecommendation[]>(user ? `responses.${user.id}` : null, []);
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
      saveItems(await getSentRatedRecommendations(user.id));
    } catch (error) {
      showError("Could not load responses", (error as Error).message);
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
        const aDate = a.rating?.rated_at ?? a.created_at;
        const bDate = b.rating?.rated_at ?? b.created_at;
        return new Date(bDate).getTime() - new Date(aDate).getTime();
      }

      if (sortBy === "oldest") {
        const aDate = a.rating?.rated_at ?? a.created_at;
        const bDate = b.rating?.rated_at ?? b.created_at;
        return new Date(aDate).getTime() - new Date(bDate).getTime();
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
    <Screen edges={["left", "right", "bottom"]} header={<BackTopBar title="Responses" />}>
      {ready ? null : <HouseLights />}

      {ready && items.length === 0 ? (
        <EmptyState title="No responses yet" body="When friends rate your recommendations, comparisons show up here." />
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
          <ResponseCard item={item} styles={styles} />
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
  noteRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.sm
  },
  noteText: {
    flex: 1
  },
  friend: {
    ...type.uiMedium,
    color: colors.text,
    fontSize: 16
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
