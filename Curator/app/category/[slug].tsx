import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Dimensions, FlatList, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../src/components/AppText";
import { BookshelfPoster } from "../../src/components/BookshelfPoster";
import { EmptyState } from "../../src/components/EmptyState";
import { FilmDetailModal, filmTargetFromItem } from "../../src/components/FilmDetailModal";
import { RecommendationActionModal } from "../../src/components/RecommendationActionModal";
import { Screen } from "../../src/components/Screen";
import { SearchField } from "../../src/components/SearchField";
import { GridSkeleton } from "../../src/components/Skeletons";
import { SortChip, SortChipRow } from "../../src/components/SortChip";
import {
  HOME_CATEGORIES,
  isHomeCategorySlug,
  loadCategoryItems,
  sortBookshelfItems,
  type BookshelfItem,
  type CategorySortOption
} from "../../src/lib/homeCategories";
import { formatComparison } from "../../src/lib/ratings";
import { buildCalibrationAlertMessage } from "../../src/lib/calibrationEvents";
import { markRecommendationWatchedAndRate } from "../../src/lib/recommendations";
import { useAuth } from "../../src/providers/AuthProvider";
import { useMockData } from "../../src/providers/MockDataProvider";
import { useTheme } from "../../src/providers/ThemeProvider";
import type { ColorScheme } from "../../src/theme";
import { fonts, spacing } from "../../src/theme";
import type { Recommendation, TmdbSearchResult } from "../../src/types";
import { showError, showToast } from "../../src/components/Toast";

const NUM_COLUMNS = 4;
const GRID_GAP = spacing.sm;
const H_PADDING = spacing.lg;
const SCREEN_WIDTH = Dimensions.get("window").width;
const CELL_WIDTH = (SCREEN_WIDTH - H_PADDING * 2 - GRID_GAP * (NUM_COLUMNS - 1)) / NUM_COLUMNS;
const ALL_SENDERS = "__all_senders__";

export default function CategoryScreen() {
  const router = useRouter();
  const { slug, senderId } = useLocalSearchParams<{ slug: string; senderId?: string }>();
  const { user } = useAuth();
  const { revision } = useMockData();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [items, setItems] = useState<BookshelfItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [sortBy, setSortBy] = useState<CategorySortOption | null>(null);
  const [query, setQuery] = useState("");
  const [senderFilterOverride, setSenderFilterOverride] = useState<string | null>(null);
  const [selectedRecommendation, setSelectedRecommendation] = useState<
    (Recommendation & { tmdb?: TmdbSearchResult }) | null
  >(null);
  const [filmDetailTarget, setFilmDetailTarget] = useState<TmdbSearchResult | null>(null);

  const categorySlug = slug && isHomeCategorySlug(slug) ? slug : null;
  const config = categorySlug ? HOME_CATEGORIES[categorySlug] : null;
  const isInbox = categorySlug === "inbox";
  const senderParam = typeof senderId === "string" && senderId.length > 0 ? senderId : null;
  const senderFilter = senderFilterOverride === ALL_SENDERS ? null : senderFilterOverride ?? senderParam;

  const load = useCallback(async () => {
    if (!user || !config) {
      return;
    }

    setLoading(true);
    try {
      const loaded = await loadCategoryItems(user.id, config.slug);
      setItems(loaded);
    } catch (error) {
      showError("Could not load category", (error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [config, revision, user]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const activeSort = sortBy ?? config?.defaultSort ?? "rating_high";
  const inboxSenders = useMemo(() => {
    const bySender = new Map<string, { id: string; username: string; count: number }>();

    for (const item of items) {
      const recommendation = item.recommendation;
      if (!recommendation) {
        continue;
      }

      const id = recommendation.from_user_id;
      const existing = bySender.get(id);
      bySender.set(id, {
        id,
        username: recommendation.from_user?.username ?? "unknown",
        count: (existing?.count ?? 0) + 1
      });
    }

    return [...bySender.values()].sort((a, b) => a.username.localeCompare(b.username));
  }, [items]);
  const visibleItems = useMemo(() => {
    let next = items;

    if (isInbox && senderFilter) {
      next = next.filter((item) => item.recommendation?.from_user_id === senderFilter);
    }

    const trimmed = query.trim().toLowerCase();
    if (isInbox && trimmed) {
      next = next.filter((item) => {
        const recommendation = item.recommendation;
        const title = item.tmdb?.title.toLowerCase() ?? "";
        const sender = recommendation?.from_user?.username.toLowerCase() ?? "";
        const reason = recommendation?.reason?.toLowerCase() ?? "";

        return title.includes(trimmed) || sender.includes(trimmed) || reason.includes(trimmed);
      });
    }

    return next;
  }, [isInbox, items, query, senderFilter]);
  const sortedItems = useMemo(() => sortBookshelfItems(visibleItems, activeSort), [activeSort, visibleItems]);

  function toggleSort(optionId: CategorySortOption) {
    if (!config) {
      return;
    }

    setSortBy((current) => {
      const active = current ?? config.defaultSort;
      return active === optionId ? config.defaultSort : optionId;
    });
  }

  async function submitInboxRating(
    recommendation: Recommendation & { tmdb?: TmdbSearchResult },
    input: { stars: number; notes: string; isFavorite: boolean }
  ) {
    if (!user) {
      return;
    }

    const summary = await markRecommendationWatchedAndRate({
      recommendation,
      currentUserId: user.id,
      stars: input.stars,
      notes: input.notes,
      isFavorite: input.isFavorite
    });

    const comparison = formatComparison(recommendation.estimated_rating, input.stars);
    const hadEstimate = recommendation.estimated_rating != null && recommendation.estimated_rating > 0;
    if (comparison || summary || !hadEstimate) {
      showToast("Review sent", buildCalibrationAlertMessage({ comparison, summary, hadEstimate }));
    }

    closeRecommendationSheet();
    await load();
  }

  function closeRecommendationSheet() {
    setSelectedRecommendation(null);
    setFilmDetailTarget(null);
  }

  if (!config) {
    return (
      <Screen edges={["left", "right", "bottom"]} contentContainerStyle={styles.screenContent}>
        <EmptyState title="Unknown category" body="Go back and try again." />
      </Screen>
    );
  }

  return (
    <Screen scroll={false} fill edges={["left", "right", "bottom"]} contentContainerStyle={styles.screenContent}>
      <Stack.Screen
        options={{
          title: config.title,
          headerBackTitle: "",
          headerBackVisible: false,
          unstable_headerLeftItems: () => [
            {
              type: "custom",
              hidesSharedBackground: true,
              element: (
                <Pressable
                  accessibilityLabel="Go back"
                  accessibilityRole="button"
                  hitSlop={12}
                  onPress={() => router.back()}
                  style={styles.headerBackButton}
                >
                  <Text style={styles.headerBackText}>{"<"}</Text>
                </Pressable>
              )
            }
          ]
        }}
      />
      <View style={styles.wrap}>
        <View style={styles.sortSection}>
          <Text style={styles.subtitle}>{config.subtitle}</Text>
          {isInbox ? (
            <View style={styles.inboxControls}>
              <SearchField
                compact
                placeholder="Search title, sender, or note"
                value={query}
                onChangeText={setQuery}
                autoCapitalize="none"
                autoCorrect={false}
                clearButtonMode="while-editing"
              />
              {inboxSenders.length > 1 ? (
                <SortChipRow>
                  <SortChip label={`All (${items.length})`} selected={!senderFilter} onPress={() => setSenderFilterOverride(ALL_SENDERS)} />
                  {inboxSenders.map((sender) => (
                    <SortChip
                      key={sender.id}
                      label={`@${sender.username} (${sender.count})`}
                      selected={senderFilter === sender.id}
                      onPress={() => setSenderFilterOverride(senderFilter === sender.id ? ALL_SENDERS : sender.id)}
                    />
                  ))}
                </SortChipRow>
              ) : null}
              <Text style={styles.resultHint}>
                {sortedItems.length === items.length ? `${items.length} waiting` : `${sortedItems.length} of ${items.length} waiting`}
              </Text>
            </View>
          ) : null}
          <SortChipRow>
            {config.sortOptions.map((option) => (
              <SortChip
                key={option.id}
                label={option.label}
                selected={activeSort === option.id}
                onPress={() => toggleSort(option.id)}
              />
            ))}
          </SortChipRow>
        </View>

        {loading ? <GridSkeleton /> : null}

        {!loading && sortedItems.length === 0 ? (
          <EmptyState title="Nothing here yet" body="Check back when there's more activity." />
        ) : null}

        {!loading && sortedItems.length > 0 ? (
          <FlatList
            style={styles.list}
            data={sortedItems}
            keyExtractor={(item) => item.id}
            numColumns={NUM_COLUMNS}
            columnWrapperStyle={styles.row}
            contentContainerStyle={styles.gridContent}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <Pressable
                style={styles.cell}
                onPress={() => {
                  if (item.recommendation) {
                    setSelectedRecommendation(item.recommendation);
                  }
                }}
              >
                <BookshelfPoster tmdb={item.tmdb} subtitle={item.subtitle} meta={item.meta} width={CELL_WIDTH} />
              </Pressable>
            )}
          />
        ) : null}
      </View>

      <RecommendationActionModal
        visible={Boolean(selectedRecommendation) && !filmDetailTarget}
        recommendation={selectedRecommendation}
        tmdb={selectedRecommendation?.tmdb}
        onClose={closeRecommendationSheet}
        onWatchLater={closeRecommendationSheet}
        onSubmitRating={async (input) => {
          if (selectedRecommendation) {
            await submitInboxRating(selectedRecommendation, input);
          }
        }}
        onPosterPress={() => {
          if (selectedRecommendation) {
            setFilmDetailTarget(filmTargetFromItem(selectedRecommendation));
          }
        }}
      />

      <FilmDetailModal
        visible={Boolean(filmDetailTarget)}
        title={filmDetailTarget}
        onClose={() => setFilmDetailTarget(null)}
      />

    </Screen>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
  screenContent: {
    paddingTop: spacing.sm,
    paddingHorizontal: H_PADDING,
    paddingBottom: spacing.lg,
    gap: spacing.md
  },
  wrap: {
    flex: 1,
    gap: spacing.md
  },
  headerBackButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingRight: spacing.md
  },
  headerBackText: {
    color: colors.accent,
    fontSize: 30,
    fontWeight: "400",
    lineHeight: 32
  },
  sortSection: {
    flexGrow: 0,
    flexShrink: 0,
    gap: spacing.sm
  },
  inboxControls: {
    gap: spacing.sm
  },
  resultHint: {
    color: colors.muted,
    fontSize: 12,
    fontFamily: fonts.uiMedium,
    fontWeight: "400"
  },
  subtitle: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20
  },
  list: {
    flex: 1
  },
  gridContent: {
    gap: GRID_GAP,
    paddingBottom: spacing.xl * 2
  },
  row: {
    gap: GRID_GAP
  },
  cell: {
    width: CELL_WIDTH
  }
  });
}
