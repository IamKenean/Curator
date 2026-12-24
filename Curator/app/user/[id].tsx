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
import { HouseLights } from "../../src/components/HouseLights";
import { Reveal } from "../../src/components/Reveal";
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
import { useSavedState } from "../../src/lib/savedState";
import { useAuth } from "../../src/providers/AuthProvider";
import { useTheme } from "../../src/providers/ThemeProvider";
import type { ColorScheme } from "../../src/theme";
import { POSTER_CARD_WIDTH, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../../src/theme";
import type { RatedRecommendation, TmdbSearchResult, UserProfile } from "../../src/types";
import { showError } from "../../src/components/Toast";

type ProfileStats = Awaited<ReturnType<typeof getRecommendationStats>>;
const SESSION_ONLY = { disk: false };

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
        <Image source={{ uri: posterUri }} style={styles.putOnPoster} transition={220} />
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

async function loadVisibleLists(ownerId: string, viewerId: string) {
  const [friendships, userLists] = await Promise.all([getFriendships(viewerId), getUserLists(ownerId)]);
  const acceptedFriendIds = new Set(
    friendships
      .filter((friendship) => friendship.status === "accepted")
      .map((friendship) => getOtherUser(friendship, viewerId)?.id)
      .filter((friendId): friendId is string => Boolean(friendId))
  );
  return Promise.all(
    userLists
      .filter((list) => isListVisibleToViewer(list, viewerId, acceptedFriendIds))
      .map((list) => hydrateListEntries(list))
  );
}

export default function FriendProfileScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // Kept for this session only: reopening someone's page is instant, and nothing about them stays on the phone.
  const [friendProfile, saveFriendProfile] = useSavedState<UserProfile | null>(`user.${id}`, null, SESSION_ONLY);
  const [insight, saveInsight] = useSavedState<FriendProfileDetail | null>(`userInsight.${id}`, null, SESSION_ONLY);
  const [stats, saveStats] = useSavedState<ProfileStats | null>(`userStats.${id}`, null, SESSION_ONLY);
  const [recentPutOns, saveRecentPutOns, putOnsLoaded] = useSavedState<RatedRecommendation[]>(
    `userSent.${id}`,
    [],
    SESSION_ONLY
  );
  const [backdrops, saveBackdrops] = useSavedState<ProfileShowcase>(
    `userShowcase.${id}`,
    EMPTY_SHOWCASE,
    SESSION_ONLY
  );
  const [lists, setLists] = useState<CuratorList[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<ProfileSubTab>("Profile");
  const [loading, setLoading] = useState(true);
  const [selectedFilm, setSelectedFilm] = useState<TmdbSearchResult | null>(null);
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
      // Everything starts at once; each part shows as soon as it's ready.
      const profilePromise = getUserProfile(id);
      const [profile] = await Promise.all([
        profilePromise.then((loaded) => {
          if (loaded) {
            saveFriendProfile(loaded);
          }
          return loaded;
        }),
        Promise.all([profilePromise, getTrustScores(user.id)]).then(async ([loaded, trustScores]) => {
          if (loaded) {
            const [first] = await getFriendListInsights(user.id, [loaded], trustScores);
            saveInsight(first ? toFriendProfileDetail(first) : null);
          }
        }),
        getRecommendationStats(id).then(saveStats),
        getSentRecommendations(id).then(saveRecentPutOns),
        getProfileShowcase(id).then(saveBackdrops),
        getBlockedUserIds(user.id).then((blockedIds) => setBlocked(blockedIds.has(id))),
        SHOW_LISTS_IN_BETA ? loadVisibleLists(id, user.id).then(setLists) : null
      ]);
      if (!profile) {
        Alert.alert("Profile not found", "This user could not be loaded.", [
          { text: "Go back", onPress: () => router.back() }
        ]);
      }
    } catch (error) {
      showError("Could not load profile", (error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id, router, saveBackdrops, saveFriendProfile, saveInsight, saveRecentPutOns, saveStats, user]);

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
            <HouseLights />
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
                <Reveal>
                  <ProfileBackdropStrip showcase={backdrops} />
                </Reveal>
              ) : null}

              {favoriteFilm ? (
                <Pressable onPress={() => setSelectedFilm(favoriteFilm)} style={styles.picture}>
                  {favoriteFilm.poster_path ? (
                    <Image source={{ uri: `${posterBaseUrl}${favoriteFilm.poster_path}` }} style={styles.picturePoster} transition={220} />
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

              {stats ? (
                <Reveal style={styles.block}>
                  <FriendBill
                    sent={stats.sent}
                    rated={stats.rated}
                    responsesCount={stats.responses}
                    styles={styles}
                  />
                </Reveal>
              ) : null}

              {insight ? (
                <Reveal index={1} style={styles.block}>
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
                </Reveal>
              ) : null}

              {loading && !putOnsLoaded ? (
                <HouseLights />
              ) : (
              <Reveal index={2} style={styles.block}>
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
              </Reveal>
              )}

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
      paddingBottom: spacing.md,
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
      borderRadius: POSTER_RADIUS,
      height: posterHeight(POSTER_CARD_WIDTH),
      width: POSTER_CARD_WIDTH
    },
    putOnPosterFallback: {
      backgroundColor: colors.border,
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
