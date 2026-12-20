import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import {
  addToTop10,
  removeFromTop10,
  reorderTop10
} from "../../lib/userRankings";
import {
  clearRankingList,
  createUserCustomRankingList,
  deleteCustomRankingList,
  findCustomListId
} from "../../lib/userRankingLists";
import {
  DEFAULT_RANKING_LIST_TYPE,
  isCustomRankingListType,
  rankingListLabel
} from "../../lib/rankingListTypes";
import {
  getTitleRating,
  isRankingsUnlocked,
  RANKINGS_UNLOCK_RATING_COUNT,
  TOP_10_SIZE,
  upsertTitleRating
} from "../../lib/titleRatings";
import {
  fetchUserRankingsSnapshot,
  peekUserRankingsCache,
  preloadUserRankings,
  setUserRankingsCache,
  type UserRankingsSnapshot
} from "../../lib/rankingsPreload";
import { useAuth } from "../../providers/AuthProvider";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import { fonts, spacing } from "../../theme";
import type { RankingListType, TmdbSearchResult, UserRanking, UserRankingListMeta } from "../../types";
import { MovieSearchModal } from "../MovieSearchModal";
import { QuickRatingModal } from "../QuickRatingModal";
import {
  defaultPublishedRankingTitle,
  savePublishedRanking,
  userRankingsToPublishedFilms
} from "../../lib/publishedRankings";
import { PublishRankingSheet } from "./PublishRankingSheet";
import { RankingsListTypePicker } from "./RankingsListTypePicker";
import { RankingsUnlockGate } from "./RankingsUnlockGate";
import { Top10RankingList } from "./Top10RankingList";
import { showError, showToast } from "../Toast";

type RankingsPanelProps = {
  active?: boolean;
  onGoToInbox?: () => void;
  userId?: string;
  readOnly?: boolean;
};

function applySnapshot(
  snapshot: UserRankingsSnapshot,
  setters: {
    setBackendReady: (value: boolean) => void;
    setCustomLists: (value: UserRankingListMeta[]) => void;
    setRankings: (value: UserRanking[]) => void;
    setRatingCount: (value: number) => void;
    setUnlocked: (value: boolean) => void;
  }
) {
  setters.setBackendReady(snapshot.backendReady);
  setters.setCustomLists(snapshot.customLists);
  setters.setRankings(snapshot.rankings);
  setters.setRatingCount(snapshot.ratingCount);
  setters.setUnlocked(snapshot.unlocked);
}

export function RankingsPanel({
  active = true,
  onGoToInbox,
  userId: viewUserId,
  readOnly = false
}: RankingsPanelProps) {
  const { user, profile } = useAuth();
  const targetUserId = viewUserId ?? user?.id;
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const initialCache = targetUserId ? peekUserRankingsCache(targetUserId, DEFAULT_RANKING_LIST_TYPE) : null;
  const [loading, setLoading] = useState(false);
  const [backendReady, setBackendReady] = useState(initialCache?.backendReady ?? true);
  const [ratingCount, setRatingCount] = useState(initialCache?.ratingCount ?? 0);
  const [unlocked, setUnlocked] = useState(initialCache?.unlocked ?? false);
  const [rankings, setRankings] = useState<UserRanking[]>(initialCache?.rankings ?? []);
  const [searchOpen, setSearchOpen] = useState(false);
  const [ratingTarget, setRatingTarget] = useState<TmdbSearchResult | null>(null);
  const [pendingAdd, setPendingAdd] = useState<TmdbSearchResult | null>(null);
  const [listType, setListType] = useState<RankingListType>(DEFAULT_RANKING_LIST_TYPE);
  const [customLists, setCustomLists] = useState<UserRankingListMeta[]>(initialCache?.customLists ?? []);
  const [publishOpen, setPublishOpen] = useState(false);

  const applyCachedSnapshot = useCallback((snapshot: UserRankingsSnapshot) => {
    applySnapshot(snapshot, {
      setBackendReady,
      setCustomLists,
      setRankings,
      setRatingCount,
      setUnlocked
    });
  }, []);

  const load = useCallback(async () => {
    if (!targetUserId) {
      return;
    }

    const cached = peekUserRankingsCache(targetUserId, listType);
    const hasWarmCache = Boolean(cached);
    if (cached) {
      applyCachedSnapshot(cached);
    }

    if (!hasWarmCache) {
      setLoading(true);
    }

    try {
      const snapshot = await fetchUserRankingsSnapshot(targetUserId, listType, {
        readOnly,
        currentUserId: readOnly ? undefined : user?.id
      });
      applyCachedSnapshot(snapshot);
      if (!readOnly && user?.id === targetUserId) {
        setUserRankingsCache(targetUserId, listType, snapshot);
      }
    } catch (error) {
      showError("Could not load rankings", (error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [applyCachedSnapshot, listType, readOnly, targetUserId, user?.id]);

  useEffect(() => {
    if (!targetUserId) {
      return;
    }

    const cached = peekUserRankingsCache(targetUserId, listType);
    if (cached) {
      applyCachedSnapshot(cached);
    }
  }, [applyCachedSnapshot, listType, targetUserId]);

  useEffect(() => {
    if (!targetUserId || readOnly) {
      return;
    }

    if (user?.id === targetUserId) {
      void preloadUserRankings(targetUserId, listType);
    }
  }, [listType, readOnly, targetUserId, user?.id]);

  useEffect(() => {
    if (active) {
      void load();
    }
  }, [active, load]);

  const handleReorder = useCallback(
    async (next: UserRanking[]) => {
      if (!user || readOnly) {
        return;
      }

      // Only rows whose position changed get a new object, so the rest don't re-render.
      const optimistic = next.map((item, index) =>
        item.rank_position === index + 1 ? item : { ...item, rank_position: index + 1 }
      );
      setRankings(optimistic);

      try {
        await reorderTop10(
          user.id,
          optimistic.map((item) => ({
            tmdb_id: item.tmdb_id,
            media_type: item.media_type
          })),
          listType
        );
        // Keep the cache in step, or the next visit briefly shows the old order.
        const cached = peekUserRankingsCache(user.id, listType);
        if (cached) {
          setUserRankingsCache(user.id, listType, { ...cached, rankings: optimistic });
        }
      } catch (error) {
        showError("Could not reorder", (error as Error).message);
        await load();
      }
    },
    [listType, load, readOnly, user]
  );

  const handleRemove = useCallback(
    async (item: UserRanking) => {
      if (!user || readOnly) {
        return;
      }

      try {
        await removeFromTop10(user.id, item.tmdb_id, item.media_type, listType);
        await load();
      } catch (error) {
        showError("Could not remove", (error as Error).message);
      }
    },
    [listType, load, readOnly, user]
  );

  async function finalizeAdd(item: TmdbSearchResult) {
    if (!user) {
      return;
    }

    if (rankings.length >= TOP_10_SIZE) {
      showToast("Top 10 is full", "Remove a film before adding another.");
      return;
    }

    try {
      await addToTop10(user.id, { id: item.id, media_type: item.media_type }, listType);
      setPendingAdd(null);
      await load();
    } catch (error) {
      showError("Could not add to Top 10", (error as Error).message);
    }
  }

  async function handleSearchSelect(item: TmdbSearchResult) {
    if (!user) {
      return;
    }

    setSearchOpen(false);

    const existing = rankings.find(
      (ranking) => ranking.tmdb_id === item.id && ranking.media_type === item.media_type
    );
    if (existing) {
      showToast("Already ranked", `This film is already in your Top 10 ${rankingListLabel(listType, customLists)}.`);
      return;
    }

    const rating = await getTitleRating(user.id, item.id, item.media_type);
    if (!rating || rating.rating_value <= 0) {
      setPendingAdd(item);
      setRatingTarget(item);
      return;
    }

    await finalizeAdd(item);
  }

  async function handleRateBeforeAdd(input: { stars: number; isFavorite: boolean }) {
    if (!user || !ratingTarget) {
      return;
    }

    await upsertTitleRating(user.id, ratingTarget, input);
    setRatingCount((count) => Math.max(count, ratingCount + (count >= RANKINGS_UNLOCK_RATING_COUNT ? 0 : 1)));
    setUnlocked(await isRankingsUnlocked(user.id));

    const toAdd = pendingAdd ?? ratingTarget;
    setRatingTarget(null);
    await finalizeAdd(toAdd);
  }

  async function handleCreateList(name: string) {
    if (!user || readOnly) {
      return;
    }

    try {
      const created = await createUserCustomRankingList(user.id, name);
      setCustomLists((current) => [...current, created]);
      setListType(created.list_type);
    } catch (error) {
      showError("Could not create list", (error as Error).message);
      throw error;
    }
  }

  async function handleDeleteList(selectedListType: RankingListType) {
    if (!user || readOnly) {
      return;
    }

    try {
      if (isCustomRankingListType(selectedListType)) {
        const listId = findCustomListId(selectedListType);
        if (!listId) {
          return;
        }
        await deleteCustomRankingList(listId);
        setCustomLists((current) => current.filter((list) => list.id !== listId));
      } else {
        await clearRankingList(user.id, selectedListType);
      }

      if (listType === selectedListType) {
        setListType(DEFAULT_RANKING_LIST_TYPE);
        setRankings([]);
      }

      await load();
    } catch (error) {
      showError("Could not update list", (error as Error).message);
      throw error;
    }
  }

  if (!targetUserId) {
    return null;
  }

  if (!readOnly && !user) {
    return null;
  }

  if (!backendReady) {
    return (
      <View style={styles.wrap}>
        <Text style={styles.setupTitle}>Rankings setup needed</Text>
        <Text style={styles.setupBody}>
          Run `supabase/title-ratings.sql` and `supabase/user-rankings.sql` in Supabase SQL Editor, then reload.
        </Text>
      </View>
    );
  }

  if (!unlocked && !readOnly) {
    return (
      <>
        <RankingsUnlockGate
          ratingCount={ratingCount}
          onSearchRate={() => setSearchOpen(true)}
          onGoToInbox={onGoToInbox}
        />
        <MovieSearchModal
          visible={searchOpen}
          subtitle="Rate films to unlock your Top 10."
          onClose={() => setSearchOpen(false)}
          onSelect={(item) => void handleSearchSelect(item)}
        />
        <QuickRatingModal
          visible={Boolean(ratingTarget)}
          tmdb={ratingTarget}
          onClose={() => {
            setRatingTarget(null);
            setPendingAdd(null);
          }}
          onSubmit={handleRateBeforeAdd}
        />
      </>
    );
  }

  const emptySlots = readOnly ? 0 : Math.max(0, TOP_10_SIZE - rankings.length);
  const ownerLabel = readOnly ? "THEIR TOP 10" : "YOUR TOP 10";
  const publishTitleDefault = defaultPublishedRankingTitle(
    profile?.username ?? "you",
    listType,
    customLists
  );
  const publishFilms = userRankingsToPublishedFilms(rankings);

  async function handlePublish(input: { title: string; featured: boolean }) {
    if (!user) {
      return;
    }

    await savePublishedRanking({
      userId: user.id,
      username: profile?.username ?? "you",
      listType,
      title: input.title,
      films: publishFilms,
      featured: input.featured
    });
    showToast("Published", "Your ranking is live. Friends can find it in Rankings search.");
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.heading}>{ownerLabel}</Text>
          <RankingsListTypePicker
            value={listType}
            customLists={customLists}
            readOnly={readOnly}
            onChange={setListType}
            onCreateList={readOnly ? undefined : handleCreateList}
            onDeleteList={readOnly ? undefined : handleDeleteList}
          />
        </View>
        {!readOnly ? (
          <View style={styles.headerActions}>
            <Pressable
              disabled={rankings.length === 0}
              onPress={() => setPublishOpen(true)}
              style={[styles.publishButton, rankings.length === 0 && styles.headerButtonDisabled]}
            >
              <Text style={styles.publishButtonText}>Publish</Text>
            </Pressable>
            <Pressable onPress={() => setSearchOpen(true)} style={styles.addButton}>
              <Text style={styles.addButtonText}>+ Add film</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {loading && rankings.length === 0 ? (
        <Text style={styles.loading}>Loading rankings...</Text>
      ) : rankings.length === 0 && readOnly ? (
        <Text style={styles.loading}>No rankings in this list yet.</Text>
      ) : (
        <Top10RankingList
          items={rankings}
          emptySlots={emptySlots}
          readOnly={readOnly}
          onAddSlot={() => setSearchOpen(true)}
          onReorder={handleReorder}
          onRemove={handleRemove}
        />
      )}

      {!readOnly ? (
        <>
          <MovieSearchModal
            visible={searchOpen}
            subtitle={`Add a film to your Top 10 ${rankingListLabel(listType, customLists)}.`}
            onClose={() => setSearchOpen(false)}
            onSelect={(item) => void handleSearchSelect(item)}
          />

          <QuickRatingModal
            visible={Boolean(ratingTarget)}
            tmdb={ratingTarget}
            onClose={() => {
              setRatingTarget(null);
              setPendingAdd(null);
            }}
            onSubmit={handleRateBeforeAdd}
          />

          <PublishRankingSheet
            defaultTitle={publishTitleDefault}
            films={publishFilms}
            visible={publishOpen}
            onClose={() => setPublishOpen(false)}
            onPublish={handlePublish}
          />
        </>
      ) : null}
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    wrap: {
      flex: 1,
      gap: spacing.md
    },
    header: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm,
      justifyContent: "space-between",
      paddingHorizontal: spacing.sm
    },
    titleRow: {
      alignItems: "center",
      flex: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.xs,
      minWidth: 0
    },
    heading: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      letterSpacing: 0.8
    },
    headerActions: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.xs
    },
    publishButton: {
      backgroundColor: colors.text,
      borderColor: colors.text,
      borderRadius: 2,
      borderWidth: 1,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4
    },
    publishButtonText: {
      color: colors.background,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    headerButtonDisabled: {
      opacity: 0.45
    },
    addButton: {
      backgroundColor: "transparent",
      borderColor: colors.border,
      borderRadius: 2,
      borderWidth: 1,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4
    },
    addButtonText: {
      color: colors.text,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    loading: {
      color: colors.muted,
      fontSize: 13,
      paddingHorizontal: spacing.sm
    },
    setupTitle: {
      color: colors.text,
      fontSize: 18,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      paddingHorizontal: spacing.sm
    },
    setupBody: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18,
      paddingHorizontal: spacing.sm
    }
  });
}
