import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet } from "react-native";
import { Text } from "../../src/components/AppText";
import { AddFriendModal } from "../../src/components/AddFriendModal";
import { EmptyState } from "../../src/components/EmptyState";
import { FilmDetailModal } from "../../src/components/FilmDetailModal";
import { FriendsJournal } from "../../src/components/friends/FriendsJournal";
import { FriendsTheater } from "../../src/components/friends/FriendsTheater";
import type { TheaterOccupant } from "../../src/lib/friendsTheaterMock";
import { trustScoreToPercent } from "../../src/lib/ratings";
import { MockDataToggle } from "../../src/components/MockDataToggle";
import { Screen } from "../../src/components/Screen";
import {
  loadFriendsComparatorCandidates,
  selectComparatorPages,
  type ComparatorCandidate,
  type ComparatorTrust
} from "../../src/lib/friendsComparator";
import { ContentSubTabs } from "../../src/components/ContentSubTabs";
import { FeedSkeleton } from "../../src/components/Skeletons";
import { TabTopBar, TabTopBarSide, TabTopBarSpacer } from "../../src/components/TabTopBar";
import { getFriendListInsights } from "../../src/lib/friendInsights";
import { getHomeFeed } from "../../src/lib/homeFeed";
import { getTrustScores } from "../../src/lib/recommendations";
import { getFriendships, getOtherUser } from "../../src/lib/social";
import { useAuth } from "../../src/providers/AuthProvider";
import { useMockData } from "../../src/providers/MockDataProvider";
import { useTheme } from "../../src/providers/ThemeProvider";
import type { ColorScheme } from "../../src/theme";
import { fonts, spacing } from "../../src/theme";
import type { FriendActivityFeedItem, Friendship, TmdbSearchResult, UserProfile } from "../../src/types";
import { showError } from "../../src/components/Toast";

export default function FriendsScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const { revision } = useMockData();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [addFriendOpen, setAddFriendOpen] = useState(false);
  const [filmDetailTarget, setFilmDetailTarget] = useState<TmdbSearchResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [acceptedFriends, setAcceptedFriends] = useState<UserProfile[]>([]);
  const [friendActivity, setFriendActivity] = useState<FriendActivityFeedItem[]>([]);
  const [comparatorCandidates, setComparatorCandidates] = useState<ComparatorCandidate[]>([]);
  const [seatOccupant, setSeatOccupant] = useState<TheaterOccupant | null>(null);

  const onSelectOccupant = useCallback((occupant: TheaterOccupant) => {
    setSeatOccupant(occupant);
  }, []);

  const load = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const [loadedFriendships, loadedTrustScores, loadedFeed] = await Promise.all([
        getFriendships(user.id),
        getTrustScores(user.id),
        getHomeFeed(user.id)
      ]);

      setFriendships(loadedFriendships);

      const friends = loadedFriendships
        .filter((friendship) => friendship.status === "accepted")
        .map((friendship) => getOtherUser(friendship, user.id))
        .filter((friend): friend is NonNullable<typeof friend> => Boolean(friend?.id && friend.username));

      const uniqueFriends = [...new Map(friends.map((friend) => [friend.id, friend])).values()].filter(
        (friend) => !friend.id.startsWith("mock-")
      );
      setAcceptedFriends(uniqueFriends);
      setFriendActivity(loadedFeed.newFromFriends.filter((item) => !item.user_id.startsWith("mock-") && !item.is_mock));

      const friendItems = await getFriendListInsights(user.id, uniqueFriends, loadedTrustScores);
      const nextTrust: Record<string, ComparatorTrust> = {};
      for (const item of friendItems) {
        if (!item.friend.id) {
          continue;
        }
        nextTrust[item.friend.id] = {
          percent: item.trustScore ? trustScoreToPercent(item.trustScore.score) : null,
          totalRecs: item.trustScore?.total_recs ?? 0
        };
      }
      setComparatorCandidates(await loadFriendsComparatorCandidates(user.id, uniqueFriends, nextTrust));
    } catch (error) {
      showError("Could not load friends", (error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [revision, user]);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  function openProfile(userId: string) {
    router.push({ pathname: "/user/[id]", params: { id: userId } });
  }

  const hasFriends = acceptedFriends.length > 0;
  const journalFriendId = seatOccupant && !seatOccupant.isYou ? seatOccupant.id : null;
  const journalPages = useMemo(
    () => selectComparatorPages(comparatorCandidates, { friendId: journalFriendId }),
    [comparatorCandidates, journalFriendId]
  );
  return (
    <>
      <Screen
        fill
        edges={["left", "right"]}
        contentContainerStyle={styles.screenContent}
        headerStyle={styles.screenHeader}
        header={
          <TabTopBar
            left={<TabTopBarSpacer />}
            center={
              <ContentSubTabs
                tabs={["Friends"] as const}
                activeTab="Friends"
                onTabPress={() => undefined}
                tone="quiet"
              />
            }
            right={
              <TabTopBarSide
                icon="person-add-outline"
                size={18}
                onPress={() => setAddFriendOpen(true)}
              />
            }
          />
        }
      >

        {user ? (
          <FriendsTheater
            you={{
              id: user.id,
              username: profile?.username ?? "you",
              avatar_url: profile?.avatar_url ?? null
            }}
            friends={acceptedFriends}
            activity={friendActivity}
            onOpenFilm={setFilmDetailTarget}
            onOpenProfile={openProfile}
            onSelectOccupant={onSelectOccupant}
          />
        ) : null}

        {loading && journalPages.length === 0 ? (
          <FeedSkeleton sections={2} cards={2} />
        ) : null}

        {journalPages.length > 0 ? (
          <FriendsJournal pages={journalPages} onOpenFilm={setFilmDetailTarget} onOpenProfile={openProfile} />
        ) : !loading && hasFriends ? (
          <EmptyState
            title={journalFriendId ? "Nothing from this seat" : "Nothing tonight"}
            body={
              journalFriendId
                ? "They haven't put a number on something you haven't seen."
                : "When a friend rates a film 4★ or higher that you haven't seen, it lands here."
            }
          />
        ) : !loading && !hasFriends ? (
          <EmptyState
            title="No friends yet"
            body="Add people and they take a seat. Films they loved that you haven't seen show up under the room."
          />
        ) : null}

        <Pressable hitSlop={8} onPress={() => setAddFriendOpen(true)} style={styles.addFriendLink}>
          <Text style={styles.addFriendText}>Add friend</Text>
        </Pressable>

        <MockDataToggle />
      </Screen>

      {user ? (
        <AddFriendModal
          visible={addFriendOpen}
          userId={user.id}
          friendships={friendships}
          onClose={() => setAddFriendOpen(false)}
          onUpdated={load}
        />
      ) : null}

      <FilmDetailModal
        visible={filmDetailTarget != null}
        title={filmDetailTarget}
        onClose={() => setFilmDetailTarget(null)}
      />
    </>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    screenHeader: {
      paddingHorizontal: spacing.sm
    },
    screenContent: {
      flexGrow: 1,
      gap: spacing.md,
      paddingBottom: spacing.xl,
      paddingHorizontal: spacing.sm,
      paddingTop: 0
    },
    addFriendLink: {
      alignSelf: "center",
      marginTop: spacing.sm
    },
    addFriendText: {
      color: colors.accent,
      fontSize: 13,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    }
  });
}
