import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Text } from "../../AppText";
import {
  loadRankingsArenaFeed,
  type ArenaFilmRef,
  type EdgeOutCard,
  type RankingsArenaFeed,
  type TasteMatchCard
} from "../../../lib/rankingsArenaFeed";
import { EMPTY_RANKINGS_ARENA_FEED } from "../../../lib/rankingsArenaTypes";
import { useAuth } from "../../../providers/AuthProvider";
import { useMockData } from "../../../providers/MockDataProvider";
import { useTheme } from "../../../providers/ThemeProvider";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../../../theme";
import type { TmdbSearchResult } from "../../../types";
import { TasteMatchArenaCard } from "./TasteMatchArenaCard";
import { TasteMatchDetailSheet } from "./TasteMatchDetailSheet";
import { SearchField } from "../../SearchField";
import { PublishedRankingSearchCard } from "../PublishedRankingSearchCard";
import { FeaturedPublishedRankingRow } from "./FeaturedPublishedRankingRow";
import { FeaturedRankingDevSheet } from "./FeaturedRankingDevSheet";
import { FeaturedRankingStrip } from "./FeaturedRankingStrip";
import { HotSeatArenaCard } from "./HotSeatArenaCard";
import { HotSeatDetailSheet } from "./HotSeatDetailSheet";
import { PublishedRankingDetailSheet } from "./PublishedRankingDetailSheet";
import { BlindRankSession } from "./BlindRankSession";
import { OpenRankSession } from "./OpenRankSession";
import {
  buildFriendPromptRankings,
  RankWithFriendsResultsSheet,
  type RankWithFriendsResult
} from "./RankWithFriendsResultsSheet";
import {
  getDailyFeaturedRankings,
  getPublishedRankings,
  type PublishedRanking
} from "../../../lib/publishedRankings";
import { SHOW_DEV_FEATURES } from "../../../lib/betaFeatures";
import type { ArenaFriendRef, RankWithFriendsPrompt, HotSeatCard } from "../../../lib/rankingsArenaTypes";
import { addToTop10, reorderTop10 } from "../../../lib/userRankings";
import type { RankingListType } from "../../../lib/rankingListTypes";
import { showError, showToast } from "../../Toast";

const PROMPT_CARD_WIDTH = 280;
const EDGE_CARD_WIDTH = 228;
const EDGE_BANNER_HEIGHT = 42;
const EDGE_LOSER_WIDTH = 56;
const EDGE_WINNER_WIDTH = 56;
const THUMB_WIDTH = 44;

type CounterRankingFilm = ArenaFilmRef & { rank_position: number };

type RankingsArenaFeedProps = {
  active?: boolean;
  onOpenFilm?: (film: TmdbSearchResult) => void;
  onOpenProfile?: (userId: string) => void;
  onManageRankings?: () => void;
};

function SectionEmpty({ text, styles }: { text: string; styles: ReturnType<typeof createStyles> }) {
  return <Text style={styles.sectionEmpty}>{text}</Text>;
}

function isMockUserId(userId: string) {
  return userId.startsWith("mock-");
}

function filmToTmdb(film: ArenaFilmRef): TmdbSearchResult {
  return {
    id: film.tmdb_id,
    title: film.title,
    year: film.year ?? "",
    media_type: film.media_type,
    poster_path: film.poster_path,
    overview: ""
  };
}

function EdgeBannerCrop({
  film,
  side,
  styles
}: {
  film: ArenaFilmRef;
  side: "left" | "right";
  styles: ReturnType<typeof createStyles>;
}) {
  const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;

  return (
    <View style={styles.edgeBannerHalf}>
      {uri ? (
        <Image
          contentFit="cover"
          source={{ uri }}
          style={[styles.edgeBannerImage, side === "left" ? styles.edgeBannerImageLeft : styles.edgeBannerImageRight]}
        />
      ) : (
        <View style={[styles.edgeBannerImage, styles.edgeBannerFallback]}>
          <Text style={styles.edgeBannerFallbackText}>{film.title.slice(0, 1)}</Text>
        </View>
      )}
    </View>
  );
}

function EdgeDuelPoster({
  film,
  rank,
  variant,
  styles,
  onPress
}: {
  film: ArenaFilmRef;
  rank: number;
  variant: "loser" | "winner";
  styles: ReturnType<typeof createStyles>;
  onPress: () => void;
}) {
  const width = variant === "winner" ? EDGE_WINNER_WIDTH : EDGE_LOSER_WIDTH;
  const height = posterHeight(width);
  const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;
  const isWinner = variant === "winner";

  return (
    <Pressable
      onPress={(event) => {
        event.stopPropagation();
        onPress();
      }}
      style={[
        styles.edgeDuelPoster,
        isWinner ? styles.edgeDuelPosterWinner : styles.edgeDuelPosterLoser,
        { width, height }
      ]}
    >
      {uri ? (
        <Image source={{ uri }} style={[styles.edgePosterImage, { width, height }]} />
      ) : (
        <View
          style={[
            styles.edgePosterImage,
            styles.edgePosterFallback,
            { width, height }
          ]}
        >
          <Text style={styles.edgePosterFallbackText}>{film.title.slice(0, 1)}</Text>
        </View>
      )}
      <View style={isWinner ? styles.edgeRankPill : styles.edgeRankPillMuted}>
        <Text style={isWinner ? styles.edgeRankPillText : styles.edgeRankPillTextMuted}>#{rank}</Text>
      </View>
    </Pressable>
  );
}

function EdgeOutArenaCard({
  edge,
  first,
  styles,
  onPress,
  onOpenFilm
}: {
  edge: EdgeOutCard;
  first: boolean;
  styles: ReturnType<typeof createStyles>;
  onPress: () => void;
  onOpenFilm: (film: ArenaFilmRef) => void;
}) {
  const winnerHeight = posterHeight(EDGE_WINNER_WIDTH);
  const heroHeight = EDGE_BANNER_HEIGHT + winnerHeight - 18;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={edge.headline}
      onPress={onPress}
      style={[styles.column, first && styles.columnFirst, { width: EDGE_CARD_WIDTH }]}
    >
      <View style={[styles.edgeHero, { height: heroHeight }]}>
        <View style={[styles.edgeBanner, { height: EDGE_BANNER_HEIGHT }]}>
          <EdgeBannerCrop film={edge.losing_film} side="left" styles={styles} />
          <EdgeBannerCrop film={edge.winning_film} side="right" styles={styles} />
          <View style={styles.edgeBannerShade} />
          <View style={styles.edgeBannerSeam} />
          <LinearGradient
            colors={["transparent", "rgba(0,0,0,0.55)"]}
            locations={[0.35, 1]}
            pointerEvents="none"
            style={styles.edgeBannerFade}
          />
        </View>

        <View style={styles.edgeDuel}>
          <EdgeDuelPoster
            film={edge.losing_film}
            rank={edge.your_rank}
            styles={styles}
            variant="loser"
            onPress={() => onOpenFilm(edge.losing_film)}
          />
          <View style={styles.edgeDuelGap} />
          <EdgeDuelPoster
            film={edge.winning_film}
            rank={edge.their_rank}
            styles={styles}
            variant="winner"
            onPress={() => onOpenFilm(edge.winning_film)}
          />
        </View>
      </View>

      <View style={styles.edgeCopy}>
        <Text numberOfLines={2} style={styles.edgeHeadline}>
          {edge.headline}
        </Text>
        <Text numberOfLines={1} style={styles.edgeMeta}>
          @{edge.friend.username} · {edge.list_label}
        </Text>
      </View>
    </Pressable>
  );
}

function ArenaSection({
  title,
  subtitle,
  children,
  styles
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function HorizontalCarousel({
  children,
  styles,
  contentStyle
}: {
  children: ReactNode;
  styles: ReturnType<typeof createStyles>;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <ScrollView
      horizontal
      nestedScrollEnabled
      showsHorizontalScrollIndicator={false}
      style={styles.carouselBleed}
      contentContainerStyle={[styles.carouselContent, contentStyle]}
    >
      {children}
    </ScrollView>
  );
}

function PosterThumb({
  film,
  width = THUMB_WIDTH,
  rank,
  styles,
  onPress
}: {
  film: ArenaFilmRef;
  width?: number;
  rank?: number;
  styles: ReturnType<typeof createStyles>;
  onPress?: () => void;
}) {
  const height = posterHeight(width);
  const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rank ? `#${rank}, ${film.title}` : film.title}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.thumbWrap, { width }]}
    >
      {uri ? (
        <Image source={{ uri }} style={[styles.thumb, { width, height }]} />
      ) : (
        <View style={[styles.thumb, styles.thumbFallback, { width, height }]}>
          <Text style={styles.thumbFallbackText}>{film.title.slice(0, 1)}</Text>
        </View>
      )}
      {rank != null ? (
        <View style={styles.rankBadge}>
          <Text style={styles.rankBadgeText}>#{rank}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function RankingsArenaFeed({
  active = true,
  onOpenFilm,
  onOpenProfile,
  onManageRankings
}: RankingsArenaFeedProps) {
  const { user } = useAuth();
  const { colors } = useTheme();
  const { revision } = useMockData();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [feed, setFeed] = useState<RankingsArenaFeed | null>(null);
  const [backendReady, setBackendReady] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState<TasteMatchCard | null>(null);
  const [devFeaturedOpen, setDevFeaturedOpen] = useState(false);
  const [publishedRankings, setPublishedRankings] = useState<PublishedRanking[]>([]);
  const [publishedSearchResults, setPublishedSearchResults] = useState<PublishedRanking[]>([]);
  const [publishedReady, setPublishedReady] = useState(true);
  const [rankingSearch, setRankingSearch] = useState("");
  const [selectedPublished, setSelectedPublished] = useState<PublishedRanking | null>(null);
  const [rankSession, setRankSession] = useState<RankWithFriendsPrompt | null>(null);
  const [selectedHotSeat, setSelectedHotSeat] = useState<HotSeatCard | null>(null);
  const [counterHotSeatTarget, setCounterHotSeatTarget] = useState<HotSeatCard | null>(null);
  const [hotSeatStances, setHotSeatStances] = useState<Record<string, "agree" | "disagree">>({});
  const [hotSeatCounters, setHotSeatCounters] = useState<Record<string, CounterRankingFilm[]>>({});
  const [promptResults, setPromptResults] = useState<Record<string, RankWithFriendsResult>>({});
  const [selectedPromptResult, setSelectedPromptResult] = useState<RankWithFriendsResult | null>(null);

  const loadPublishedCatalog = useCallback(async () => {
    const result = await getPublishedRankings();
    setPublishedRankings(result.rows);
    setPublishedReady(result.ready);
  }, []);

  const load = useCallback(async () => {
    if (!user) {
      return;
    }

    setLoading(true);
    try {
      const [result] = await Promise.all([loadRankingsArenaFeed(user.id), loadPublishedCatalog()]);
      setFeed(result.feed);
      setBackendReady(result.backendReady);
      setLoadError(null);
    } catch (error) {
      // Not a setup problem: the backend answered with an error (or the network failed).
      const message = (error as Error).message;
      console.warn("Rankings arena load failed:", message);
      setFeed(EMPTY_RANKINGS_ARENA_FEED);
      setLoadError(message);
    } finally {
      setLoading(false);
    }
  }, [loadPublishedCatalog, user]);

  useEffect(() => {
    if (active) {
      void load();
    }
  }, [active, load, revision]);

  useEffect(() => {
    if (!active) {
      return;
    }

    const query = rankingSearch.trim();
    if (!query) {
      setPublishedSearchResults([]);
      return;
    }

    let cancelled = false;
    const handle = setTimeout(() => {
      void getPublishedRankings(query).then((result) => {
        if (!cancelled) {
          setPublishedSearchResults(result.rows);
          setPublishedReady(result.ready);
        }
      });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [active, rankingSearch]);

  function openFilm(film: ArenaFilmRef) {
    onOpenFilm?.(filmToTmdb(film));
  }

  function openProfile(userId: string) {
    if (isMockUserId(userId)) {
      return;
    }
    onOpenProfile?.(userId);
  }

  async function addHotSeatFilmToMyList(hotSeat: HotSeatCard, film: ArenaFilmRef & { rank_position: number }) {
    if (!user) {
      return;
    }

    try {
      await addToTop10(
        user.id,
        { id: film.tmdb_id, media_type: film.media_type },
        hotSeat.list_type as RankingListType,
        film.rank_position
      );
      showToast("Added to your ranking", `${film.title} was added to your ${hotSeat.list_type_label} list.`);
      await load();
    } catch (error) {
      showError("Could not add pick", (error as Error).message);
    }
  }

  function counterHotSeat(hotSeat: HotSeatCard) {
    setCounterHotSeatTarget(hotSeat);
    setSelectedHotSeat(null);
    setRankSession({
      id: `counter-${hotSeat.id}`,
      title: `Counter ${hotSeat.list_type_label}`,
      subtitle: `Build your response to @${hotSeat.friend.username}'s list.`,
      source: "friend",
      mode: "open_rank",
      films: hotSeat.preview,
      friend: hotSeat.friend
    });
  }

  function collectArenaFriends(): ArenaFriendRef[] {
    if (!feed) {
      return [];
    }

    const friends: ArenaFriendRef[] = [];
    for (const match of feed.tasteMatches) {
      if (match.friend) {
        friends.push(match.friend);
      }
    }
    for (const edge of feed.edgesOut) {
      friends.push(edge.friend);
    }
    if (feed.hotSeat) {
      friends.push(feed.hotSeat.friend);
    }
    for (const disagreement of feed.rankedDisagreements) {
      for (const placement of disagreement.placements) {
        friends.push(placement.friend);
      }
    }
    return friends;
  }

  async function completeRankSession(rankings: { film: ArenaFilmRef; rank_position: number }[]) {
    if (!user || !rankSession) {
      return;
    }

    if (rankSession.id.startsWith("counter-") && counterHotSeatTarget) {
      try {
        await reorderTop10(
          user.id,
          rankings.map((entry) => ({ tmdb_id: entry.film.tmdb_id, media_type: entry.film.media_type })),
          counterHotSeatTarget.list_type as RankingListType
        );
        const counterRanking = rankings.map((entry) => ({ ...entry.film, rank_position: entry.rank_position }));
        setHotSeatCounters((current) => ({ ...current, [counterHotSeatTarget.id]: counterRanking }));
        setSelectedHotSeat(counterHotSeatTarget);
        showToast("Counter saved", `Your ${counterHotSeatTarget.list_type_label} counter ranking is saved.`);
        setCounterHotSeatTarget(null);
        await load();
      } catch (error) {
        showError("Could not save counter", (error as Error).message);
      }
      return;
    }

    const result: RankWithFriendsResult = {
      prompt: rankSession,
      yourRankings: rankings.map((entry) => ({ ...entry.film, rank_position: entry.rank_position })),
      friendRankings: buildFriendPromptRankings(rankSession, collectArenaFriends())
    };
    setPromptResults((current) => ({ ...current, [rankSession.id]: result }));
    setRankSession(null);
    setSelectedPromptResult(result);
  }

  if (!user) {
    return null;
  }

  if (loading && !feed) {
    return <Text style={styles.loading}>House lights...</Text>;
  }

  if (!feed) {
    return null;
  }

  const featuredPublished = getDailyFeaturedRankings(publishedRankings, feed.featuredRanking?.id);
  const searchResults = rankingSearch.trim() ? publishedSearchResults : [];

  return (
    <View style={styles.feedContent}>
      <View style={styles.pageTop}>
        <View style={styles.searchRow}>
          <SearchField
            compact
            fill
            placeholder="Search rankings"
            value={rankingSearch}
            onChangeText={setRankingSearch}
          />
          {onManageRankings ? (
            <Pressable hitSlop={8} onPress={onManageRankings} style={styles.topLink}>
              <Text style={styles.topLinkText}>Top 10s</Text>
              <Ionicons name="chevron-forward" size={14} color={colors.accent} />
            </Pressable>
          ) : null}
        </View>

        {loadError ? (
          <Pressable onPress={() => void load()} style={styles.setupBanner}>
            <Text style={styles.setupTitle}>Couldn’t load rankings</Text>
            <Text style={styles.setupBody}>Tap to try again. ({loadError})</Text>
          </Pressable>
        ) : null}

        {!backendReady ? (
          <View style={styles.setupBanner}>
            <Text style={styles.setupTitle}>Rankings setup needed</Text>
            <Text style={styles.setupBody}>
              Run `supabase/rankings-arena.sql` in Supabase SQL Editor, then reload.
            </Text>
          </View>
        ) : null}

        {!publishedReady ? (
          <View style={styles.setupBanner}>
            <Text style={styles.setupTitle}>Published rankings setup needed</Text>
            <Text style={styles.setupBody}>
              Run `supabase/published-rankings.sql` in Supabase SQL Editor, then reload.
            </Text>
          </View>
        ) : null}

        {feed.featuredRanking ? (
          <FeaturedRankingStrip ranking={feed.featuredRanking} onOpenFilm={openFilm} />
        ) : (
          <View style={styles.featuredEmpty}>
            <Text style={styles.featuredEmptyLabel}>Featured</Text>
            <SectionEmpty
              styles={styles}
              text={
                SHOW_DEV_FEATURES
                  ? "No featured ranking yet. Build a local Top 10 preview."
                  : "No featured ranking yet. Published Top 10s will appear here soon."
              }
            />
            {SHOW_DEV_FEATURES ? (
              <Pressable onPress={() => setDevFeaturedOpen(true)} style={styles.featuredBuildButton}>
                <Text style={styles.featuredBuildButtonText}>Build featured Top 10</Text>
              </Pressable>
            ) : null}
          </View>
        )}

        {rankingSearch.trim().length > 0 ? (
          <View style={styles.searchResultsBox}>
            <Text style={styles.searchResultsLabel}>
              {searchResults.length > 0 ? "Results" : "No rankings found"}
            </Text>
            <View style={styles.searchResultsList}>
              {searchResults.map((ranking, index) => (
                <PublishedRankingSearchCard
                  key={ranking.id}
                  ranking={ranking}
                  showDivider={index > 0}
                  onPress={() => setSelectedPublished(ranking)}
                />
              ))}
            </View>
          </View>
        ) : null}

        {featuredPublished.length > 0 ? (
          <View style={styles.featuredRankingsBlock}>
            <Text style={styles.featuredRankingsLabel}>House bills</Text>
            <View style={styles.featuredRankingsList}>
              {featuredPublished.map((ranking) => (
                <FeaturedPublishedRankingRow
                  key={ranking.id}
                  ranking={ranking}
                  onOpenFilm={openFilm}
                  onOpenProfile={openProfile}
                  onPress={() => setSelectedPublished(ranking)}
                />
              ))}
            </View>
          </View>
        ) : null}
      </View>

      <ArenaSection
        title="Same house"
        subtitle="Who sits near you on the list"
        styles={styles}
      >
        {feed.tasteMatches.length > 0 ? (
          <HorizontalCarousel styles={styles}>
            {feed.tasteMatches.map((item, index) => (
              <View key={item.id} style={[styles.column, index === 0 && styles.columnFirst]}>
                <TasteMatchArenaCard match={item} onPress={() => setSelectedMatch(item)} />
              </View>
            ))}
          </HorizontalCarousel>
        ) : (
          <SectionEmpty styles={styles} text="Rank your Top 10 and add friends to unlock taste matches." />
        )}
      </ArenaSection>

      {feed.hotSeat ? (
        <ArenaSection title="Now showing" subtitle="One friend's list, on the screen" styles={styles}>
          <HotSeatArenaCard
            hotSeat={feed.hotSeat}
            onOpenFilm={openFilm}
            onOpenProfile={() => openProfile(feed.hotSeat!.friend.user_id)}
            onPress={() => setSelectedHotSeat(feed.hotSeat)}
          />
        </ArenaSection>
      ) : null}

      <ArenaSection
        title="Double feature"
        subtitle="Five films. Two houses."
        styles={styles}
      >
        {feed.rankWithFriends.length > 0 ? (
          <HorizontalCarousel styles={styles}>
            {feed.rankWithFriends.map((prompt, index) => {
              const isBlind = prompt.mode === "blind_rank";
              const completed = promptResults[prompt.id];
              return (
            <View
              key={prompt.id}
              style={[styles.column, index === 0 && styles.columnFirst, { width: PROMPT_CARD_WIDTH }]}
            >
              <Text style={styles.promptKicker}>{isBlind ? "Blind" : "Open"}</Text>
              <Text style={styles.promptTitle}>{prompt.title}</Text>
              <Text style={styles.promptSubtitle}>{prompt.subtitle}</Text>
              {isBlind ? (
                <View style={styles.blindPosterRow}>
                  {prompt.films.map((film, index) => (
                    <View key={`${film.media_type}-${film.tmdb_id}`} style={styles.blindPosterSlot}>
                      <Text style={styles.blindPosterSlotText}>{index + 1}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false}>
                  <View style={styles.promptPosterRow}>
                    {prompt.films.map((film) => (
                      <PosterThumb
                        key={`${film.media_type}-${film.tmdb_id}`}
                        film={film}
                        styles={styles}
                        width={36}
                        onPress={() => openFilm(film)}
                      />
                    ))}
                  </View>
                </ScrollView>
              )}
              {completed ? (
                <Pressable onPress={() => setSelectedPromptResult(completed)} style={styles.promptButton}>
                  <Text style={styles.promptButtonText}>See the house</Text>
                  <Ionicons name="arrow-forward" size={14} color={colors.accent} />
                </Pressable>
              ) : (
                <Pressable onPress={() => setRankSession(prompt)} style={styles.promptButton}>
                  <Text style={styles.promptButtonText}>{isBlind ? "Take a seat" : "Rank these"}</Text>
                  <Ionicons name="arrow-forward" size={14} color={colors.accent} />
                </Pressable>
              )}
            </View>
              );
            })}
          </HorizontalCarousel>
        ) : (
          <SectionEmpty styles={styles} text="Server ranking prompts will appear here once configured." />
        )}
      </ArenaSection>

      {feed.edgesOut.length > 0 ? (
        <ArenaSection title="Split bill" subtitle="The same slot, different pictures" styles={styles}>
          <HorizontalCarousel styles={styles}>
            {feed.edgesOut.map((edge, index) => (
              <EdgeOutArenaCard
                key={edge.id}
                edge={edge}
                first={index === 0}
                styles={styles}
                onPress={() => openProfile(edge.friend.user_id)}
                onOpenFilm={openFilm}
              />
            ))}
          </HorizontalCarousel>
        </ArenaSection>
      ) : null}

      {feed.rankedDisagreements.length > 0 ? (
        <ArenaSection
          title="Different seats"
          subtitle="Same film, different slots"
          styles={styles}
        >
          {feed.rankedDisagreements.map((item) => (
            <View key={item.id} style={styles.disagreementCard}>
              <PosterThumb film={item.film} styles={styles} onPress={() => openFilm(item.film)} />
              <View style={styles.disagreementCopy}>
                <Text style={styles.disagreementTitle}>{item.title}</Text>
                <Text style={styles.placementText}>
                  {item.placements
                    .map((placement) => `@${placement.friend.username} #${placement.rank_position}`)
                    .join("  ·  ")}
                </Text>
              </View>
            </View>
          ))}
        </ArenaSection>
      ) : null}

      {feed.tasteTrails.length > 0 ? (
        <ArenaSection title="Also playing" subtitle="The same picture, other bills" styles={styles}>
          {feed.tasteTrails.map((trail) => (
            <View key={trail.id} style={styles.trailCard}>
              <View style={styles.trailHeader}>
                <PosterThumb film={trail.anchor_film} styles={styles} onPress={() => openFilm(trail.anchor_film)} />
                <View style={styles.trailCopy}>
                  <Text style={styles.trailTitle}>You ranked {trail.anchor_film.title} highly</Text>
                  {trail.your_rank ? (
                    <Text style={styles.trailMeta}>Your all-time #{trail.your_rank}</Text>
                  ) : null}
                </View>
              </View>
              <Text style={styles.trailLabel}>It appears in</Text>
              <View style={styles.trailList}>
                {trail.appears_in.map((entry) => (
                  <Text key={entry.list_title} style={styles.trailEntry}>
                    {entry.list_title}
                    {entry.owner ? <Text style={styles.trailOwner}>  @{entry.owner.username}</Text> : null}
                  </Text>
                ))}
              </View>
            </View>
          ))}
        </ArenaSection>
      ) : null}

      <OpenRankSession
        films={rankSession?.mode === "open_rank" ? rankSession.films : []}
        subtitle={rankSession?.subtitle}
        title={rankSession?.title ?? "Open rank"}
        visible={rankSession?.mode === "open_rank"}
        onClose={() => {
          setRankSession(null);
          setCounterHotSeatTarget(null);
        }}
        onComplete={completeRankSession}
      />
      <BlindRankSession
        films={rankSession?.mode === "blind_rank" ? rankSession.films : []}
        subtitle={rankSession?.subtitle}
        title={rankSession?.title ?? "Blind rank"}
        visible={rankSession?.mode === "blind_rank"}
        onClose={() => {
          setRankSession(null);
          setCounterHotSeatTarget(null);
        }}
        onComplete={completeRankSession}
      />
      <TasteMatchDetailSheet
        match={selectedMatch}
        visible={Boolean(selectedMatch)}
        onClose={() => setSelectedMatch(null)}
        onOpenFilm={openFilm}
        onOpenProfile={openProfile}
      />
      {SHOW_DEV_FEATURES ? (
        <FeaturedRankingDevSheet
          userId={user.id}
          visible={devFeaturedOpen}
          onClose={() => setDevFeaturedOpen(false)}
          onSaved={() => {
            void load();
          }}
        />
      ) : null}
      <PublishedRankingDetailSheet
        ranking={selectedPublished}
        visible={Boolean(selectedPublished)}
        onClose={() => setSelectedPublished(null)}
      />
      <HotSeatDetailSheet
        counterRanking={selectedHotSeat ? hotSeatCounters[selectedHotSeat.id] : undefined}
        hotSeat={selectedHotSeat}
        stance={selectedHotSeat ? hotSeatStances[selectedHotSeat.id] : undefined}
        visible={Boolean(selectedHotSeat)}
        onClose={() => setSelectedHotSeat(null)}
        onCounter={counterHotSeat}
        onFilmAdd={addHotSeatFilmToMyList}
        onOpenFilm={openFilm}
        onOpenProfile={openProfile}
        onStanceChange={(hotSeat, stance) => {
          setHotSeatStances((current) => ({ ...current, [hotSeat.id]: stance }));
        }}
      />
      <RankWithFriendsResultsSheet
        result={selectedPromptResult}
        visible={Boolean(selectedPromptResult)}
        onClose={() => setSelectedPromptResult(null)}
        onOpenFilm={openFilm}
        onOpenProfile={openProfile}
      />
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    feed: {
      flex: 1
    },
    feedContent: {
      gap: spacing.xl,
      paddingBottom: spacing.xl,
      paddingTop: spacing.xs
    },
    setupBanner: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      gap: spacing.xs,
      paddingVertical: spacing.md
    },
    setupTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15
    },
    setupBody: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    sectionEmpty: {
      ...type.quote,
      color: colors.muted,
      fontSize: 14,
      lineHeight: 19
    },
    loading: {
      color: colors.muted,
      fontSize: 13,
      padding: spacing.lg
    },
    pageTop: {
      gap: spacing.md
    },
    searchRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm,
      width: "100%"
    },
    topLink: {
      alignItems: "center",
      flexDirection: "row",
      flexShrink: 0,
      gap: 2,
      paddingVertical: spacing.xs
    },
    topLinkText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 13
    },
    featuredRankingsBlock: {
      gap: spacing.sm
    },
    featuredRankingsLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    featuredRankingsList: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth
    },
    searchResultsBox: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      gap: spacing.sm,
      paddingBottom: spacing.sm
    },
    searchResultsLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    searchResultsList: {
      gap: spacing.sm
    },
    section: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      gap: spacing.md,
      paddingTop: spacing.lg
    },
    sectionHeader: {
      gap: spacing.xs
    },
    sectionTitle: {
      ...type.display,
      color: colors.text,
      fontSize: 12,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    sectionSubtitle: {
      ...type.quote,
      color: colors.muted,
      fontSize: 14,
      lineHeight: 19
    },
    carouselBleed: {
      marginHorizontal: -spacing.lg
    },
    carouselContent: {
      paddingHorizontal: spacing.lg
    },
    column: {
      borderLeftColor: colors.border,
      borderLeftWidth: StyleSheet.hairlineWidth,
      gap: spacing.sm,
      paddingHorizontal: spacing.md
    },
    columnFirst: {
      borderLeftWidth: 0,
      paddingLeft: 0
    },
    trailList: {
      gap: spacing.xs
    },
    trailEntry: {
      ...type.ui,
      color: colors.text,
      fontSize: 13
    },
    trailOwner: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    },
    promptKicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    promptTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 16,
      lineHeight: 21
    },
    promptSubtitle: {
      ...type.quote,
      color: colors.muted,
      fontSize: 14,
      lineHeight: 19
    },
    promptPosterRow: {
      flexDirection: "row",
      gap: spacing.xs,
      paddingVertical: spacing.xs
    },
    blindPosterRow: {
      flexDirection: "row",
      gap: spacing.xs,
      paddingVertical: spacing.xs
    },
    blindPosterSlot: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderStyle: "dashed",
      borderWidth: 1,
      height: posterHeight(36),
      justifyContent: "center",
      width: 36
    },
    blindPosterSlotText: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    promptButton: {
      alignItems: "center",
      alignSelf: "flex-start",
      flexDirection: "row",
      gap: spacing.xs,
      marginTop: "auto",
      paddingVertical: spacing.xs
    },
    promptButtonText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 14
    },
    edgeHero: {
      borderRadius: POSTER_RADIUS,
      overflow: "hidden",
      position: "relative"
    },
    edgeBanner: {
      flexDirection: "row",
      left: 0,
      overflow: "hidden",
      position: "absolute",
      right: 0,
      top: 0
    },
    edgeBannerHalf: {
      flex: 1,
      overflow: "hidden"
    },
    edgeBannerImage: {
      height: "240%",
      position: "absolute",
      top: "-28%",
      width: "240%"
    },
    edgeBannerImageLeft: {
      left: "-22%"
    },
    edgeBannerImageRight: {
      right: "-22%"
    },
    edgeBannerFallback: {
      alignItems: "center",
      backgroundColor: colors.border,
      height: "100%",
      justifyContent: "center",
      left: 0,
      top: 0,
      width: "100%"
    },
    edgeBannerFallbackText: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 18
    },
    edgeBannerShade: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.42)"
    },
    edgeBannerSeam: {
      alignSelf: "center",
      backgroundColor: "rgba(0,0,0,0.55)",
      bottom: 0,
      position: "absolute",
      top: 0,
      width: 1
    },
    edgeBannerFade: {
      ...StyleSheet.absoluteFill
    },
    edgeDuel: {
      alignItems: "flex-end",
      bottom: 0,
      flexDirection: "row",
      justifyContent: "center",
      left: 0,
      paddingHorizontal: spacing.sm + 2,
      position: "absolute",
      right: 0
    },
    edgeDuelGap: {
      width: spacing.xs
    },
    edgeDuelPoster: {
      position: "relative"
    },
    edgeDuelPosterLoser: {
      zIndex: 1
    },
    edgeDuelPosterWinner: {
      zIndex: 2
    },
    edgePosterImage: {
      backgroundColor: colors.border,
      borderRadius: POSTER_RADIUS
    },
    edgePosterFallback: {
      alignItems: "center",
      justifyContent: "center"
    },
    edgePosterFallbackText: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 14
    },
    edgeRankPill: {
      backgroundColor: "rgba(0,0,0,0.72)",
      bottom: 3,
      left: 3,
      paddingHorizontal: 4,
      paddingVertical: 1,
      position: "absolute"
    },
    edgeRankPillMuted: {
      backgroundColor: "rgba(0,0,0,0.72)",
      bottom: 3,
      left: 3,
      paddingHorizontal: 4,
      paddingVertical: 1,
      position: "absolute"
    },
    edgeRankPillText: {
      ...type.uiMedium,
      color: "#fff",
      fontSize: 10,
      fontVariant: ["tabular-nums"]
    },
    edgeRankPillTextMuted: {
      ...type.ui,
      color: "rgba(255,255,255,0.72)",
      fontSize: 10,
      fontVariant: ["tabular-nums"]
    },
    edgeCopy: {
      gap: spacing.xs,
      paddingTop: spacing.sm
    },
    edgeHeadline: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 14,
      lineHeight: 19
    },
    edgeMeta: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    featuredEmpty: {
      gap: spacing.sm
    },
    featuredEmptyLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    featuredBuildButton: {
      alignSelf: "flex-start",
      paddingVertical: spacing.xs
    },
    featuredBuildButtonText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 14
    },
    disagreementCard: {
      alignItems: "center",
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.md,
      paddingVertical: spacing.md
    },
    disagreementCopy: {
      flex: 1,
      gap: spacing.xs
    },
    disagreementTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15,
      lineHeight: 20
    },
    placementText: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      fontVariant: ["tabular-nums"]
    },
    trailCard: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      gap: spacing.sm,
      paddingVertical: spacing.md
    },
    trailHeader: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md
    },
    trailCopy: {
      flex: 1,
      gap: 2
    },
    trailTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15,
      lineHeight: 20
    },
    trailMeta: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    },
    trailLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    thumbWrap: {
      position: "relative"
    },
    thumb: {
      backgroundColor: colors.border,
      borderRadius: POSTER_RADIUS
    },
    thumbFallback: {
      alignItems: "center",
      justifyContent: "center"
    },
    thumbFallbackText: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 14
    },
    rankBadge: {
      backgroundColor: "rgba(0,0,0,0.72)",
      bottom: 3,
      left: 3,
      paddingHorizontal: 4,
      paddingVertical: 1,
      position: "absolute"
    },
    rankBadgeText: {
      ...type.uiMedium,
      color: "#fff",
      fontSize: 10,
      fontVariant: ["tabular-nums"]
    }
  });
}
