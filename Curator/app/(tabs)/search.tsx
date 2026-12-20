import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, View } from "react-native";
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
import { Screen } from "../../src/components/Screen";
import { loadFilmSwap, type FilmSwap, type FilmSwapState } from "../../src/lib/filmSwaps";
import { getPutMeOnFeed, type PutMeOnFeed, type PutMeOnSort } from "../../src/lib/putMeOnFeed";
import { loadPutMeOnMosaicPools } from "../../src/lib/putMeOnMosaics";
import { queuePutMeOnRequestNotifications } from "../../src/lib/putMeOnNotifications";
import {
  createPutMeOnRequest,
  deletePutMeOnRequest,
  MAX_USER_PUT_ME_ON_REQUESTS,
  type CreatePutMeOnRequestInput
} from "../../src/lib/putMeOnRequests";
import { getRecOfWeekBoard, submitRecOfWeekPick, voteRecOfWeek, type RecOfWeekBoard } from "../../src/lib/recOfWeek";
import { getFriendships, getOtherUser } from "../../src/lib/social";
import { useAuth } from "../../src/providers/AuthProvider";
import { useMockData } from "../../src/providers/MockDataProvider";
import { useTheme } from "../../src/providers/ThemeProvider";
import type { ColorScheme } from "../../src/theme";
import { fonts, spacing } from "../../src/theme";
import type { TmdbSearchResult, UserProfile } from "../../src/types";

const REQUEST_TABS = ["Yours", "Open"] as const;
type RequestTab = (typeof REQUEST_TABS)[number];

const SORT_LABELS: Record<PutMeOnSort, string> = {
  most_responses: "Most responses",
  ending_soon: "Ending soon"
};

export default function PutMeOnScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const { revision } = useMockData();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [feed, setFeed] = useState<PutMeOnFeed | null>(null);
  const [recOfWeek, setRecOfWeek] = useState<RecOfWeekBoard | null>(null);
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [recOfWeekLoading, setRecOfWeekLoading] = useState(true);
  const [votingRecId, setVotingRecId] = useState(false);
  const [sortBy, setSortBy] = useState<PutMeOnSort>("ending_soon");
  const [createOpen, setCreateOpen] = useState(false);
  const [recOfWeekPostOpen, setRecOfWeekPostOpen] = useState(false);
  const [submittingPick, setSubmittingPick] = useState(false);
  const [filmDetailTarget, setFilmDetailTarget] = useState<TmdbSearchResult | null>(null);
  const [appMosaic, setAppMosaic] = useState<string[]>([]);
  const [rankingMosaic, setRankingMosaic] = useState<string[]>([]);
  const [mosaicSeed, setMosaicSeed] = useState(0);
  const [requestTab, setRequestTab] = useState<RequestTab>("Yours");
  const [swapState, setSwapState] = useState<FilmSwapState | null>(null);
  const [swapSheetOpen, setSwapSheetOpen] = useState(false);
  const friendIds = useMemo(() => new Set(friends.map((friend) => friend.id)), [friends]);
  const hasSwapPicks = (profile?.swap_picks?.length ?? 0) > 0;

  const loadSwap = useCallback(async () => {
    if (!user) {
      return;
    }

    try {
      setSwapState(await loadFilmSwap(user.id, hasSwapPicks));
    } catch (error) {
      console.warn("Film swap load failed:", (error as Error).message);
      setSwapState(null);
    }
  }, [hasSwapPicks, user]);

  const loadRecOfWeek = useCallback(
    async (friendList: UserProfile[]) => {
      if (!user) {
        return;
      }

      setRecOfWeekLoading(true);
      try {
        setRecOfWeek(await getRecOfWeekBoard(user.id, friendList.map((friend) => friend.id)));
      } catch (error) {
        console.warn("Rec of week load failed:", (error as Error).message);
        setRecOfWeek(null);
      } finally {
        setRecOfWeekLoading(false);
      }
    },
    [user]
  );

  const load = useCallback(async () => {
    if (!user) {
      return;
    }

    setLoading(true);
    try {
      const nextFriendships = await getFriendships(user.id);
      const nextFriends = nextFriendships
        .filter((friendship) => friendship.status === "accepted")
        .map((friendship) => getOtherUser(friendship, user.id))
        .filter((friend): friend is UserProfile => Boolean(friend));

      setFriends(nextFriends);
      const [nextFeed] = await Promise.all([getPutMeOnFeed(user.id, nextFriends), loadSwap()]);
      setFeed(nextFeed);
      await loadRecOfWeek(nextFriends);
    } catch (error) {
      Alert.alert("Could not load Put Me On", (error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [loadRecOfWeek, loadSwap, revision, user]);

  const loadMosaics = useCallback(async () => {
    if (!user) {
      return;
    }

    try {
      const pools = await loadPutMeOnMosaicPools(user.id);
      setAppMosaic(pools.app);
      setRankingMosaic(pools.rankings);
      await Promise.all(
        [...new Set([...pools.app, ...pools.rankings])].map((uri) => Image.prefetch(uri).catch(() => false))
      );
    } catch {
      setAppMosaic([]);
      setRankingMosaic([]);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      setMosaicSeed(Date.now());
      void load();
      return () => {
        void loadMosaics();
      };
    }, [load, loadMosaics])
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
      const created = await createPutMeOnRequest(user.id, input);
      const recipientIds =
        input.audience === "all_friends" ? friends.map((friend) => friend.id) : input.friendIds;

      await queuePutMeOnRequestNotifications(recipientIds, {
        requestId: created.id,
        fromUserId: user.id,
        fromUsername: profile?.username ?? "curator",
        prompt: input.prompt.trim()
      });

      await load();
    } catch (error) {
      Alert.alert("Could not create request", (error as Error).message);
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
      Alert.alert("Could not vote", (error as Error).message);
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
      Alert.alert("Could not post pick", (error as Error).message);
    } finally {
      setSubmittingPick(false);
    }
  }

  function confirmDeleteRequest(requestId: string) {
    Alert.alert("Delete request?", "Friends won't be able to put you on for this prompt anymore.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          if (!user) {
            return;
          }
          void deletePutMeOnRequest(user.id, requestId)
            .then(load)
            .catch((error: Error) => Alert.alert("Could not delete request", error.message));
        }
      }
    ]);
  }

  return (
    <>
      <Screen edges={["top", "left", "right"]} contentContainerStyle={styles.screenContent}>
        {loading && !feed ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : null}

        {feed ? (
          <>
            {!feed.backendReady ? (
              <View style={styles.setupBanner}>
                <Text style={styles.setupTitle}>Friend requests need Supabase setup</Text>
                <Text style={styles.setupBody}>
                  Run supabase/put-me-on.sql in your Supabase SQL Editor, then have your friend post again.
                </Text>
              </View>
            ) : null}

            {user ? (
              <FilmSwapCard
                state={swapState}
                userId={user.id}
                friendIds={friendIds}
                onChanged={() => void loadSwap()}
                onOpenSwap={(swap: FilmSwap) => {
                  setSwapState((current) => (current ? { ...current, swap } : current));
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
            />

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
                feed.yourRequests.length < MAX_USER_PUT_ME_ON_REQUESTS ? (
                  <Pressable onPress={() => setCreateOpen(true)} style={styles.requestAction}>
                    <Ionicons name="add" size={16} color={colors.accent} />
                    <Text style={styles.requestActionText}>Create</Text>
                  </Pressable>
                ) : (
                  <Text style={styles.requestActionMuted}>2/2</Text>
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

            {feed.leaderboard.length > 0 ? <PutMeOnLeaderboard entries={feed.leaderboard} /> : null}
          </>
        ) : null}
      </Screen>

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
    loading: {
      alignItems: "center",
      paddingVertical: spacing.xl
    },
    setupBanner: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 12,
      borderWidth: 1,
      gap: spacing.xs,
      padding: spacing.md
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
