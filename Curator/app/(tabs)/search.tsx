import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Image } from "expo-image";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { HouseLights } from "../../src/components/HouseLights";
import { Reveal } from "../../src/components/Reveal";
import { Text } from "../../src/components/AppText";
import { ContentSubTabs } from "../../src/components/ContentSubTabs";
import { MovieSearchModal } from "../../src/components/MovieSearchModal";
import { FilmDetailModal } from "../../src/components/FilmDetailModal";
import { CreatePutMeOnRequestModal } from "../../src/components/putMeOn/CreatePutMeOnRequestModal";
import { FilmSwapSelectSheet } from "../../src/components/FilmSwapSelectSheet";
import { FilmSwapCard } from "../../src/components/putMeOn/FilmSwapCard";
import { FilmSwapDevControls } from "../../src/components/putMeOn/FilmSwapDevControls";
import { PutMeOnLeaderboard } from "../../src/components/putMeOn/PutMeOnLeaderboard";
import { PutMeOnRequestsPanel } from "../../src/components/putMeOn/PutMeOnRequestsPanel";
import { PutMeOnYourRequestsSection } from "../../src/components/putMeOn/PutMeOnYourRequestsSection";
import { RecOfWeekLeaderboard } from "../../src/components/putMeOn/RecOfWeekLeaderboard";
import { CommitButton } from "../../src/components/CommitButton";
import { Screen } from "../../src/components/Screen";
import { SheetFrame } from "../../src/components/SheetFrame";
import { TabTopBar, TabTopBarSide, TabTopBarSpacer } from "../../src/components/TabTopBar";
import { TextAction } from "../../src/components/TextAction";
import { loadFilmSwap, type FilmSwap, type FilmSwapState } from "../../src/lib/filmSwaps";
import { getPutMeOnFeed, type PutMeOnFeed, type PutMeOnSort } from "../../src/lib/putMeOnFeed";
import { getCachedPutMeOnMosaicPools, loadPutMeOnMosaicPools } from "../../src/lib/putMeOnMosaics";
import {
  createPutMeOnRequest,
  deletePutMeOnRequest,
  MAX_USER_PUT_ME_ON_REQUESTS,
  type CreatePutMeOnRequestInput
} from "../../src/lib/putMeOnRequests";
import { getRecOfWeekBoard, submitRecOfWeekPick, voteRecOfWeek, type RecOfWeekBoard } from "../../src/lib/recOfWeek";
import { retryOnce } from "../../src/lib/retry";
import { useSavedState, useScreenLoad } from "../../src/lib/savedState";
import { getFriendships, getOtherUser } from "../../src/lib/social";
import { useAuth } from "../../src/providers/AuthProvider";
import { useMockData } from "../../src/providers/MockDataProvider";
import { useTheme } from "../../src/providers/ThemeProvider";
import type { ColorScheme } from "../../src/theme";
import { fonts, spacing } from "../../src/theme";
import type { Friendship, TmdbSearchResult, UserProfile } from "../../src/types";
import { showError } from "../../src/components/Toast";

const REQUEST_TABS = ["Yours", "Open"] as const;
const SECTIONS = ["This week", "Requests"] as const;
type Section = (typeof SECTIONS)[number];
type RequestTab = (typeof REQUEST_TABS)[number];

const SORT_LABELS: Record<PutMeOnSort, string> = {
  most_responses: "Most responses",
  ending_soon: "Ending soon"
};

function friendsOf(friendships: Friendship[], userId: string): UserProfile[] {
  return friendships
    .filter((friendship) => friendship.status === "accepted")
    .map((friendship) => getOtherUser(friendship, userId))
    .filter((friend): friend is UserProfile => Boolean(friend));
}

export default function PutMeOnScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const { revision } = useMockData();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const userId = user?.id ?? null;
  const [feed, saveFeed] = useSavedState<PutMeOnFeed | null>(userId && `putMeOn.${userId}`, null);
  const [recOfWeek, saveRecOfWeek] = useSavedState<RecOfWeekBoard | null>(userId && `recOfWeek.${userId}`, null);
  const [friendships, saveFriendships] = useSavedState<Friendship[]>(userId && `friendships.${userId}`, []);
  const friends = useMemo(() => (userId ? friendsOf(friendships, userId) : []), [friendships, userId]);
  const [loading, setLoading] = useState(true);
  const [recOfWeekLoading, setRecOfWeekLoading] = useState(true);
  const [votingRecId, setVotingRecId] = useState(false);
  const [sortBy, setSortBy] = useState<PutMeOnSort>("ending_soon");
  const [createOpen, setCreateOpen] = useState(false);
  const [recOfWeekPostOpen, setRecOfWeekPostOpen] = useState(false);
  const [submittingPick, setSubmittingPick] = useState(false);
  const [filmDetailTarget, setFilmDetailTarget] = useState<TmdbSearchResult | null>(null);
  const [appMosaic, setAppMosaic] = useState<string[]>(() =>
    user ? (getCachedPutMeOnMosaicPools(user.id)?.app ?? []) : []
  );
  const [rankingMosaic, setRankingMosaic] = useState<string[]>(() =>
    user ? (getCachedPutMeOnMosaicPools(user.id)?.rankings ?? []) : []
  );
  // One shuffle per visit to the app, so backdrops don't change (and reload) every time you come back.
  const [mosaicSeed] = useState(() => Date.now());
  const [requestTab, setRequestTab] = useState<RequestTab>("Yours");
  const [swapState, saveSwapState] = useSavedState<FilmSwapState | null>(userId && `filmSwap.${userId}`, null);
  const [swapSheetOpen, setSwapSheetOpen] = useState(false);
  const [section, setSection] = useState<Section>("This week");
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const friendIds = useMemo(() => new Set(friends.map((friend) => friend.id)), [friends]);
  const hasSwapPicks = (profile?.swap_picks?.length ?? 0) > 0;

  const loadSwap = useCallback(async () => {
    if (!user) {
      return;
    }

    try {
      saveSwapState(await loadFilmSwap(user.id, hasSwapPicks));
    } catch (error) {
      console.warn("Film swap load failed:", (error as Error).message);
    }
  }, [hasSwapPicks, saveSwapState, user]);

  const loadRecOfWeek = useCallback(
    async (friendList: UserProfile[]) => {
      if (!user) {
        return;
      }

      setRecOfWeekLoading(true);
      try {
        saveRecOfWeek(await getRecOfWeekBoard(user.id, friendList.map((friend) => friend.id)));
      } catch (error) {
        console.warn("Rec of week load failed:", (error as Error).message);
      } finally {
        setRecOfWeekLoading(false);
      }
    },
    [saveRecOfWeek, user]
  );

  const load = useCallback(async () => {
    if (!user) {
      return;
    }

    setLoading(true);
    try {
      const friendsPromise = retryOnce(() => getFriendships(user.id)).then((loaded) => {
        saveFriendships(loaded);
        return friendsOf(loaded, user.id);
      });
      // Everything starts at once; each section shows as soon as its own data is in.
      await Promise.all([
        retryOnce(() => getPutMeOnFeed(user.id, friendsPromise)).then(saveFeed),
        loadSwap(),
        friendsPromise.then(loadRecOfWeek)
      ]);
    } catch (error) {
      showError("Could not load Put Me On", (error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [loadRecOfWeek, loadSwap, revision, saveFeed, saveFriendships, user]);

  const loadMosaics = useCallback(async () => {
    if (!user) {
      return;
    }

    try {
      const pools = await loadPutMeOnMosaicPools(user.id);
      // Warm the cache first so tiles appear whole instead of popping in one by one.
      await Image.prefetch([...new Set([...pools.app, ...pools.rankings])], "memory-disk").catch(() => false);
      setAppMosaic(pools.app);
      setRankingMosaic(pools.rankings);
    } catch {
      // Keep whatever pools are already showing.
    }
  }, [user]);

  useScreenLoad(load);

  useFocusEffect(
    useCallback(() => {
      void loadMosaics();
    }, [loadMosaics])
  );

  function putThemOn(ownerId: string, requestId: string) {
    router.push({
      pathname: "/(tabs)/send",
      params: { friendId: ownerId, requestId, requestOwnerId: ownerId }
    });
  }

  function cycleSort() {
    const order: PutMeOnSort[] = ["ending_soon", "most_responses"];
    setSortBy((current) => order[(order.indexOf(current) + 1) % order.length]);
  }

  async function handleCreateRequest(input: CreatePutMeOnRequestInput) {
    if (!user) {
      return;
    }

    try {
      // The server pushes the request to the friends it's aimed at.
      await createPutMeOnRequest(user.id, input);
      await load();
    } catch (error) {
      showError("Could not create request", (error as Error).message);
      throw error;
    }
  }

  async function handleVoteRecOfWeek(submissionId: string) {
    if (!user || !recOfWeek) {
      return;
    }

    setVotingRecId(true);
    try {
      await voteRecOfWeek(user.id, submissionId, recOfWeek.weekStart);
      await loadRecOfWeek(friends);
    } catch (error) {
      showError("Could not vote", (error as Error).message);
    } finally {
      setVotingRecId(false);
    }
  }

  async function handleSubmitRecOfWeekPick(item: TmdbSearchResult) {
    if (!user || !recOfWeek) {
      return;
    }

    setSubmittingPick(true);
    try {
      await submitRecOfWeekPick({
        userId: user.id,
        friendIds: friends.map((friend) => friend.id),
        tmdbId: item.id,
        mediaType: item.media_type,
        weekStart: recOfWeek.weekStart
      });
      setRecOfWeekPostOpen(false);
      await loadRecOfWeek(friends);
    } catch (error) {
      showError("Could not post pick", (error as Error).message);
    } finally {
      setSubmittingPick(false);
    }
  }

  function confirmDeleteRequest(requestId: string) {
    setDeleteTarget(requestId);
  }

  async function deleteRequest() {
    if (!user || !deleteTarget) {
      return;
    }
    setDeleting(true);
    try {
      await deletePutMeOnRequest(user.id, deleteTarget);
      setDeleteTarget(null);
      await load();
    } catch (error) {
      showError("Could not delete request", (error as Error).message);
    } finally {
      setDeleting(false);
    }
  }

  const canCreate = feed != null && feed.yourRequests.length < MAX_USER_PUT_ME_ON_REQUESTS;

  return (
    <>
      <Screen
        edges={["left", "right"]}
        contentContainerStyle={styles.screenContent}
        headerStyle={styles.screenHeader}
        header={
          <TabTopBar
            left={<TabTopBarSpacer />}
            center={<ContentSubTabs tabs={SECTIONS} activeTab={section} onTabPress={setSection} tone="quiet" />}
            right={
              canCreate && section === "Requests" ? (
                <TabTopBarSide icon="add" accessibilityLabel="Create a request" onPress={() => setCreateOpen(true)} />
              ) : (
                <TabTopBarSpacer />
              )
            }
          />
        }
      >
        {feed && !feed.backendReady ? (
              <View style={styles.setupBanner}>
                <Text style={styles.setupTitle}>Friend requests need Supabase setup</Text>
                <Text style={styles.setupBody}>
                  Run supabase/put-me-on.sql in your Supabase SQL Editor, then have your friend post again.
                </Text>
              </View>
        ) : null}

        {section === "This week" ? (
          <>
            {user ? (
              <FilmSwapCard
                state={swapState}
                userId={user.id}
                friendIds={friendIds}
                onChanged={() => void loadSwap()}
                onOpenSwap={(swap: FilmSwap) => {
                  if (swapState) {
                    saveSwapState({ ...swapState, swap });
                  }
                  setSwapSheetOpen(true);
                }}
              />
            ) : null}

            <FilmSwapDevControls state={swapState} onChanged={() => void loadSwap()} />

            <RecOfWeekLeaderboard
              board={recOfWeek}
              loading={recOfWeekLoading}
              voting={votingRecId}
              onVote={handleVoteRecOfWeek}
              onPostPick={() => setRecOfWeekPostOpen(true)}
              onOpenFilm={setFilmDetailTarget}
              onBlocked={() => void load()}
            />
          </>
        ) : null}

        {section !== "This week" && loading && !feed ? (
          <HouseLights />
        ) : null}

        {feed && section === "Requests" ? (
          <Reveal style={styles.requests}>
            <View style={styles.requestSwitch}>
              <View style={styles.requestTabs}>
                <ContentSubTabs
                  align="start"
                  tabs={REQUEST_TABS}
                  activeTab={requestTab}
                  onTabPress={setRequestTab}
                  tone="quiet"
                />
              </View>
              {requestTab === "Yours" ? (
                canCreate ? null : (
                  <Text style={[styles.requestActionMuted, styles.requestAction]}>2/2 active</Text>
                )
              ) : (
                <Pressable onPress={cycleSort} style={styles.requestAction}>
                  <Text style={styles.requestActionMuted}>{SORT_LABELS[sortBy]}</Text>
                  <Ionicons name="chevron-down" size={12} color={colors.text} />
                </Pressable>
              )}
            </View>

            {requestTab === "Yours" ? (
              <PutMeOnYourRequestsSection
                hideHeader
                mosaicPool={appMosaic}
                mosaicSeed={mosaicSeed}
                requests={feed.yourRequests}
                onCreatePress={() => setCreateOpen(true)}
                onDeleteRequest={confirmDeleteRequest}
                onOpenFilm={setFilmDetailTarget}
              />
            ) : (
              <PutMeOnRequestsPanel
                hideHeader
                mosaicPool={rankingMosaic}
                mosaicSeed={mosaicSeed}
                openRequests={feed.openRequests}
                sortBy={sortBy}
                onOpenFilm={setFilmDetailTarget}
                onPutThemOn={putThemOn}
                onCycleSort={cycleSort}
              />
            )}
          </Reveal>
        ) : null}

        {feed && section === "This week" && feed.leaderboard.length > 0 ? (
          <Reveal index={2}>
            <PutMeOnLeaderboard entries={feed.leaderboard} />
          </Reveal>
        ) : null}
      </Screen>

      <SheetFrame
        visible={deleteTarget != null}
        kicker="Your request"
        title="Delete this request?"
        onClose={() => setDeleteTarget(null)}
      >
        <Text style={styles.deleteBody}>Friends won&apos;t be able to put you on for it anymore.</Text>
        {deleting ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <>
            <CommitButton label="Delete request" ready onPress={() => void deleteRequest()} />
            <TextAction label="Keep it" icon="arrow-back" muted onPress={() => setDeleteTarget(null)} />
          </>
        )}
      </SheetFrame>

      <CreatePutMeOnRequestModal
        visible={createOpen}
        activeCount={feed?.yourRequests.length ?? 0}
        friends={friends}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreateRequest}
      />

      <MovieSearchModal
        visible={recOfWeekPostOpen}
        onClose={() => setRecOfWeekPostOpen(false)}
        subtitle="Post a movie you'd want your friends to see this week."
        onSelect={(item) => {
          if (submittingPick) {
            return;
          }
          void handleSubmitRecOfWeekPick(item);
        }}
      />

      <FilmDetailModal
        visible={filmDetailTarget != null}
        title={filmDetailTarget}
        onClose={() => setFilmDetailTarget(null)}
      />

      {user ? (
        <FilmSwapSelectSheet
          visible={swapSheetOpen && swapState?.swap != null}
          swap={swapState?.swap ?? null}
          userId={user.id}
          onClose={() => setSwapSheetOpen(false)}
          onChanged={() => void loadSwap()}
          onBlocked={() => {
            setSwapSheetOpen(false);
            void load();
          }}
        />
      ) : null}
    </>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    screenContent: {
      gap: spacing.md,
      paddingBottom: spacing.xl * 2,
      paddingHorizontal: spacing.sm,
      paddingTop: 0
    },
    requests: {
      gap: spacing.md
    },
    screenHeader: {
      paddingHorizontal: spacing.sm
    },
    deleteBody: {
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20
    },
    setupBanner: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      gap: spacing.xs,
      paddingVertical: spacing.md
    },
    setupTitle: {
      color: colors.text,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    setupBody: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    requestSwitch: {
      alignItems: "flex-end",
      flexDirection: "row",
      gap: spacing.sm,
      justifyContent: "space-between"
    },
    requestTabs: {
      flex: 1,
      minWidth: 0
    },
    requestAction: {
      alignItems: "center",
      flexDirection: "row",
      gap: 2,
      paddingBottom: 8
    },
    requestActionText: {
      color: colors.accent,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    requestActionMuted: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    }
  });
}
