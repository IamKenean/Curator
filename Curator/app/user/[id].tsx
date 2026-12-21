import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { ActionSheetIOS, Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../../src/components/AppText";
import { ContentSubTabs } from "../../src/components/ContentSubTabs";
import { EmptyState } from "../../src/components/EmptyState";
import { FilmDetailModal } from "../../src/components/FilmDetailModal";
import { ListsPanel } from "../../src/components/lists/ListsPanel";
import { RankingsPanel } from "../../src/components/rankings/RankingsPanel";
import { Screen } from "../../src/components/Screen";
import { TabTopBar, TabTopBarSide } from "../../src/components/TabTopBar";
import { ProfileBackdropStrip } from "../../src/components/ProfileBackdropStrip";
import { UserAvatar } from "../../src/components/UserAvatar";
import {
  getFriendListInsights,
  toFriendProfileDetail,
  type FriendProfileDetail
} from "../../src/lib/friendInsights";
import { hydrateListEntries, getUserLists, isListVisibleToViewer, type CuratorList } from "../../src/lib/curatorLists";
import { SHOW_LISTS_IN_BETA } from "../../src/lib/betaFeatures";
import {
  getRecommendationStats,
  getSentRecommendations,
  getTrustScores,
  groupRecentSentByTitle
} from "../../src/lib/recommendations";
import { closenessPhrase, formatStarRating, trustPhraseFromPercent } from "../../src/lib/ratings";
import {
  EMPTY_SHOWCASE,
  getProfileShowcase,
  hasProfileBackdrops,
  type ProfileShowcase
} from "../../src/lib/profileBackdrops";
import { getFriendships, getOtherUser, getUserProfile } from "../../src/lib/social";
import { confirmBlockUser, getBlockedUserIds, openReportFlow, unblockUser } from "../../src/lib/moderation";
import { useAuth } from "../../src/providers/AuthProvider";
import { useTheme } from "../../src/providers/ThemeProvider";
import type { ColorScheme } from "../../src/theme";
import { POSTER_CARD_WIDTH, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../../src/theme";
import type { RatedRecommendation, TmdbSearchResult, UserProfile } from "../../src/types";
import { showError } from "../../src/components/Toast";

type ProfileSubTab = "Profile" | "Rankings" | "Lists" | "Watchlist";
const PROFILE_SUB_TABS: ProfileSubTab[] = SHOW_LISTS_IN_BETA
  ? ["Profile", "Rankings", "Lists", "Watchlist"]
  : ["Profile", "Rankings", "Watchlist"];
const RECENT_PUT_ONS_LIMIT = 8;
const AVATAR_SIZE = 72;

type FriendProfileStyles = ReturnType<typeof createStyles>;

function FriendBill({
  sent,
  rated,
  responsesCount,
  styles
}: {
  sent: number;
  rated: number;
  responsesCount: number;
  styles: FriendProfileStyles;
}) {
  const replies = responsesCount === 1 ? "reply" : "replies";
  return (
    <Text style={styles.billLine}>
      <Text style={styles.billCount}>{sent}</Text> sent
      <Text style={styles.billDot}> · </Text>
      <Text style={styles.billCount}>{rated}</Text> rated
      <Text style={styles.billDot}> · </Text>
      <Text style={styles.billCount}>{responsesCount}</Text> {replies}
    </Text>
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
  styles: FriendProfileStyles;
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

function favoriteFilmFromProfile(profile: UserProfile | null): TmdbSearchResult | null {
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

function InsightLine({
  label,
  value,
  styles
}: {
  label: string;
  value: string;
  styles: FriendProfileStyles;
}) {
  return (
    <View style={styles.ledgerRow}>
      <Text style={styles.insightLabel}>{label}</Text>
      <Text style={styles.insightValue}>{value}</Text>
    </View>
  );
}

export default function FriendProfileScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [friendProfile, setFriendProfile] = useState<UserProfile | null>(null);
  const [insight, setInsight] = useState<FriendProfileDetail | null>(null);
  const [sent, setSent] = useState(0);
  const [rated, setRated] = useState(0);
  const [responsesCount, setResponsesCount] = useState(0);
  const [recentPutOns, setRecentPutOns] = useState<RatedRecommendation[]>([]);
  const [lists, setLists] = useState<CuratorList[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<ProfileSubTab>("Profile");
  const [loading, setLoading] = useState(true);
  const [selectedFilm, setSelectedFilm] = useState<TmdbSearchResult | null>(null);
  const [backdrops, setBackdrops] = useState<ProfileShowcase>(EMPTY_SHOWCASE);
  const [blocked, setBlocked] = useState(false);
  const recentSentGroups = useMemo(
    () => groupRecentSentByTitle(recentPutOns).slice(0, RECENT_PUT_ONS_LIMIT),
    [recentPutOns]
  );

  const load = useCallback(async () => {
    if (!user || !id) {
      return;
    }

    setLoading(true);
    try {
      const profile = await getUserProfile(id);
      if (!profile) {
        Alert.alert("Profile not found", "This user could not be loaded.", [
          { text: "Go back", onPress: () => router.back() }
        ]);
        return;
      }

      setFriendProfile(profile);

      const [friendships, trustScores, stats, sentRecs, userLists, nextBackdrops, blockedIds] = await Promise.all([
        getFriendships(user.id),
        getTrustScores(user.id),
        getRecommendationStats(id),
        getSentRecommendations(id),
        SHOW_LISTS_IN_BETA ? getUserLists(id) : Promise.resolve([]),
        getProfileShowcase(id),
        getBlockedUserIds(user.id)
      ]);
      setBlocked(blockedIds.has(id));

      const acceptedFriendIds = new Set(
        friendships
          .filter((friendship) => friendship.status === "accepted")
          .map((friendship) => getOtherUser(friendship, user.id)?.id)
          .filter((friendId): friendId is string => Boolean(friendId))
      );

      const visibleLists = userLists.filter((list) =>
        isListVisibleToViewer(list, user.id, acceptedFriendIds)
      );

      const friendInsightItems = await getFriendListInsights(user.id, [profile], trustScores);
      const firstInsight = friendInsightItems.at(0);
      setInsight(firstInsight ? toFriendProfileDetail(firstInsight) : null);
      setSent(stats.sent);
      setRated(stats.rated);
      setResponsesCount(stats.responses);
      setRecentPutOns(sentRecs);
      setLists(await Promise.all(visibleLists.map((list) => hydrateListEntries(list))));
      setBackdrops(nextBackdrops);
    } catch (error) {
      showError("Could not load profile", (error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id, router, user]);

  useEffect(() => {
    void load();
  }, [load]);

  function putMeOn() {
    if (!id) {
      return;
    }
    router.push({ pathname: "/(tabs)/send", params: { friendId: id } });
  }

  function openProfileMenu() {
    if (!id || !friendProfile) {
      return;
    }
    const username = friendProfile.username;
    const options = ["Put them on", `Report @${username}`, blocked ? `Unblock @${username}` : `Block @${username}`, "Cancel"];

    ActionSheetIOS.showActionSheetWithOptions(
      { options, cancelButtonIndex: 3, destructiveButtonIndex: blocked ? undefined : 2 },
      (index) => {
        if (index === 0) {
          putMeOn();
        } else if (index === 1) {
          openReportFlow({
            reportedUserId: id,
            username,
            contentType: "user",
            excerpt: friendProfile.bio ?? undefined,
            onBlocked: () => router.back()
          });
        } else if (index === 2 && blocked) {
          void unblockUser(id)
            .then(() => setBlocked(false))
            .catch((error: Error) => showError("Could not unblock", error.message));
        } else if (index === 2) {
          void confirmBlockUser(id, username).then((didBlock) => {
            if (didBlock) {
              router.back();
            }
          });
        }
      }
    );
  }

  function openList(listId: string) {
    router.push({ pathname: "/list/[id]", params: { id: listId } });
  }

  if (!user || !id) {
    return null;
  }

  const displayName = friendProfile?.username ?? "curator";
  const headerTitle =
    SHOW_LISTS_IN_BETA && activeSubTab === "Lists"
      ? `${displayName}'s lists`
      : activeSubTab === "Watchlist"
        ? "Watchlist"
        : displayName;

  const favoriteFilm = favoriteFilmFromProfile(friendProfile);

  return (
    <>
    <Screen
      fill
      scroll={activeSubTab !== "Rankings"}
      edges={["left", "right"]}
      contentContainerStyle={styles.screenContent}
      headerStyle={styles.screenHeader}
      header={
        <>
          <TabTopBar
            title={headerTitle}
            left={<TabTopBarSide icon="chevron-back" onPress={() => router.back()} />}
            right={
              id === user.id ? (
                <TabTopBarSide icon="paper-plane-outline" onPress={putMeOn} />
              ) : (
                <TabTopBarSide icon="ellipsis-horizontal" onPress={openProfileMenu} />
              )
            }
          />
          <ContentSubTabs tabs={PROFILE_SUB_TABS} activeTab={activeSubTab} onTabPress={setActiveSubTab} tone="quiet" />
        </>
      }
    >
      {activeSubTab === "Rankings" ? (
        <View style={styles.rankingsPanel}>
          <RankingsPanel active userId={id} readOnly />
        </View>
      ) : SHOW_LISTS_IN_BETA && activeSubTab === "Lists" ? (
        <View style={styles.mainContent}>
          <ListsPanel
            lists={lists}
            currentUserId={user.id}
            emptyTitle="No shared lists yet"
            emptyBody={`@${displayName} hasn't shared any lists you can view.`}
            onListPress={(list) => openList(list.id)}
          />
        </View>
      ) : activeSubTab === "Watchlist" ? (
        <View style={styles.mainContent}>
          <EmptyState
            title="Watchlist is private"
            body={`@${displayName}'s watchlist isn't visible to friends yet.`}
          />
        </View>
      ) : (
        <View style={styles.mainContent}>
          {loading && !friendProfile ? (
            <Text style={styles.loading}>Loading profile...</Text>
          ) : (
            <>
              <View style={styles.identity}>
                <UserAvatar profile={friendProfile} size={AVATAR_SIZE} />
                <View style={styles.identityCopy}>
                  <Text style={styles.username} numberOfLines={1}>
                    @{displayName}
                  </Text>
                  {friendProfile?.bio?.trim() || insight?.activityLine ? (
                    <Text style={styles.bio}>{friendProfile?.bio?.trim() || insight?.activityLine}</Text>
                  ) : null}
                </View>
              </View>

              {hasProfileBackdrops(backdrops) ? (
                <ProfileBackdropStrip showcase={backdrops} />
              ) : null}

              {favoriteFilm ? (
                <Pressable onPress={() => setSelectedFilm(favoriteFilm)} style={styles.picture}>
                  {favoriteFilm.poster_path ? (
                    <Image source={{ uri: `${posterBaseUrl}${favoriteFilm.poster_path}` }} style={styles.picturePoster} />
                  ) : (
                    <View style={[styles.picturePoster, styles.putOnPosterFallback]}>
                      <Ionicons name="film-outline" size={18} color={colors.muted} />
                    </View>
                  )}
                  <View style={styles.pictureCopy}>
                    <Text style={styles.kicker}>Favorite film</Text>
                    <Text style={styles.pictureTitle} numberOfLines={2}>
                      {favoriteFilm.title}
                    </Text>
                    <Text style={styles.pictureYear}>{favoriteFilm.year}</Text>
                  </View>
                </Pressable>
              ) : null}

              <View style={styles.block}>
                <FriendBill sent={sent} rated={rated} responsesCount={responsesCount} styles={styles} />
              </View>

              {insight ? (
                <View style={styles.block}>
                  <Text style={styles.kicker}>Trust</Text>
                  <View style={styles.ledger}>
                    <InsightLine
                      label="Your trust in them"
                      value={trustPhraseFromPercent(insight.yourTrustPercent, insight.trustScore?.total_recs ?? 0)}
                      styles={styles}
                    />
                    <InsightLine
                      label="Their trust in you"
                      value={trustPhraseFromPercent(insight.theirTrustPercent, undefined, "them")}
                      styles={styles}
                    />
                    <InsightLine
                      label="Hit rate with you"
                      value={trustPhraseFromPercent(insight.hitRateWithYou)}
                      styles={styles}
                    />
                    <InsightLine
                      label="Taste match"
                      value={closenessPhrase(insight.tasteMatchPercent)}
                      styles={styles}
                    />
                    <InsightLine
                      label="Sent to you"
                      value={String(insight.sentCount)}
                      styles={styles}
                    />
                  </View>

                  {insight.topGenres.length > 0 ? (
                    <View style={styles.genreRow}>
                      {insight.topGenres.map((genre) => (
                        <Text key={genre} style={styles.genreChip}>
                          {genre}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.block}>
                <Text style={styles.kicker}>Recently sent</Text>
                {recentSentGroups.length === 0 ? (
                  <Text style={styles.emptyPutOns}>Nothing sent yet.</Text>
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

              <Pressable
                accessibilityRole="button"
                onPress={putMeOn}
                style={({ pressed }) => [styles.commit, pressed && styles.commitPressed]}
              >
                <Text style={styles.commitLabel}>Put them on</Text>
                <Ionicons name="paper-plane-outline" size={16} color={colors.accent} />
              </Pressable>
            </>
          )}
        </View>
      )}
    </Screen>

    <FilmDetailModal
      visible={selectedFilm != null}
      title={selectedFilm}
      onClose={() => setSelectedFilm(null)}
    />
    </>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    screenHeader: {
      gap: spacing.md,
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
      gap: spacing.lg
    },
    rankingsPanel: {
      flex: 1,
      minHeight: 0
    },
    loading: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      paddingHorizontal: spacing.sm
    },
    identity: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md
    },
    identityCopy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    username: {
      ...type.display,
      color: colors.text,
      fontSize: 22,
      letterSpacing: 0.4,
      minWidth: 0
    },
    bio: {
      ...type.quote,
      color: colors.text,
      fontSize: 15,
      lineHeight: 21
    },
    picture: {
      alignItems: "center",
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.md,
      padding: spacing.md
    },
    picturePoster: {
      backgroundColor: colors.border,
      borderRadius: POSTER_RADIUS,
      height: posterHeight(56),
      width: 56
    },
    pictureCopy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    pictureTitle: {
      ...type.display,
      color: colors.text,
      fontSize: 18,
      letterSpacing: 0.3
    },
    pictureYear: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    block: {
      gap: spacing.sm
    },
    billLine: {
      ...type.ui,
      color: colors.text,
      fontSize: 14
    },
    billCount: {
      ...type.uiMedium,
      color: colors.star,
      fontSize: 16
    },
    billDot: {
      ...type.ui,
      color: colors.muted,
      fontSize: 14
    },
    ledger: {
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth
    },
    ledgerRow: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      justifyContent: "space-between",
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    insightLabel: {
      ...type.ui,
      color: colors.muted,
      flex: 1,
      fontSize: 12
    },
    insightValue: {
      ...type.quote,
      color: colors.text,
      fontSize: 14,
      lineHeight: 18,
      textAlign: "right"
    },
    genreRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm
    },
    genreChip: {
      ...type.uiMedium,
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      color: colors.text,
      fontSize: 12,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs + 2
    },
    emptyPutOns: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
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
    },
    // Same commit bar as the Send screen: a hairline rule and accent text, not a filled button.
    commit: {
      alignItems: "center",
      alignSelf: "stretch",
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      justifyContent: "center",
      minHeight: 52,
      paddingVertical: spacing.md
    },
    commitPressed: {
      opacity: 0.7
    },
    commitLabel: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 15
    }
  });
}
