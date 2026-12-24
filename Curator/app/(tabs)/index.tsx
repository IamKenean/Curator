import { useFocusEffect, useRouter, type Href } from "expo-router";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { AddFriendsBanner, DimmedFeedOverlay } from "../../src/components/AddFriendsBanner";
import { ContentSubTabs } from "../../src/components/ContentSubTabs";
import { CalibrationJournalPanel } from "../../src/components/CalibrationJournalPanel";
import { FilmDetailModal, filmTargetFromItem } from "../../src/components/FilmDetailModal";
import { FilmSynopsisPreviewModal } from "../../src/components/FilmSynopsisPreviewModal";
import { FeedTitleCard, TrustFriendCard } from "../../src/components/FeedTitleCard";
import { FilmSwapInboxCard } from "../../src/components/FilmSwapInboxCard";
import { FilmSwapSelectSheet } from "../../src/components/FilmSwapSelectSheet";
import { FilmSearchPanel } from "../../src/components/search/FilmSearchPanel";
import { HomeFeedSetupBanner } from "../../src/components/HomeFeedSetupBanner";
import { HomeSection } from "../../src/components/HomeSection";
import { InboxFilmCard } from "../../src/components/InboxFilmCard";
import { InboxUpdateCard } from "../../src/components/InboxUpdateCard";
import { ListsPanel } from "../../src/components/lists/ListsPanel";
import { MockDataToggle } from "../../src/components/MockDataToggle";
import { SplashQuoteDevControls } from "../../src/components/SplashQuoteDevControls";
import { RankingsArenaFeed } from "../../src/components/rankings/arena/RankingsArenaFeed";
import { RecommendationActionModal } from "../../src/components/RecommendationActionModal";
import { Screen } from "../../src/components/Screen";
import { HouseLights } from "../../src/components/HouseLights";
import { SHOW_LISTS_IN_BETA } from "../../src/lib/betaFeatures";
import { getListsFeed, hydrateListEntries, type CuratorList } from "../../src/lib/curatorLists";
import { formatComparison, formatStarRating } from "../../src/lib/ratings";
import { buildCalibrationAlertMessage } from "../../src/lib/calibrationEvents";
import {
  isFilmSwapRecommendation,
  loadFilmSwap,
  respondToFilmSwapFromInbox,
  type FilmSwap
} from "../../src/lib/filmSwaps";
import { isPmoRequestRecommendation } from "../../src/lib/putMeOnRequests";
import { loadHomeFeed } from "../../src/lib/homeFeed";
import { getTmdbTitle } from "../../src/lib/tmdb";
import { getIncomingPendingRecommendations, markRecommendationWatchedAndRate } from "../../src/lib/recommendations";
import { addToWatchlist } from "../../src/lib/watchlist";
import { syncInboxNotifications } from "../../src/lib/notifications";
import { addStarterFriendsOnce, getFriendships } from "../../src/lib/social";
import { useAuth } from "../../src/providers/AuthProvider";
import { HOME_HIERARCHY_INBOX_WIDTH } from "../../src/lib/homeHierarchyDemoSettings";
import { hasSeenUpdateNotes, markUpdateNotesSeen } from "../../src/lib/updateNotes";
import { HomeHierarchyDemoProvider } from "../../src/providers/HomeHierarchyDemoProvider";
import { useMockData } from "../../src/providers/MockDataProvider";
import { useTheme } from "../../src/providers/ThemeProvider";
import type { ColorScheme } from "../../src/theme";
import { spacing } from "../../src/theme";
import { formatFriendsTop10Caption } from "../../src/lib/userRankings";
import type { HomeCategorySlug } from "../../src/lib/homeCategories";

import type { HomeFeed, Recommendation, TmdbSearchResult } from "../../src/types";
import { showError, showToast } from "../../src/components/Toast";

type HomeSubTab = "Films" | "Rankings" | "Lists" | "Journal" | "Search";
const HOME_SUB_TABS: HomeSubTab[] = SHOW_LISTS_IN_BETA
  ? ["Films", "Rankings", "Lists", "Journal", "Search"]
  : ["Films", "Rankings", "Journal", "Search"];

type HydratedRecommendation = Recommendation & {
  tmdb?: TmdbSearchResult;
};

const INBOX_GAP = spacing.sm;

const emptyFeed: HomeFeed = {
  friendsRatedHighly: [],
  popularThisWeek: [],
  newFromFriends: [],
  highTrustFriends: [],
  trustedRecommenders: [],
  tasteMatches: [],
  friendsTop10: []
};

type HomeSnapshot = {
  inbox: HydratedRecommendation[];
  feed: HomeFeed;
  friendCount: number;
};

function homeSnapshotKey(userId: string) {
  return `curator.home.snapshot.v1.${userId}`;
}

export default function HomeScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const { revision, mockDataEnabled } = useMockData();
  const hasSwapPicks = (profile?.swap_picks?.length ?? 0) > 0;
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [inbox, setInbox] = useState<HydratedRecommendation[]>([]);
  const [feed, setFeed] = useState<HomeFeed>(emptyFeed);
  const [memberLists, setMemberLists] = useState<CuratorList[]>([]);
  // null until we know, so the "find people" banner doesn't flash on launch.
  const [friendCount, setFriendCount] = useState<number | null>(null);
  const [homeFeedBackendReady, setHomeFeedBackendReady] = useState(true);
  const [activeSubTab, setActiveSubTab] = useState<HomeSubTab>("Films");
  const [loading, setLoading] = useState(true);
  // Until the feed is in, its sections would all claim to be empty.
  const [feedLoaded, setFeedLoaded] = useState(false);
  const [selectedRecommendation, setSelectedRecommendation] = useState<HydratedRecommendation | null>(null);
  const [filmDetailTarget, setFilmDetailTarget] = useState<TmdbSearchResult | null>(null);
  const [synopsisTarget, setSynopsisTarget] = useState<TmdbSearchResult | null>(null);
  const [showUpdateNote, setShowUpdateNote] = useState(false);
  const [inboxSwap, setInboxSwap] = useState<FilmSwap | null>(null);
  const [swapQueued, setSwapQueued] = useState(false);
  const [swapPaused, setSwapPaused] = useState(false);
  const [swapSheetOpen, setSwapSheetOpen] = useState(false);
  // Finished setup without saved picks: they said no to a swap then, but can join from here.
  const canJoinSwap = swapPaused || Boolean(profile?.onboarded_at && !hasSwapPicks);
  const showSwapCard = inboxSwap != null || swapQueued || canJoinSwap;
  // True once this session's own load has filled the inbox/feed; the saved snapshot must not overwrite it.
  const freshRef = useRef(false);

  // Show last session's Home instantly while the fresh load runs.
  useEffect(() => {
    if (!user?.id) {
      return;
    }
    let cancelled = false;
    void AsyncStorage.getItem(homeSnapshotKey(user.id)).then((raw) => {
      if (cancelled || freshRef.current || !raw) {
        return;
      }
      try {
        const snapshot = JSON.parse(raw) as HomeSnapshot;
        setInbox(snapshot.inbox);
        setFeed(snapshot.feed);
        setFeedLoaded(true);
        setFriendCount(snapshot.friendCount);
      } catch {
        // Corrupt snapshot: the live load fills Home anyway.
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) {
      setShowUpdateNote(false);
      return;
    }

    let cancelled = false;
    void hasSeenUpdateNotes(user.id).then((seen) => {
      if (!cancelled) {
        setShowUpdateNote(!seen);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const inboxCardWidth = HOME_HIERARCHY_INBOX_WIDTH;

  const shouldDimFeed = friendCount === 0 && !mockDataEnabled && !loading;
  const feedReady = feedLoaded || !loading;
  const hasFilmsContent =
    showUpdateNote ||
    showSwapCard ||
    inbox.length > 0 ||
    feed.friendsRatedHighly.length > 0 ||
    feed.popularThisWeek.length > 0 ||
    feed.newFromFriends.length > 0 ||
    feed.highTrustFriends.length > 0 ||
    feed.trustedRecommenders.length > 0 ||
    feed.tasteMatches.length > 0 ||
    feed.friendsTop10.length > 0;
  const load = useCallback(async () => {
    if (!user) {
      return;
    }

    setLoading(true);
    try {
      // Everything starts at once; each part shows as soon as it's ready.
      void loadFilmSwap(user.id, hasSwapPicks)
        .then((swapState) => {
          setInboxSwap(swapState.swap ?? null);
          setSwapQueued(Boolean(swapState.queued));
          setSwapPaused(Boolean(swapState.paused));
        })
        .catch(() => undefined);

      const acceptedIds = (friendships: Awaited<ReturnType<typeof getFriendships>>) =>
        friendships
          .filter((friendship) => friendship.status === "accepted")
          .map((friendship) => (friendship.user_id === user.id ? friendship.friend_id : friendship.user_id));
      const friendIdsPromise = getFriendships(user.id).then(async (friendships) => {
        let ids = acceptedIds(friendships);
        // Brand new, said yes to being introduced (that saves swap picks), and nobody to follow yet: add the most active people so the feed has something in it.
        if (ids.length === 0 && hasSwapPicks && !mockDataEnabled && (await addStarterFriendsOnce(user.id)) > 0) {
          ids = acceptedIds(await getFriendships(user.id));
          // The feed below started loading before these friends existed.
          void loadHomeFeed(user.id)
            .then((result) => setFeed(result.feed))
            .catch(() => undefined);
        }
        setFriendCount(ids.length);
        return ids;
      });

      const inboxPromise = getIncomingPendingRecommendations(user.id)
        .then((recommendations) =>
          Promise.all(
            recommendations.map(async (recommendation) => ({
              ...recommendation,
              tmdb: await getTmdbTitle(recommendation.tmdb_id, recommendation.media_type)
            }))
          )
        )
        .then((hydrated) => {
          freshRef.current = true;
          setInbox(hydrated);
          return hydrated;
        });

      const feedPromise = loadHomeFeed(user.id).then((result) => {
        freshRef.current = true;
        setFeed(result.feed);
        setFeedLoaded(true);
        setHomeFeedBackendReady(result.backendReady);
        return result;
      });

      const [friendIds, hydratedInbox, homeFeedResult] = await Promise.all([
        friendIdsPromise,
        inboxPromise,
        feedPromise
      ]);

      void AsyncStorage.setItem(
        homeSnapshotKey(user.id),
        JSON.stringify({ inbox: hydratedInbox, feed: homeFeedResult.feed, friendCount: friendIds.length } satisfies HomeSnapshot)
      ).catch(() => undefined);

      const listsFeed = SHOW_LISTS_IN_BETA ? await getListsFeed(user.id, friendIds) : [];
      setMemberLists(
        await Promise.all(
          listsFeed
            .filter((list) => list.owner_id !== user.id)
            .map((list) => hydrateListEntries(list))
        )
      );
      void syncInboxNotifications(hydratedInbox);
    } catch (error) {
      showError("Could not load home", (error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [user, revision, hasSwapPicks, mockDataEnabled]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  async function submitInboxRating(
    recommendation: HydratedRecommendation,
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

  function handleJoinSwap() {
    router.push({ pathname: "/onboarding", params: { mode: "swap" } } as Href);
  }

  function handleSwapCardPress() {
    if (canJoinSwap) {
      handleJoinSwap();
      return;
    }
    if (inboxSwap) {
      setSwapSheetOpen(true);
      return;
    }
    // Waiting for a match: let them change the films they're offering.
    handleJoinSwap();
  }

  function openCategory(slug: HomeCategorySlug) {
    router.push({ pathname: "/category/[slug]", params: { slug } });
  }

  function openList(listId: string) {
    router.push({ pathname: "/list/[id]", params: { id: listId } });
  }

  function openFriendsTab() {
    router.push("/(tabs)/friends");
  }

  function openFilmDetail(item: { tmdb_id: number; media_type: TmdbSearchResult["media_type"]; tmdb?: TmdbSearchResult }) {
    if (shouldDimFeed) {
      return;
    }

    setFilmDetailTarget(filmTargetFromItem(item));
  }

  function openSynopsis(tmdb?: TmdbSearchResult) {
    if (shouldDimFeed || !tmdb) {
      return;
    }

    void Haptics.selectionAsync();
    setSynopsisTarget(tmdb);
  }

  function sendFromSynopsis() {
    if (!synopsisTarget) {
      return;
    }

    const { id, media_type } = synopsisTarget;
    setSynopsisTarget(null);
    router.push({
      pathname: "/(tabs)/send",
      params: { tmdbId: String(id), mediaType: media_type }
    });
  }

  function closeRecommendationSheet() {
    setSelectedRecommendation(null);
    setFilmDetailTarget(null);
  }

  async function handleWatchLater() {
    if (!user || !selectedRecommendation?.tmdb) {
      closeRecommendationSheet();
      return;
    }

    await addToWatchlist(user.id, selectedRecommendation.tmdb);
    if (selectedRecommendation.film_swap_id) {
      await respondToFilmSwapFromInbox(selectedRecommendation.film_swap_id, selectedRecommendation.tmdb, "saved", null);
      void load();
    }
    showToast("Saved to watchlist", `${selectedRecommendation.tmdb.title} is on your watchlist.`);
    closeRecommendationSheet();
  }

  return (
    <Screen scroll edges={["top", "left", "right"]} contentContainerStyle={styles.screenContent}>
      <ContentSubTabs tabs={HOME_SUB_TABS} activeTab={activeSubTab} onTabPress={setActiveSubTab} tone="quiet" />

      {activeSubTab === "Films" ? (
        <>
      {friendCount === 0 ? <AddFriendsBanner onAddFriends={openFriendsTab} /> : null}

      {!homeFeedBackendReady ? <HomeFeedSetupBanner /> : null}

      {!feedReady && !hasFilmsContent ? (
        <HouseLights />
      ) : (
      <HomeHierarchyDemoProvider enabled>
      <View style={styles.feedSections}>
      <HomeSection
        tone="primary"
        title="Inbox"
        count={inbox.length + (showUpdateNote ? 1 : 0) + (showSwapCard ? 1 : 0)}
        emptyMessage={
          !loading && !showUpdateNote && !showSwapCard
            ? "Nobody's put you on yet."
            : undefined
        }
        onHeaderPress={inbox.length > 0 ? () => openCategory("inbox") : undefined}
      >
        {showUpdateNote || inbox.length > 0 || showSwapCard ? (
          <View style={styles.inboxLayout}>
            {showUpdateNote && user ? (
              <InboxUpdateCard
                userId={user.id}
                onDismiss={() => {
                  setShowUpdateNote(false);
                  void markUpdateNotesSeen(user.id);
                }}
              />
            ) : null}
            {inbox.length > 0 || showSwapCard ? (
              <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                style={styles.carouselBleed}
                contentContainerStyle={styles.inboxContent}
              >
                {showSwapCard ? (
                  <View style={styles.inboxItem}>
                    <FilmSwapInboxCard
                      swap={inboxSwap}
                      joinable={canJoinSwap}
                      myPicks={profile?.swap_picks ?? []}
                      width={inboxCardWidth}
                      onPress={handleSwapCardPress}
                    />
                  </View>
                ) : null}
                {inbox.map((item) => (
                  <View key={item.id} style={styles.inboxItem}>
                    <InboxFilmCard
                      recommendation={item}
                      tmdb={item.tmdb}
                      width={inboxCardWidth}
                      primary
                      fromSwap={isFilmSwapRecommendation(item)}
                      fromPmo={!isFilmSwapRecommendation(item) && isPmoRequestRecommendation(item)}
                      onPress={() => setSelectedRecommendation(item)}
                    />
                  </View>
                ))}
              </ScrollView>
            ) : null}
          </View>
        ) : null}
      </HomeSection>

      {!feedReady ? (
        <HouseLights />
      ) : (
      <DimmedFeedOverlay dimmed={shouldDimFeed}>
      <View style={styles.feedSections}>

      <HomeSection
        tone="archive"
        revealIndex={0}
        title="In Friends' Top 10"
        subtitle="Films your friends hold in their personal canon."
        emptyMessage="No friends have ranked films yet."
        onHeaderPress={shouldDimFeed ? undefined : () => openCategory("friends-top-10")}
        data={feed.friendsTop10}
        keyExtractor={(item) => `ft10-${item.media_type}-${item.tmdb_id}`}
        renderItem={(item) => (
          <FeedTitleCard
            tmdb={item.tmdb}
            caption={formatFriendsTop10Caption(item)}
            onPress={() => openFilmDetail(item)}
            onLongPress={() => openSynopsis(item.tmdb)}
          />
        )}
      />

      <HomeSection
        tone="archive"
        revealIndex={1}
        title="Friends Rated Highly"
        subtitle="Loved in your network — not sent to you yet."
        emptyMessage="No high ratings from friends yet."
        onHeaderPress={shouldDimFeed ? undefined : () => openCategory("friends-rated-highly")}
        data={feed.friendsRatedHighly}
        keyExtractor={(item) => `frh-${item.media_type}-${item.tmdb_id}`}
        renderItem={(item) => (
          <FeedTitleCard
            tmdb={item.tmdb}
            caption={
              item.avg_rating
                ? item.rating_count && item.rating_count > 1
                  ? `${formatStarRating(Number(item.avg_rating))} ★ · ${item.rating_count}`
                  : `${formatStarRating(Number(item.avg_rating))} ★`
                : undefined
            }
            onPress={() => openFilmDetail(item)}
            onLongPress={() => openSynopsis(item.tmdb)}
          />
        )}
      />

      <HomeSection
        tone="archive"
        revealIndex={2}
        title="Popular This Week"
        subtitle="Trending on Curator."
        emptyMessage="Nothing trending yet."
        onHeaderPress={shouldDimFeed ? undefined : () => openCategory("popular-this-week")}
        data={feed.popularThisWeek}
        keyExtractor={(item) => `pop-${item.media_type}-${item.tmdb_id}`}
        renderItem={(item) => (
          <FeedTitleCard
            tmdb={item.tmdb}
            caption={item.avg_rating ? `${formatStarRating(Number(item.avg_rating))} ★` : undefined}
            onPress={() => openFilmDetail(item)}
            onLongPress={() => openSynopsis(item.tmdb)}
          />
        )}
      />

      <HomeSection
        tone="archive"
        revealIndex={3}
        title="New From Friends"
        subtitle="Recently watched or rated in your network."
        emptyMessage="No recent friend activity yet."
        onHeaderPress={shouldDimFeed ? undefined : () => openCategory("new-from-friends")}
        data={feed.newFromFriends}
        keyExtractor={(item) => `nff-${item.user_id}-${item.media_type}-${item.tmdb_id}-${item.rated_at}`}
        renderItem={(item) => (
          <FeedTitleCard
            tmdb={item.tmdb}
            caption={`${formatStarRating(Number(item.rating_value))} ★`}
            avatarUrl={item.avatar_url}
            user={{ username: item.username, avatar_url: item.avatar_url }}
            onPress={() => openFilmDetail(item)}
            onLongPress={() => openSynopsis(item.tmdb)}
          />
        )}
      />

      <HomeSection
        tone="archive"
        revealIndex={4}
        title="Friends With High Trust Scores"
        subtitle="Your best taste matches and their latest picks."
        emptyMessage="Rate more recommendations to build trust scores."
        onHeaderPress={shouldDimFeed ? undefined : () => openCategory("high-trust-friends")}
        data={feed.highTrustFriends}
        keyExtractor={(item) => `htf-${item.friend_id}-${item.media_type}-${item.tmdb_id}`}
        renderItem={(item) => (
          <TrustFriendCard
            tmdb={item.tmdb}
            username={item.username}
            avatarUrl={item.avatar_url}
            trustScore={Number(item.trust_score)}
            rating={Number(item.rating_value)}
            onPress={() => openFilmDetail(item)}
            onLongPress={() => openSynopsis(item.tmdb)}
          />
        )}
      />

      <HomeSection
        tone="archive"
        revealIndex={5}
        title="From People With High Trust Scores"
        subtitle="Platform-wide picks from trusted recommenders."
        emptyMessage="Not enough trust data yet."
        onHeaderPress={shouldDimFeed ? undefined : () => openCategory("trusted-recommenders")}
        data={feed.trustedRecommenders}
        keyExtractor={(item) => `tr-${item.media_type}-${item.tmdb_id}`}
        renderItem={(item) => (
          <FeedTitleCard
            tmdb={item.tmdb}
            caption={item.avg_rating ? `${formatStarRating(Number(item.avg_rating))} ★` : undefined}
            onPress={() => openFilmDetail(item)}
            onLongPress={() => openSynopsis(item.tmdb)}
          />
        )}
      />

      <HomeSection
        tone="archive"
        revealIndex={6}
        title="From People With Your Taste"
        subtitle="Titles from users whose ratings match yours."
        emptyMessage="Rate a few titles to unlock taste matches."
        onHeaderPress={shouldDimFeed ? undefined : () => openCategory("taste-matches")}
        data={feed.tasteMatches}
        keyExtractor={(item) => `taste-${item.media_type}-${item.tmdb_id}`}
        renderItem={(item) => (
          <FeedTitleCard
            tmdb={item.tmdb}
            caption={
              item.match_score
                ? `${Math.round(Number(item.match_score) * 100)}% match`
                : item.avg_rating
                  ? `${formatStarRating(Number(item.avg_rating))} ★`
                  : undefined
            }
            onPress={() => openFilmDetail(item)}
            onLongPress={() => openSynopsis(item.tmdb)}
          />
        )}
      />

      </View>
      </DimmedFeedOverlay>
      )}
      </View>
      </HomeHierarchyDemoProvider>
      )}

      <MockDataToggle />
      <SplashQuoteDevControls />

        </>
      ) : SHOW_LISTS_IN_BETA && activeSubTab === "Lists" ? (
        <View style={styles.tabPanel}>
          <ListsPanel
            lists={memberLists}
            showOwner
            emptyTitle="No member lists yet"
            emptyBody="Public lists and friends-only lists from people you follow will show up here."
            onListPress={(list) => openList(list.id)}
          />
        </View>
      ) : activeSubTab === "Journal" ? (
        <View style={styles.tabPanel}>
          <CalibrationJournalPanel
            active={activeSubTab === "Journal"}
            friendCount={friendCount}
            onInviteFriends={() => router.push("/(tabs)/friends")}
            onGoToInbox={() => setActiveSubTab("Films")}
            onOpenFilm={setFilmDetailTarget}
          />
        </View>
      ) : activeSubTab === "Rankings" ? (
        <View style={styles.rankingsArenaFeed}>
          <RankingsArenaFeed
            active={activeSubTab === "Rankings"}
            onManageRankings={() => router.push("/(tabs)/profile")}
            onOpenFilm={setFilmDetailTarget}
            onOpenProfile={(userId) => router.push({ pathname: "/user/[id]", params: { id: userId } })}
          />
          <MockDataToggle />
          <SplashQuoteDevControls />
        </View>
      ) : null}

      {/* Stays mounted so the query and lobby survive switching sections. */}
      <View style={activeSubTab === "Search" ? undefined : styles.hidden}>
        <FilmSearchPanel
          active={activeSubTab === "Search"}
          friendsLately={feed.newFromFriends}
          onOpenFilm={setFilmDetailTarget}
        />
      </View>

      {user ? (
        <FilmSwapSelectSheet
          visible={swapSheetOpen && inboxSwap != null}
          swap={inboxSwap}
          userId={user.id}
          onClose={() => setSwapSheetOpen(false)}
          onChanged={() => {
            void load();
          }}
          onBlocked={() => {
            setSwapSheetOpen(false);
            void load();
          }}
        />
      ) : null}

      <RecommendationActionModal
        visible={Boolean(selectedRecommendation) && !filmDetailTarget}
        recommendation={selectedRecommendation}
        tmdb={selectedRecommendation?.tmdb}
        onClose={closeRecommendationSheet}
        onBlocked={() => {
          closeRecommendationSheet();
          void load();
        }}
        onWatchLater={() => {
          void handleWatchLater();
        }}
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

      <FilmSynopsisPreviewModal
        visible={Boolean(synopsisTarget) && !filmDetailTarget}
        title={synopsisTarget}
        onClose={() => setSynopsisTarget(null)}
        onSend={sendFromSynopsis}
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
      flexGrow: 1,
      gap: spacing.sm,
      paddingBottom: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.xs
    },
    feedSections: {
      gap: spacing.xl
    },
    hidden: {
      display: "none"
    },
    rankingsArenaFeed: {
      gap: spacing.xl
    },
    tabPanel: {
      gap: spacing.sm,
      paddingBottom: spacing.md
    },
    inboxLayout: {
      gap: spacing.sm
    },
    inboxContent: {
      gap: INBOX_GAP,
      paddingHorizontal: spacing.lg
    },
    carouselBleed: {
      marginHorizontal: -spacing.lg
    },
    inboxItem: {
      flexShrink: 0
    }
  });
}
