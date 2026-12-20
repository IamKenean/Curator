import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../../src/components/AppText";
import { ContentSubTabs } from "../../src/components/ContentSubTabs";
import { FilmDetailModal } from "../../src/components/FilmDetailModal";
import { CreateListModal } from "../../src/components/lists/CreateListModal";
import { ListsPanel } from "../../src/components/lists/ListsPanel";
import { BackdropStillSheet } from "../../src/components/BackdropStillSheet";
import { ProfileLayoutSheet, ProfileQuoteSheet } from "../../src/components/ProfileStillSheets";
import { loadSeenSplashQuoteKeys, loadSplashQuotes } from "../../src/lib/splashQuotes";
import { MovieSearchModal } from "../../src/components/MovieSearchModal";
import { ProfileBackdropStrip } from "../../src/components/ProfileBackdropStrip";
import { RankingsPanel } from "../../src/components/rankings/RankingsPanel";
import { Screen } from "../../src/components/Screen";
import { SettingsModal } from "../../src/components/SettingsModal";
import { TabTopBar, TabTopBarSide, TabTopBarSpacer } from "../../src/components/TabTopBar";
import { UserAvatar } from "../../src/components/UserAvatar";
import { WatchlistPanel } from "../../src/components/WatchlistPanel";
import { SHOW_LISTS_IN_BETA } from "../../src/lib/betaFeatures";
import {
  createCuratorList,
  deleteCuratorList,
  getUserLists,
  hydrateListEntries,
  setListVisibility,
  updateCuratorList,
  type CreateCuratorListInput,
  type CuratorList
} from "../../src/lib/curatorLists";
import { formatStarRating, trustPhrase, trustSampleLine } from "../../src/lib/ratings";
import {
  getRecommendationStats,
  getSentRecommendations,
  getTrustScores,
  groupRecentSentByTitle
} from "../../src/lib/recommendations";
import { addToWatchlist, getWatchlist, removeFromWatchlist, type WatchlistItem } from "../../src/lib/watchlist";
import {
  EMPTY_SHOWCASE,
  getProfileShowcase,
  setProfileBackdropSlot,
  setProfileQuote,
  setProfileStillLayout,
  type ProfileBackdropSlot,
  type ProfileShowcase,
  type ProfileStillLayout
} from "../../src/lib/profileBackdrops";
import { preloadUserRankings } from "../../src/lib/rankingsPreload";
import { useAuth } from "../../src/providers/AuthProvider";
import { useTheme } from "../../src/providers/ThemeProvider";
import type { ColorScheme } from "../../src/theme";
import { POSTER_CARD_WIDTH, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../../src/theme";
import type { RatedRecommendation, TrustScore, TmdbSearchResult } from "../../src/types";
import { showError } from "../../src/components/Toast";

type ProfileSubTab = "Profile" | "Rankings" | "Lists" | "Watchlist";
const PROFILE_SUB_TABS: ProfileSubTab[] = SHOW_LISTS_IN_BETA
  ? ["Profile", "Rankings", "Lists", "Watchlist"]
  : ["Profile", "Rankings", "Watchlist"];
const RECENT_PUT_ONS_LIMIT = 8;
const AVATAR_SIZE = 48;
const FAVORITE_POSTER_WIDTH = 36;

type ProfileStyles = ReturnType<typeof createProfileStyles>;

function ProfileBill({
  sent,
  rated,
  responsesCount,
  onSent,
  onRated,
  onResponses,
  styles
}: {
  sent: number;
  rated: number;
  responsesCount: number;
  onSent: () => void;
  onRated: () => void;
  onResponses: () => void;
  styles: ProfileStyles;
}) {
  const items = [
    { key: "sent", count: sent, label: "sent", onPress: onSent },
    { key: "rated", count: rated, label: "rated", onPress: onRated },
    { key: "responses", count: responsesCount, label: responsesCount === 1 ? "reply" : "replies", onPress: onResponses }
  ];

  return (
    <View style={styles.billRow}>
      {items.map((item, index) => (
        <View key={item.key} style={styles.billItemWrap}>
          {index > 0 ? <Text style={styles.billDot}>·</Text> : null}
          <Pressable onPress={item.onPress} hitSlop={6} style={styles.billPress}>
            <Text style={styles.billCount}>{item.count}</Text>
            <Text style={styles.billLabel}>{item.label}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

function RecentPutOnPoster({
  item,
  waitingCount,
  styles,
  starColor,
  onPress
}: {
  item: RatedRecommendation;
  waitingCount: number;
  styles: ProfileStyles;
  starColor: string;
  onPress?: () => void;
}) {
  const posterUri = item.tmdb?.poster_path ? `${posterBaseUrl}${item.tmdb.poster_path}` : undefined;
  const rating = item.sender_rating ?? item.estimated_rating;
  const waitingLabel =
    waitingCount > 1 ? `Waiting (${waitingCount})` : waitingCount === 1 || !rating ? "Waiting" : null;

  return (
    <Pressable disabled={!onPress} onPress={onPress} style={styles.putOnItem}>
      {posterUri ? (
        <Image source={{ uri: posterUri }} style={styles.putOnPoster} />
      ) : (
        <View style={[styles.putOnPoster, styles.putOnPosterFallback]}>
          <Text style={styles.putOnPosterFallbackText}>No still</Text>
        </View>
      )}
      {waitingLabel ? (
        <Text style={styles.putOnPending}>{waitingLabel}</Text>
      ) : (
        <Text style={[styles.putOnRating, { color: starColor }]}>{formatStarRating(rating)}</Text>
      )}
    </Pressable>
  );
}

function favoriteFilmFromProfile(profile: ReturnType<typeof useAuth>["profile"]): TmdbSearchResult | null {
  if (!profile?.favorite_film_tmdb_id || !profile.favorite_film_media_type || !profile.favorite_film_title) {
    return null;
  }

  return {
    id: profile.favorite_film_tmdb_id,
    media_type: profile.favorite_film_media_type,
    title: profile.favorite_film_title,
    year: profile.favorite_film_year ?? "Unknown",
    poster_path: profile.favorite_film_poster_path ?? null,
    overview: null
  };
}

export default function ProfileScreen() {
  const router = useRouter();
  const { user, profile, signOut } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createProfileStyles(colors), [colors]);
  const [sent, setSent] = useState(0);
  const [rated, setRated] = useState(0);
  const [responsesCount, setResponsesCount] = useState(0);
  const [trustScores, setTrustScores] = useState<TrustScore[]>([]);
  const [recentPutOns, setRecentPutOns] = useState<RatedRecommendation[]>([]);
  const [lists, setLists] = useState<CuratorList[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<ProfileSubTab>("Profile");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [listFormOpen, setListFormOpen] = useState(false);
  const [editingList, setEditingList] = useState<CuratorList | null>(null);
  const [watchlistSearchOpen, setWatchlistSearchOpen] = useState(false);
  const [selectedFilm, setSelectedFilm] = useState<TmdbSearchResult | null>(null);
  const [backdrops, setBackdrops] = useState<ProfileShowcase>(EMPTY_SHOWCASE);
  const [layoutSheetOpen, setLayoutSheetOpen] = useState(false);
  const [quoteSheetOpen, setQuoteSheetOpen] = useState(false);
  const [lines, setLines] = useState<{ found: number; total: number } | null>(null);
  const [backdropSlotIndex, setBackdropSlotIndex] = useState<number | null>(null);
  const [backdropSearchOpen, setBackdropSearchOpen] = useState(false);
  const [backdropFilm, setBackdropFilm] = useState<TmdbSearchResult | null>(null);
  const recentSentGroups = useMemo(
    () => groupRecentSentByTitle(recentPutOns).slice(0, RECENT_PUT_ONS_LIMIT),
    [recentPutOns]
  );

  const load = useCallback(async () => {
    if (!user) {
      return;
    }

    try {
      const [stats, scores, sentRecs, userLists, watchlistItems, nextBackdrops] = await Promise.all([
        getRecommendationStats(user.id),
        getTrustScores(user.id),
        getSentRecommendations(user.id),
        SHOW_LISTS_IN_BETA ? getUserLists(user.id) : Promise.resolve([]),
        getWatchlist(user.id),
        getProfileShowcase(user.id)
      ]);
      setSent(stats.sent);
      setRated(stats.rated);
      setResponsesCount(stats.responses);
      setTrustScores(scores);
      setRecentPutOns(sentRecs);
      setLists(await Promise.all(userLists.map((list) => hydrateListEntries(list))));
      setWatchlist(watchlistItems);
      setBackdrops(nextBackdrops);
      void preloadUserRankings(user.id);
      void Promise.all([loadSplashQuotes(), loadSeenSplashQuoteKeys()])
        .then(([quotes, seen]) => setLines({ found: Math.min(seen.length, quotes.length), total: quotes.length }))
        .catch(() => setLines(null));
    } catch (error) {
      showError("Could not load profile", (error as Error).message);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  function handleSubTab(tab: ProfileSubTab) {
    setActiveSubTab(tab);
  }

  async function handleSaveList(input: CreateCuratorListInput) {
    if (!user) {
      return;
    }

    try {
      if (editingList) {
        await updateCuratorList(user.id, editingList.id, input);
      } else {
        await createCuratorList(user.id, input);
      }
      setEditingList(null);
      await load();
    } catch (error) {
      showError(editingList ? "Could not save list" : "Could not create list", (error as Error).message);
      throw error;
    }
  }

  function openCreateList() {
    setEditingList(null);
    setListFormOpen(true);
  }

  function openList(listId: string) {
    router.push({ pathname: "/list/[id]", params: { id: listId } });
  }

  function handleListLongPress(list: CuratorList) {
    if (!user || list.owner_id !== user.id) {
      return;
    }

    Alert.alert(list.name, "Hold actions", [
      {
        text: "Edit list",
        onPress: () => {
          setEditingList(list);
          setListFormOpen(true);
        }
      },
      {
        text: list.visibility === "public" ? "Make friends only" : "Make public",
        onPress: () => {
          void setListVisibility(user.id, list.id, list.visibility === "public" ? "friends" : "public")
            .then(() => load())
            .catch((error: Error) => Alert.alert("Could not update visibility", error.message));
        }
      },
      {
        text: "Delete list",
        style: "destructive",
        onPress: () => {
          Alert.alert("Delete list?", "This cannot be undone.", [
            { text: "Cancel", style: "cancel" },
            {
              text: "Delete",
              style: "destructive",
              onPress: () => {
                void deleteCuratorList(user.id, list.id)
                  .then(() => load())
                  .catch((error: Error) => Alert.alert("Could not delete list", error.message));
              }
            }
          ]);
        }
      },
      { text: "Cancel", style: "cancel" }
    ]);
  }

  function openWatchlistSearch() {
    setWatchlistSearchOpen(true);
  }

  async function handleAddToWatchlist(item: TmdbSearchResult) {
    if (!user) {
      return;
    }

    try {
      await addToWatchlist(user.id, item);
      setWatchlistSearchOpen(false);
      await load();
    } catch (error) {
      showError("Could not add to watchlist", (error as Error).message);
    }
  }

  async function handleRemoveFromWatchlist(item: WatchlistItem) {
    if (!user) {
      return;
    }

    try {
      await removeFromWatchlist(user.id, item);
      await load();
    } catch (error) {
      showError("Could not remove from watchlist", (error as Error).message);
    }
  }

  function openBackdropSlot(index: number) {
    setBackdropSlotIndex(index);
    setBackdropSearchOpen(true);
  }

  function handleBackdropFilm(item: TmdbSearchResult) {
    setBackdropSearchOpen(false);
    setBackdropFilm(item);
  }

  async function handleBackdropStill(path: string) {
    if (!user || backdropSlotIndex == null || !backdropFilm) {
      return;
    }

    try {
      const next = await setProfileBackdropSlot(user.id, backdropSlotIndex, {
        tmdbId: backdropFilm.id,
        mediaType: backdropFilm.media_type,
        title: backdropFilm.title,
        backdropPath: path
      });
      setBackdrops(next);
      setBackdropFilm(null);
      setBackdropSlotIndex(null);
    } catch (error) {
      showError("Could not save still", (error as Error).message);
    }
  }

  function openFilledBackdrop(index: number, slot: ProfileBackdropSlot) {
    setBackdropSlotIndex(index);
    setBackdropFilm({
      id: slot.tmdbId,
      media_type: slot.mediaType,
      title: slot.title,
      year: "Unknown",
      poster_path: null,
      overview: null
    });
  }

  function confirmBackdropSlot(index: number, slot: ProfileBackdropSlot) {
    Alert.alert(slot.title, "Change this still?", [
      {
        text: "Pick another film",
        onPress: () => openBackdropSlot(index)
      },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          if (!user) {
            return;
          }
          void setProfileBackdropSlot(user.id, index, null)
            .then(setBackdrops)
            .catch((error: Error) => Alert.alert("Could not remove still", error.message));
        }
      },
      { text: "Cancel", style: "cancel" }
    ]);
  }

  async function handleStillLayout(layout: ProfileStillLayout) {
    setLayoutSheetOpen(false);
    if (!user || layout === backdrops.layout) {
      return;
    }
    try {
      setBackdrops(await setProfileStillLayout(user.id, layout));
    } catch (error) {
      showError("Could not change layout", (error as Error).message);
    }
  }

  async function handleProfileQuote(quote: string | null) {
    setQuoteSheetOpen(false);
    if (!user) {
      return;
    }
    try {
      setBackdrops(await setProfileQuote(user.id, quote));
    } catch (error) {
      showError("Could not save line", (error as Error).message);
    }
  }

  const displayName = profile?.username ?? "curator";
  const favoriteFilm = favoriteFilmFromProfile(profile);

  return (
    <>
      <Screen
        fill
        scroll={activeSubTab !== "Rankings"}
        edges={["left", "right"]}
        contentContainerStyle={styles.screenContent}
        headerStyle={styles.screenHeader}
        header={
          <TabTopBar
            left={<TabTopBarSide icon="settings-outline" onPress={() => setSettingsOpen(true)} />}
            center={
              <ContentSubTabs
                tabs={PROFILE_SUB_TABS}
                activeTab={activeSubTab}
                onTabPress={handleSubTab}
                tone="quiet"
              />
            }
            right={
              SHOW_LISTS_IN_BETA && activeSubTab === "Lists" ? (
                <TabTopBarSide icon="add" onPress={openCreateList} />
              ) : activeSubTab === "Watchlist" ? (
                <TabTopBarSide icon="add" onPress={openWatchlistSearch} />
              ) : (
                <TabTopBarSpacer />
              )
            }
          />
        }
      >
        {SHOW_LISTS_IN_BETA && activeSubTab === "Lists" ? (
          <View style={styles.mainContent}>
            <ListsPanel
              lists={lists}
              currentUserId={user?.id}
              emptyTitle="No lists yet"
              emptyBody="Tap + to create your first curated list. Hold a list to edit or change visibility."
              onListPress={(list) => openList(list.id)}
              onListLongPress={handleListLongPress}
            />
          </View>
        ) : activeSubTab === "Watchlist" ? (
          <View style={styles.mainContent}>
            <WatchlistPanel
              items={watchlist}
              onItemPress={setSelectedFilm}
              onItemLongPress={(item) => void handleRemoveFromWatchlist(item)}
            />
          </View>
        ) : activeSubTab === "Rankings" ? (
          <View style={styles.rankingsPanel}>
            <RankingsPanel active />
          </View>
        ) : (
        <View style={styles.mainContent}>
          <View style={styles.identity}>
            <UserAvatar profile={profile} size={AVATAR_SIZE} />
            <View style={styles.identityCopy}>
              <Text style={styles.username} numberOfLines={1}>
                @{displayName}
              </Text>
              <Text style={styles.bio} numberOfLines={2}>
                {profile?.bio?.trim() || "Add a bio in settings."}
              </Text>
              <ProfileBill
                sent={sent}
                rated={rated}
                responsesCount={responsesCount}
                onSent={() => router.push("/sent")}
                onRated={() => router.push("/rated")}
                onResponses={() => router.push("/responses")}
                styles={styles}
              />
            </View>
            {favoriteFilm ? (
              <Pressable onPress={() => setSelectedFilm(favoriteFilm)} style={styles.favoriteHit}>
                {favoriteFilm.poster_path ? (
                  <Image
                    source={{ uri: `${posterBaseUrl}${favoriteFilm.poster_path}` }}
                    style={styles.favoritePoster}
                  />
                ) : (
                  <View style={[styles.favoritePoster, styles.putOnPosterFallback]}>
                    <Ionicons name="film-outline" size={14} color={colors.muted} />
                  </View>
                )}
              </Pressable>
            ) : null}
          </View>

          <ProfileBackdropStrip
            editable
            showcase={backdrops}
            onAdd={openBackdropSlot}
            onPressFilled={openFilledBackdrop}
            onLongPressFilled={confirmBackdropSlot}
            onEditQuote={() => setQuoteSheetOpen(true)}
            onChangeLayout={() => setLayoutSheetOpen(true)}
          />

          {lines ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Lines collected, ${lines.found} of ${lines.total}`}
              onPress={() => router.push("/lines" as Href)}
              style={({ pressed }) => [styles.ledgerRow, styles.linesRow, pressed && styles.ledgerRowPressed]}
            >
              <View style={styles.scoreCopy}>
                <Text style={styles.friend}>Lines collected</Text>
                <Text style={styles.scoreMeta}>Splash lines you’ve seen. Tap one to play it again.</Text>
              </View>
              <Text style={styles.trustLine}>
                {lines.found} of {lines.total}
              </Text>
              <Ionicons name="chevron-forward" size={14} color={colors.muted} />
            </Pressable>
          ) : null}

          <View style={styles.block}>
            <Text style={styles.kicker}>Trust</Text>
            {trustScores.length === 0 ? (
              <Text style={styles.emptyHint}>Rate a rec to start a ledger with a friend.</Text>
            ) : (
              <View style={styles.ledger}>
                {trustScores.map((score) => (
                  <Pressable
                    key={`${score.user_id}-${score.friend_id}`}
                    onPress={() => router.push({ pathname: "/user/[id]", params: { id: score.friend_id } })}
                    style={({ pressed }) => [styles.ledgerRow, pressed && styles.ledgerRowPressed]}
                  >
                    <View style={styles.scoreCopy}>
                      <Text style={styles.friend} numberOfLines={1}>
                        @{score.friend?.username ?? "unknown"}
                      </Text>
                      <Text style={styles.scoreMeta}>{trustSampleLine(score.total_recs)}</Text>
                    </View>
                    <Text style={styles.trustLine}>{trustPhrase(score.score, score.total_recs)}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          <View style={styles.block}>
            <View style={styles.putOnsHeader}>
              <Text style={styles.kicker}>Recently sent</Text>
              <Pressable onPress={() => router.push("/sent")} hitSlop={6}>
                <Text style={styles.fullBill}>See all</Text>
              </Pressable>
            </View>

            {recentSentGroups.length === 0 ? (
              <Pressable
                accessibilityRole="link"
                hitSlop={6}
                onPress={() => router.push("/(tabs)/send")}
                style={styles.emptyAction}
              >
                <Text style={styles.emptyHint}>Nothing sent yet.</Text>
                <Text style={styles.emptyActionText}>Put someone on</Text>
                <Ionicons name="arrow-forward" size={14} color={colors.accent} />
              </Pressable>
            ) : (
              <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.putOnsScroll}
              >
                {recentSentGroups.map((group) => (
                  <RecentPutOnPoster
                    key={`${group.item.media_type}-${group.item.tmdb_id}`}
                    item={group.item}
                    waitingCount={group.waitingCount}
                    styles={styles}
                    starColor={colors.star}
                    onPress={group.item.tmdb ? () => setSelectedFilm(group.item.tmdb!) : undefined}
                  />
                ))}
              </ScrollView>
            )}
          </View>
        </View>
        )}
      </Screen>

      <CreateListModal
        visible={listFormOpen}
        list={editingList}
        onClose={() => {
          setListFormOpen(false);
          setEditingList(null);
        }}
        onSubmit={handleSaveList}
      />

      <SettingsModal
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSignOut={signOut}
      />

      <MovieSearchModal
        visible={watchlistSearchOpen}
        subtitle="Add to watchlist"
        onClose={() => setWatchlistSearchOpen(false)}
        onSelect={(item) => void handleAddToWatchlist(item)}
      />

      <MovieSearchModal
        visible={backdropSearchOpen}
        subtitle="Pick a film, then a still."
        onClose={() => setBackdropSearchOpen(false)}
        onSelect={handleBackdropFilm}
      />

      {backdropFilm ? (
        <BackdropStillSheet
          visible
          title={backdropFilm.title}
          tmdbId={backdropFilm.id}
          mediaType={backdropFilm.media_type}
          selectedPath={
            backdropSlotIndex != null ? backdrops.slots[backdropSlotIndex]?.backdropPath ?? null : null
          }
          onClose={() => {
            setBackdropFilm(null);
            setBackdropSlotIndex(null);
          }}
          onSelect={(path) => void handleBackdropStill(path)}
        />
      ) : null}

      <ProfileLayoutSheet
        visible={layoutSheetOpen}
        layout={backdrops.layout}
        onSelect={(layout) => void handleStillLayout(layout)}
        onClose={() => setLayoutSheetOpen(false)}
      />
      {quoteSheetOpen && backdrops.slots[0] ? (
        <ProfileQuoteSheet
          visible
          filmTitle={backdrops.slots[0].title}
          quote={backdrops.quote}
          onSave={(quote) => void handleProfileQuote(quote)}
          onClose={() => setQuoteSheetOpen(false)}
        />
      ) : null}

      <FilmDetailModal
        visible={selectedFilm != null}
        title={selectedFilm}
        onClose={() => setSelectedFilm(null)}
      />
    </>
  );
}

function createProfileStyles(colors: ColorScheme) {
  return StyleSheet.create({
    screenHeader: {
      paddingHorizontal: spacing.sm
    },
    screenContent: {
      flexGrow: 1,
      gap: spacing.md,
      paddingBottom: spacing.lg,
      paddingHorizontal: spacing.sm,
      paddingTop: 0
    },
    mainContent: {
      flexGrow: 1,
      gap: spacing.lg,
      paddingTop: spacing.sm
    },
    rankingsPanel: {
      flex: 1,
      minHeight: 0
    },
    identity: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md
    },
    identityCopy: {
      flex: 1,
      gap: 4,
      minWidth: 0
    },
    kicker: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 11,
      letterSpacing: 0.6
    },
    username: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 17,
      minWidth: 0
    },
    bio: {
      ...type.quote,
      color: colors.muted,
      fontSize: 14,
      lineHeight: 19
    },
    favoriteHit: {
      flexShrink: 0
    },
    favoritePoster: {
      backgroundColor: colors.border,
      borderRadius: POSTER_RADIUS,
      height: posterHeight(FAVORITE_POSTER_WIDTH),
      width: FAVORITE_POSTER_WIDTH
    },
    block: {
      gap: spacing.xs
    },
    billRow: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap"
    },
    billItemWrap: {
      alignItems: "center",
      flexDirection: "row"
    },
    billPress: {
      alignItems: "baseline",
      flexDirection: "row",
      gap: 4
    },
    billDot: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      paddingHorizontal: spacing.xs
    },
    billCount: {
      ...type.uiMedium,
      color: colors.star,
      fontSize: 14
    },
    billLabel: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    },
    ledger: {
      gap: 2
    },
    ledgerRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm,
      paddingVertical: spacing.sm
    },
    linesRow: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth
    },
    ledgerRowPressed: {
      opacity: 0.88
    },
    scoreCopy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    friend: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 14
    },
    scoreMeta: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11
    },
    trustLine: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 17,
      textAlign: "right"
    },
    putOnsHeader: {
      alignItems: "baseline",
      flexDirection: "row",
      justifyContent: "space-between"
    },
    fullBill: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 12
    },
    emptyAction: {
      alignItems: "center",
      flexDirection: "row",
      gap: 6
    },
    emptyActionText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 13
    },
    emptyHint: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    putOnsScroll: {
      gap: spacing.sm
    },
    putOnItem: {
      gap: spacing.xs,
      width: POSTER_CARD_WIDTH
    },
    putOnPoster: {
      backgroundColor: colors.border,
      borderRadius: POSTER_RADIUS,
      height: posterHeight(POSTER_CARD_WIDTH),
      width: POSTER_CARD_WIDTH
    },
    putOnPosterFallback: {
      alignItems: "center",
      justifyContent: "center"
    },
    putOnPosterFallbackText: {
      ...type.ui,
      color: colors.muted,
      fontSize: 10,
      textAlign: "center"
    },
    putOnRating: {
      ...type.uiMedium,
      fontSize: 11
    },
    putOnPending: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11
    }
  });
}
