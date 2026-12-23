import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../src/components/AppText";
import { Screen } from "../../src/components/Screen";
import { SendHouse } from "../../src/components/SendHouse";
import { getRecOfWeekBoard } from "../../src/lib/recOfWeek";
import { getSentRecommendations, sendRecommendation } from "../../src/lib/recommendations";
import { addPutMeOnResponse, findPutMeOnRequest, formatPmoInboxReason } from "../../src/lib/putMeOnRequests";
import { retryOnce } from "../../src/lib/retry";
import { getFriendships, getOtherUser, getUserProfile } from "../../src/lib/social";
import { getTmdbTitle } from "../../src/lib/tmdb";
import { getUserTop10 } from "../../src/lib/userRankings";
import { hexToRgb } from "../../src/lib/colorUtils";
import { useSavedState, useScreenLoad } from "../../src/lib/savedState";
import { useAuth } from "../../src/providers/AuthProvider";
import { useTheme } from "../../src/providers/ThemeProvider";
import type { ColorScheme } from "../../src/theme/colorSchemes";
import { spacing, type } from "../../src/theme";
import type { Friendship, TmdbSearchResult, UserProfile } from "../../src/types";
import { showError, showToast } from "../../src/components/Toast";

const RECENT_PUT_ONS_LIMIT = 4;

function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function dedupeRecentTitles(items: Awaited<ReturnType<typeof getSentRecommendations>>): TmdbSearchResult[] {
  const seen = new Set<string>();
  const titles: TmdbSearchResult[] = [];

  for (const item of items) {
    if (!item.tmdb) {
      continue;
    }

    const key = `${item.media_type}-${item.tmdb_id}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    titles.push(item.tmdb);
    if (titles.length >= RECENT_PUT_ONS_LIMIT) {
      break;
    }
  }

  return titles;
}

async function suggestedSendTitle(userId: string, friendIds: string[]): Promise<TmdbSearchResult | null> {
  try {
    const top10 = await getUserTop10(userId);
    const fromTop10 = top10.find((row) => row.tmdb)?.tmdb;
    if (fromTop10) {
      return fromTop10;
    }
  } catch {
    // Rec of the week is the fallback, not a hard failure.
  }

  try {
    const board = await getRecOfWeekBoard(userId, friendIds);
    const own = board.entries.find((entry) => entry.isOwnSubmission)?.tmdb;
    return own ?? board.entries[0]?.tmdb ?? null;
  } catch {
    return null;
  }
}

export default function SendScreen() {
  const { friendId, requestId, requestOwnerId, tmdbId, mediaType } = useLocalSearchParams<{
    friendId?: string;
    requestId?: string;
    requestOwnerId?: string;
    tmdbId?: string;
    mediaType?: string;
  }>();
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createSendStyles(colors), [colors]);
  const estimateStarEmpty = useMemo(() => hexToRgba(colors.star, 0.55), [colors.star]);
  const [friendships, saveFriendships] = useSavedState<Friendship[]>(user ? `friendships.${user.id}` : null, []);
  const [selectedFriend, setSelectedFriend] = useState<UserProfile | null>(null);
  const [selectedTitle, setSelectedTitle] = useState<TmdbSearchResult | null>(null);
  const [estimatedRating, setEstimatedRating] = useState(0);
  const [senderRating, setSenderRating] = useState(0);
  const [sending, setSending] = useState(false);
  const [recentTitles, saveRecentTitles] = useSavedState<TmdbSearchResult[]>(
    user ? `sendRecents.${user.id}` : null,
    []
  );
  const [requestPrompt, setRequestPrompt] = useState<string | null>(null);
  const [requestOwner, setRequestOwner] = useState<UserProfile | null>(null);
  const dismissedSuggestedTitle = useRef(false);

  const sendReady = selectedFriend != null && selectedTitle != null;
  const linkedTitle = Boolean(tmdbId);

  const friends = useMemo(() => {
    if (!user) {
      return [];
    }

    return friendships
      .filter((friendship) => friendship.status === "accepted")
      .map((friendship) => getOtherUser(friendship, user.id))
      .filter((friend): friend is UserProfile => Boolean(friend));
  }, [friendships, user]);

  const sendTargets = useMemo(
    () => (requestOwner && !friends.some((friend) => friend.id === requestOwner.id) ? [requestOwner, ...friends] : friends),
    [friends, requestOwner]
  );

  const applyFriendFromParams = useCallback(
    (friendList: UserProfile[]) => {
      if (!friendId) {
        return;
      }

      const match = friendList.find((friend) => friend.id === friendId);
      if (match) {
        setSelectedFriend(match);
        return;
      }

      if (friendId === requestOwnerId) {
        void getUserProfile(friendId)
          .then((owner) => {
            if (owner) {
              setRequestOwner(owner);
              setSelectedFriend(owner);
            }
          })
          .catch(() => undefined);
      }
    },
    [friendId, requestOwnerId]
  );

  useEffect(() => {
    if (friendId) {
      return;
    }

    if (friends.length === 1 && !selectedFriend) {
      setSelectedFriend(friends[0]);
    }
  }, [friendId, friends, selectedFriend]);

  const suggestTitle = useCallback(
    async (friendList: UserProfile[]) => {
      if (!user || linkedTitle || dismissedSuggestedTitle.current) {
        return;
      }

      const title = await suggestedSendTitle(
        user.id,
        friendList.map((friend) => friend.id)
      );
      if (!title || dismissedSuggestedTitle.current) {
        return;
      }

      setSelectedTitle((current) => current ?? title);
    },
    [linkedTitle, user]
  );

  const loadFriends = useCallback(async () => {
    if (!user) {
      return;
    }
    try {
      const nextFriendships = await retryOnce(() => getFriendships(user.id));
      saveFriendships(nextFriendships);

      const nextFriends = nextFriendships
        .filter((friendship) => friendship.status === "accepted")
        .map((friendship) => getOtherUser(friendship, user.id))
        .filter((friend): friend is UserProfile => Boolean(friend));

      applyFriendFromParams(nextFriends);
      void suggestTitle(nextFriends);
    } catch (error) {
      showError("Could not load friends", (error as Error).message);
    }
  }, [user, applyFriendFromParams, saveFriendships, suggestTitle]);

  const loadRecentPutOns = useCallback(async () => {
    if (!user) {
      return;
    }
    try {
      const sent = await getSentRecommendations(user.id);
      saveRecentTitles(dedupeRecentTitles(sent));
    } catch {
      // Non-blocking filler — search still works if this fails.
    }
  }, [saveRecentTitles, user]);

  useEffect(() => {
    if (!requestId || !requestOwnerId) {
      setRequestPrompt(null);
      return;
    }

    void findPutMeOnRequest(requestOwnerId, requestId).then((request) => {
      setRequestPrompt(request?.prompt ?? null);
    });
  }, [requestId, requestOwnerId]);

  useScreenLoad(loadFriends);
  useScreenLoad(loadRecentPutOns);

  const handleSelectTitle = useCallback((item: TmdbSearchResult | null) => {
    if (!item) {
      dismissedSuggestedTitle.current = true;
      setEstimatedRating(0);
      setSenderRating(0);
    }
    setSelectedTitle(item);
  }, []);

  useEffect(() => {
    if (!tmdbId || (mediaType !== "movie" && mediaType !== "tv")) {
      return;
    }

    const parsedId = Number(tmdbId);
    if (!Number.isFinite(parsedId)) {
      return;
    }

    let cancelled = false;
    void getTmdbTitle(parsedId, mediaType)
      .then((title) => {
        if (!cancelled) {
          setSelectedTitle(title);
        }
      })
      .catch(() => {
        // Ignore — user can still search manually.
      });

    return () => {
      cancelled = true;
    };
  }, [tmdbId, mediaType]);

  async function submit() {
    if (!user) {
      showToast("Sign in required", "Sign in again to send recommendations.");
      return;
    }

    if (!selectedFriend) {
      showToast("Pick someone", "Choose a seat before you send.");
      return;
    }

    if (!selectedTitle) {
      showToast("Pick a title", "Put a picture up before you send.");
      return;
    }

    setSending(true);
    try {
      const isPmoPutOn = Boolean(requestId && requestOwnerId);
      const titleSnapshot = selectedTitle;
      // Answer first: if it's refused (film already put on, request closed), no rec is sent.
      if (isPmoPutOn && requestId && requestOwnerId) {
        await addPutMeOnResponse(requestOwnerId, requestId, user.id, titleSnapshot);
      }

      const result = await sendRecommendation({
        fromUserId: user.id,
        toUserId: selectedFriend.id,
        tmdbId: selectedTitle.id,
        mediaType: selectedTitle.media_type,
        reason: isPmoPutOn ? formatPmoInboxReason(requestPrompt) : undefined,
        estimatedRating: estimatedRating > 0 ? estimatedRating : null,
        senderRating: senderRating > 0 ? senderRating : null
      });
      const sentTitle = selectedTitle.title;
      const sentFriend = selectedFriend.username;

      dismissedSuggestedTitle.current = true;
      setSelectedTitle(null);
      setEstimatedRating(0);
      setSenderRating(0);
      void loadRecentPutOns();
      showToast("Sent", result.warning ??
          (requestPrompt
            ? `${sentTitle} was put on ${sentFriend} for "${requestPrompt}".`
            : `${sentTitle} was sent to ${sentFriend}.`));
    } catch (error) {
      showError("Could not send recommendation", (error as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen
      fill
      scroll={false}
      edges={["top", "left", "right"]}
      contentContainerStyle={styles.screenContent}
    >
      <View style={styles.body}>
        {requestPrompt ? (
          <Text style={styles.requestLine}>{`"${requestPrompt}"`}</Text>
        ) : null}

        <SendHouse
          friends={sendTargets}
          selectedFriend={selectedFriend}
          onSelectFriend={setSelectedFriend}
          selectedTitle={selectedTitle}
          onSelectTitle={handleSelectTitle}
          recentTitles={recentTitles}
          estimatedRating={estimatedRating}
          senderRating={senderRating}
          onEstimatedRatingChange={setEstimatedRating}
          onSenderRatingChange={setSenderRating}
          estimateStarEmpty={estimateStarEmpty}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        disabled={sending || !sendReady}
        onPress={() => void submit()}
        style={({ pressed }) => [
          styles.commit,
          sendReady && styles.commitReady,
          pressed && sendReady && styles.commitPressed
        ]}
      >
        <Text style={[styles.commitLabel, sendReady && styles.commitLabelReady]}>
          {sending
            ? "Sending"
            : requestPrompt
              ? "Put them on"
              : selectedFriend
                ? `Send to @${selectedFriend.username}`
                : "Send"}
        </Text>
      </Pressable>
    </Screen>
  );
}

function createSendStyles(colors: ColorScheme) {
  return StyleSheet.create({
    screenContent: {
      flex: 1,
      gap: spacing.md,
      paddingBottom: spacing.md,
      paddingHorizontal: spacing.sm,
      paddingTop: 0
    },
    body: {
      flex: 1,
      minHeight: 0
    },
    requestLine: {
      color: colors.text,
      fontSize: 14,
      fontStyle: "italic",
      lineHeight: 18,
      paddingHorizontal: spacing.xs
    },
    commit: {
      alignItems: "center",
      alignSelf: "stretch",
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      minHeight: 52,
      paddingVertical: spacing.md
    },
    commitReady: {
      opacity: 1
    },
    commitPressed: {
      opacity: 0.7
    },
    commitLabel: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 15,
    },
    commitLabelReady: {
      color: colors.accent
    }
  });
}
