import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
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
  attachComparatorTrust,
  loadFriendsComparatorCandidates,
  selectComparatorPages,
  type ComparatorCandidate,
  type ComparatorTrust
} from "../../src/lib/friendsComparator";
import { ContentSubTabs } from "../../src/components/ContentSubTabs";
import { HouseLights } from "../../src/components/HouseLights";
import { Reveal } from "../../src/components/Reveal";
import { TabTopBar, TabTopBarSide, TabTopBarSpacer } from "../../src/components/TabTopBar";
import { getNewFromFriendsActivity } from "../../src/lib/homeFeed";
import { getTrustScores } from "../../src/lib/recommendations";
import { retryOnce } from "../../src/lib/retry";
import { useSavedState, useScreenLoad } from "../../src/lib/savedState";
import { getFriendships, getOtherUser } from "../../src/lib/social";
import { useAuth } from "../../src/providers/AuthProvider";
import { useMockData } from "../../src/providers/MockDataProvider";
import { useTheme } from "../../src/providers/ThemeProvider";
import type { ColorScheme } from "../../src/theme";
import { fonts, spacing } from "../../src/theme";
import type { FriendActivityFeedItem, Friendship, TmdbSearchResult, UserProfile } from "../../src/types";
import { showError } from "../../src/components/Toast";

function realFriends(friendships: Friendship[], userId: string): UserProfile[] {
  const friends = friendships
    .filter((friendship) => friendship.status === "accepted")
    .map((friendship) => getOtherUser(friendship, userId))
    .filter((friend): friend is UserProfile => Boolean(friend?.id && friend.username) && !friend!.id.startsWith("mock-"));
  return [...new Map(friends.map((friend) => [friend.id, friend])).values()];
}

export default function FriendsScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const { revision } = useMockData();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const userId = user?.id ?? null;
  const [friendships, saveFriendships] = useSavedState<Friendship[]>(userId && `friendships.${userId}`, []);
  const [friendActivity, saveFriendActivity] = useSavedState<FriendActivityFeedItem[]>(
    userId && `friendActivity.${userId}`,
    []
  );
  const [comparatorCandidates, saveComparatorCandidates, journalLoaded] = useSavedState<ComparatorCandidate[]>(
    userId && `friendsJournal.${userId}`,
    []
  );
  const acceptedFriends = useMemo(() => (userId ? realFriends(friendships, userId) : []), [friendships, userId]);
  // The theater reads #1s and latest ratings itself; this tells it to look again.
  const [theaterRefresh, setTheaterRefresh] = useState(0);
  const [addFriendOpen, setAddFriendOpen] = useState(false);
  const [filmDetailTarget, setFilmDetailTarget] = useState<TmdbSearchResult | null>(null);
  const [loading, setLoading] = useState(true);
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
      // Everything starts at once; each part shows as soon as it's ready.
      const [trustScores, candidates] = await Promise.all([
        retryOnce(() => getTrustScores(user.id)),
        retryOnce(() => getFriendships(user.id)).then((loaded) => {
          saveFriendships(loaded);
          return loadFriendsComparatorCandidates(user.id, realFriends(loaded, user.id), {});
        }),
        retryOnce(() => getNewFromFriendsActivity(user.id)).then((items) =>
          saveFriendActivity(items.filter((item) => !item.user_id.startsWith("mock-") && !item.is_mock))
        )
      ]);
      const trustByFriend: Record<string, ComparatorTrust> = Object.fromEntries(
        trustScores.map((score) => [
          score.friend_id,
          { percent: trustScoreToPercent(score.score), totalRecs: score.total_recs ?? 0 }
        ])
      );
      saveComparatorCandidates(attachComparatorTrust(candidates, trustByFriend));
      setTheaterRefresh((count) => count + 1);
    } catch (error) {
      showError("Could not load friends", (error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [revision, saveComparatorCandidates, saveFriendActivity, saveFriendships, user]);

  useScreenLoad(load);

  function openProfile(userId: string) {
    router.push({ pathname: "/user/[id]", params: { id: userId } });
  }

  const ready = journalLoaded || !loading;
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
            refreshKey={theaterRefresh}
          />
        ) : null}

        {!ready ? <HouseLights /> : null}

        {journalPages.length > 0 ? (
          <Reveal>
            <FriendsJournal pages={journalPages} onOpenFilm={setFilmDetailTarget} onOpenProfile={openProfile} />
          </Reveal>
        ) : ready && hasFriends ? (
          <EmptyState
            title={journalFriendId ? "Nothing from this seat" : "Nothing tonight"}
            body={
              journalFriendId
                ? "They haven't put a number on something you haven't seen."
                : "When a friend rates a film 4★ or higher that you haven't seen, it lands here."
            }
          />
        ) : ready && !hasFriends ? (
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
