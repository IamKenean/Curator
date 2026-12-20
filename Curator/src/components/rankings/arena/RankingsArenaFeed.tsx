import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Image, Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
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
import { fonts, posterBaseUrl, posterHeight, spacing, type } from "../../../theme";
import type { TmdbSearchResult } from "../../../types";
import { UserAvatar } from "../../UserAvatar";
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
          resizeMode="cover"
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
        <Image source={{ uri }} style={[styles.edgePosterImage, isWinner && styles.edgePosterWinner, { width, height }]} />
      ) : (
        <View
          style={[
            styles.edgePosterImage,
            styles.edgePosterFallback,
            isWinner && styles.edgePosterWinner,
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

function RankedDisagreementPlaceholderCard({
  styles,
  mutedColor
}: {
  styles: ReturnType<typeof createStyles>;
  mutedColor: string;
}) {
  const thumbHeight = posterHeight(THUMB_WIDTH);

  return (
    <View style={[styles.disagreementCard, styles.arenaCardPlaceholder]}>
      <View
        style={[styles.thumb, styles.thumbFallback, styles.thumbPlaceholder, { width: THUMB_WIDTH, height: thumbHeight }]}
      >
        <Ionicons name="film-outline" size={18} color={mutedColor} />
      </View>
      <View style={styles.disagreementCopy}>
        <Text style={styles.disagreementTitlePlaceholder}>Same film, very different slots</Text>
        <View style={styles.placementRow}>
          <Text style={styles.placementTextPlaceholder}>@friend #2</Text>
          <Text style={styles.placementTextPlaceholder}>You #8</Text>
        </View>
      </View>
    </View>
  );
}

function TasteTrailPlaceholderCard({
  styles,
  mutedColor
}: {
  styles: ReturnType<typeof createStyles>;
  mutedColor: string;
}) {
  const thumbHeight = posterHeight(THUMB_WIDTH);

  return (
    <View style={[styles.trailCard, styles.arenaCardPlaceholder]}>
      <View style={styles.trailHeader}>
        <View
          style={[styles.thumb, styles.thumbFallback, styles.thumbPlaceholder, { width: THUMB_WIDTH, height: thumbHeight }]}
        >
          <Ionicons name="film-outline" size={18} color={mutedColor} />
        </View>
        <View style={styles.trailCopy}>
          <Text style={styles.trailTitlePlaceholder}>You ranked a favorite highly</Text>
          <Text style={styles.trailMetaPlaceholder}>Your all-time #3</Text>
        </View>
      </View>
      <Text style={styles.trailLabel}>It appears in</Text>
      <View style={styles.trailChipRow}>
        <View style={[styles.trailChip, styles.trailChipPlaceholder]}>
          <Text style={styles.trailChipTextPlaceholder}>Top 10 Sci-Fi · @friend</Text>
        </View>
        <View style={[styles.trailChip, styles.trailChipPlaceholder]}>
          <Text style={styles.trailChipTextPlaceholder}>Best of 2024</Text>
        </View>
      </View>
    </View>
  );
}

function EdgeOutPlaceholderCard({
  styles,
  mutedColor
}: {
  styles: ReturnType<typeof createStyles>;
  mutedColor: string;
}) {
  const winnerHeight = posterHeight(EDGE_WINNER_WIDTH);
  const loserHeight = posterHeight(EDGE_LOSER_WIDTH);
  const heroHeight = EDGE_BANNER_HEIGHT + winnerHeight - 18;

  return (
    <View style={[styles.edgeCard, styles.arenaCardPlaceholder, { width: EDGE_CARD_WIDTH }]}>
      <View style={[styles.edgeHero, { height: heroHeight }]}>
        <View style={[styles.edgeBanner, { height: EDGE_BANNER_HEIGHT }]}>
          <View style={[styles.edgeBannerHalf, styles.edgePlaceholderBannerHalf]} />
          <View style={[styles.edgeBannerHalf, styles.edgePlaceholderBannerHalf]} />
          <View style={styles.edgeBannerShade} />
          <View style={styles.edgeBannerSeam} />
        </View>

        <View style={styles.edgeDuel}>
          <View
            style={[
              styles.edgeDuelPoster,
              styles.edgeDuelPosterLoser,
              { width: EDGE_LOSER_WIDTH, height: loserHeight }
            ]}
          >
            <View style={[styles.edgePosterImage, styles.edgePosterPlaceholder, { width: EDGE_LOSER_WIDTH, height: loserHeight }]}>
              <Ionicons name="film-outline" size={16} color={mutedColor} />
            </View>
            <View style={styles.edgeRankPillMuted}>
              <Text style={styles.edgeRankPillTextMuted}>#4</Text>
            </View>
          </View>
          <View style={styles.edgeDuelGap} />
          <View
            style={[
              styles.edgeDuelPoster,
              styles.edgeDuelPosterWinner,
              { width: EDGE_WINNER_WIDTH, height: winnerHeight }
            ]}
          >
            <View
              style={[
                styles.edgePosterImage,
                styles.edgePosterPlaceholder,
                styles.edgePosterPlaceholderWinner,
                { width: EDGE_WINNER_WIDTH, height: winnerHeight }
              ]}
            >
              <Ionicons name="film-outline" size={20} color={mutedColor} />
            </View>
            <View style={styles.edgeRankPill}>
              <Text style={styles.edgeRankPillText}>#4</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.edgeCopy}>
        <Text numberOfLines={2} style={styles.edgeHeadlinePlaceholder}>
          When a friend edges out your pick at the same rank
        </Text>
        <Text numberOfLines={1} style={styles.edgeMetaPlaceholder}>
          Rank with friends to unlock
        </Text>
      </View>
    </View>
  );
}

function EdgeOutArenaCard({
  edge,
  styles,
  onPress,
  onOpenFilm
}: {
  edge: EdgeOutCard;
  styles: ReturnType<typeof createStyles>;
  onPress: () => void;
  onOpenFilm: (film: ArenaFilmRef) => void;
}) {
  const winnerHeight = posterHeight(EDGE_WINNER_WIDTH);
  const heroHeight = EDGE_BANNER_HEIGHT + winnerHeight - 18;

  return (
    <Pressable onPress={onPress} style={[styles.edgeCard, { width: EDGE_CARD_WIDTH }]}>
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
  tone = "active",
  children,
  styles
}: {
  title: string;
  subtitle?: string;
  tone?: "active" | "relaxed";
  children: ReactNode;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={[styles.section, tone === "relaxed" && styles.sectionRelaxed]}>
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
    <Pressable disabled={!onPress} onPress={onPress} style={[styles.thumbWrap, { width }]}>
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
    } catch (error) {
      console.warn("Rankings arena load failed:", (error as Error).message);
      setFeed(EMPTY_RANKINGS_ARENA_FEED);
      setBackendReady(false);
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
      Alert.alert("Added to your ranking", `${film.title} was added to your ${hotSeat.list_type_label} list.`);
      await load();
    } catch (error) {
      Alert.alert("Could not add pick", (error as Error).message);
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
        Alert.alert("Counter saved", `Your ${counterHotSeatTarget.list_type_label} counter ranking is saved.`);
        setCounterHotSeatTarget(null);
        await load();
      } catch (error) {
        Alert.alert("Could not save counter", (error as Error).message);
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
            </Pressable>
          ) : null}
        </View>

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
            {feed.tasteMatches.map((item) => (
              <TasteMatchArenaCard
                key={item.id}
                match={item}
                onPress={() => setSelectedMatch(item)}
              />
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
            {feed.rankWithFriends.map((prompt) => {
              const isBlind = prompt.mode === "blind_rank";
              const completed = promptResults[prompt.id];
              return (
            <View key={prompt.id} style={[styles.promptCard, { width: PROMPT_CARD_WIDTH }]}>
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
                <Pressable
                  onPress={() => setSelectedPromptResult(completed)}
                  style={[styles.promptButton, styles.promptCompareButton]}
                >
                  <Text style={styles.promptButtonText}>See the house</Text>
                </Pressable>
              ) : (
                <Pressable onPress={() => setRankSession(prompt)} style={styles.promptButton}>
                  <Text style={styles.promptButtonText}>{isBlind ? "Take a seat" : "Rank these"}</Text>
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
            {feed.edgesOut.map((edge) => (
              <EdgeOutArenaCard
                key={edge.id}
                edge={edge}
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
                <View style={styles.placementRow}>
                  {item.placements.map((placement) => (
                    <Text key={placement.friend.user_id} style={styles.placementText}>
                      @{placement.friend.username} #{placement.rank_position}
                    </Text>
                  ))}
                </View>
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
              <View style={styles.trailChipRow}>
                {trail.appears_in.map((entry) => (
                  <View key={entry.list_title} style={styles.trailChip}>
                    <Text style={styles.trailChipText}>
                      {entry.list_title}
                      {entry.owner ? ` · @${entry.owner.username}` : ""}
                    </Text>
                  </View>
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
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      gap: spacing.xs,
      padding: spacing.md
    },
    setupTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15
    },
    setupBody: {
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
      flexShrink: 0,
      paddingVertical: spacing.xs
    },
    topLinkText: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 12,
      letterSpacing: 0.4
    },
    featuredRankingsBlock: {
      gap: spacing.sm
    },
    featuredRankingsLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: "uppercase"
    },
    featuredRankingsList: {
      gap: 0
    },
    searchResultsBox: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      gap: spacing.sm,
      padding: spacing.md
    },
    searchResultsLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: "uppercase"
    },
    searchResultsList: {
      gap: spacing.sm
    },
    section: {
      gap: spacing.sm
    },
    sectionRelaxed: {
      opacity: 0.98
    },
    sectionHeader: {
      gap: 2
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
      gap: spacing.sm,
      paddingHorizontal: spacing.lg
    },
    promptCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      gap: spacing.sm,
      padding: spacing.md
    },
    promptKicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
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
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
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
      alignSelf: "flex-start",
      paddingVertical: spacing.xs
    },
    promptCompareButton: {},
    promptButtonText: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13
    },
    edgeCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      overflow: "hidden"
    },
    arenaCardPlaceholder: {
      opacity: 0.72
    },
    edgePlaceholderBannerHalf: {
      backgroundColor: colors.border
    },
    edgePosterPlaceholder: {
      alignItems: "center",
      borderColor: colors.border,
      borderWidth: 1,
      justifyContent: "center"
    },
    edgePosterPlaceholderWinner: {
      borderColor: colors.border,
      borderStyle: "dashed",
      borderWidth: StyleSheet.hairlineWidth
    },
    edgeHeadlinePlaceholder: {
      color: colors.muted,
      fontSize: 13,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 17
    },
    edgeMetaPlaceholder: {
      color: colors.muted,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      opacity: 0.85,
    },
    edgeHero: {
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
      color: colors.muted,
      fontSize: 18,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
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
      backgroundColor: colors.border
    },
    edgePosterWinner: {},
    edgePosterFallback: {
      alignItems: "center",
      justifyContent: "center"
    },
    edgePosterFallbackText: {
      color: colors.muted,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    edgeRankPill: {
      backgroundColor: colors.background,
      bottom: 4,
      left: 4,
      paddingHorizontal: 4,
      paddingVertical: 2,
      position: "absolute"
    },
    edgeRankPillMuted: {
      backgroundColor: colors.background,
      bottom: 4,
      left: 4,
      paddingHorizontal: 4,
      paddingVertical: 2,
      position: "absolute"
    },
    edgeRankPillText: {
      ...type.ui,
      color: colors.text,
      fontSize: 9
    },
    edgeRankPillTextMuted: {
      ...type.ui,
      color: colors.text,
      fontSize: 9
    },
    edgeCopy: {
      gap: 2,
      paddingBottom: spacing.sm,
      paddingHorizontal: spacing.sm,
      paddingTop: spacing.xs + 2
    },
    edgeHeadline: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13,
      lineHeight: 17
    },
    edgeMeta: {
      ...type.ui,
      color: colors.muted,
      fontSize: 10,
    },
    featuredEmpty: {
      gap: spacing.sm
    },
    featuredEmptyLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: "uppercase"
    },
    featuredBuildButton: {
      alignSelf: "flex-start",
      paddingVertical: spacing.xs
    },
    featuredBuildButtonText: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13
    },
    disagreementCard: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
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
      fontSize: 14,
      lineHeight: 19
    },
    disagreementTitlePlaceholder: {
      color: colors.muted,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 19
    },
    placementRow: {
      gap: 2
    },
    placementText: {
      color: colors.muted,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    placementTextPlaceholder: {
      color: colors.muted,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      opacity: 0.85
    },
    trailCard: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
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
    trailTitlePlaceholder: {
      color: colors.muted,
      fontSize: 15,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 20
    },
    trailMeta: {
      color: colors.muted,
      fontSize: 12
    },
    trailMetaPlaceholder: {
      color: colors.muted,
      fontSize: 12,
      opacity: 0.85
    },
    trailLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: "uppercase"
    },
    trailChipRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm
    },
    trailChip: {
      paddingVertical: 2
    },
    trailChipPlaceholder: {
      borderStyle: "dashed"
    },
    trailChipText: {
      ...type.ui,
      color: colors.text,
      fontSize: 12
    },
    trailChipTextPlaceholder: {
      color: colors.muted,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    thumbWrap: {
      position: "relative"
    },
    thumb: {
      backgroundColor: colors.border
    },
    thumbPlaceholder: {
      borderColor: colors.border,
      borderWidth: 1
    },
    thumbFallback: {
      alignItems: "center",
      justifyContent: "center"
    },
    thumbFallbackText: {
      color: colors.muted,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    rankBadge: {
      backgroundColor: colors.background,
      bottom: 4,
      left: 4,
      paddingHorizontal: 4,
      paddingVertical: 1,
      position: "absolute"
    },
    rankBadgeText: {
      ...type.ui,
      color: colors.text,
      fontSize: 9
    }
  });
}
