import type {
  ArenaFilmRef,
  ArenaFriendRef,
  ArenaRankedFilm,
  EdgeOutCard,
  FeaturedRanking,
  HotSeatCard,
  RankedDisagreement,
  RankingPromptRow,
  RankingsArenaFeed,
  RankWithFriendsPrompt,
  RawCustomListRow,
  RawRankingRow,
  TasteMatchCard,
  TasteMatchSharedFilm,
  TasteTrail
} from "./rankingsArenaTypes";
import type { DevFeaturedRankingDraft } from "./featuredRankingDev";
import type { PublishedRanking } from "./publishedRankings";
import { publishedRankingToFeatured } from "./publishedRankings";
import type { RankingListType, MediaType } from "../types";
import { isCustomRankingListType, rankingListLabel } from "./rankingListTypes";

const ALL_TIME = "all-time";
const MIN_DISAGREEMENT_GAP = 5;

function filmKey(tmdbId: number, mediaType: string) {
  return `${mediaType}-${tmdbId}`;
}

type HydrateFilm = (tmdbId: number, mediaType: MediaType) => Promise<ArenaFilmRef | null>;

/** Looks up every film at once and keeps the found ones in their original order. */
async function hydrateAll(refs: { tmdb_id: number; media_type: string }[], hydrateFilm: HydrateFilm) {
  const films = await Promise.all(refs.map((ref) => hydrateFilm(ref.tmdb_id, ref.media_type as MediaType)));
  return films.filter((film): film is ArenaFilmRef => film !== null);
}

async function hydrateRanked(rows: RawRankingRow[], hydrateFilm: HydrateFilm): Promise<ArenaRankedFilm[]> {
  const films = await Promise.all(rows.map((row) => hydrateFilm(row.tmdb_id, row.media_type as MediaType)));
  return rows.flatMap((row, index) => {
    const film = films[index];
    return film ? [{ ...film, rank_position: row.rank_position }] : [];
  });
}

function friendRef(row: RawRankingRow): ArenaFriendRef {
  return {
    user_id: row.user_id,
    username: row.username,
    avatar_url: row.avatar_url
  };
}

function toRankedFilms(films: ArenaFilmRef[]): ArenaRankedFilm[] {
  return films.map((film, index) => ({
    ...film,
    rank_position: index + 1
  }));
}

export function buildRankingsArenaFeed(input: {
  userId: string;
  rankings: RawRankingRow[];
  customLists: RawCustomListRow[];
  prompts: RankingPromptRow[];
  devFeatured: DevFeaturedRankingDraft | null;
  publishedFeatured: PublishedRanking | null;
  hydrateFilm: (tmdbId: number, mediaType: MediaType) => Promise<ArenaFilmRef | null>;
}): Promise<RankingsArenaFeed> {
  return buildAsync(input);
}

async function buildAsync(input: {
  userId: string;
  rankings: RawRankingRow[];
  customLists: RawCustomListRow[];
  prompts: RankingPromptRow[];
  devFeatured: DevFeaturedRankingDraft | null;
  publishedFeatured: PublishedRanking | null;
  hydrateFilm: (tmdbId: number, mediaType: MediaType) => Promise<ArenaFilmRef | null>;
}): Promise<RankingsArenaFeed> {
  const myRows = input.rankings.filter((row) => row.user_id === input.userId);
  const myAllTime = myRows.filter((row) => row.list_type === ALL_TIME);
  const friendIds = [...new Set(input.rankings.map((row) => row.user_id).filter((id) => id !== input.userId))];
  const myProfile = myRows[0];

  // Every section is independent, so build them side by side instead of one after another.
  const [tasteMatches, rankWithFriends, edgesOut, featuredRanking, hotSeat, rankedDisagreements, tasteTrails] =
    await Promise.all([
      buildTasteMatches(input.userId, myAllTime, input.rankings, input.hydrateFilm),
      buildPrompts(input.prompts, input.hydrateFilm),
      buildEdgesOut(myAllTime, input.rankings, friendIds, input.hydrateFilm),
      buildFeaturedRanking({
        userId: input.userId,
        username: myProfile?.username ?? "you",
        avatar_url: myProfile?.avatar_url ?? null,
        customLists: input.customLists,
        rankings: input.rankings,
        prompts: input.prompts,
        devFeatured: input.devFeatured,
        publishedFeatured: input.publishedFeatured,
        hydrateFilm: input.hydrateFilm
      }),
      buildHotSeat(input.rankings, friendIds, input.hydrateFilm),
      buildDisagreements(myAllTime, input.rankings, friendIds, input.hydrateFilm),
      buildTasteTrails(myAllTime, input.rankings, input.customLists, input.hydrateFilm)
    ]);

  return {
    tasteMatches,
    rankWithFriends,
    edgesOut,
    featuredRanking,
    hotSeat,
    rankedDisagreements,
    tasteTrails
  };
}

async function buildTasteMatches(
  userId: string,
  myAllTime: RawRankingRow[],
  allRows: RawRankingRow[],
  hydrateFilm: (tmdbId: number, mediaType: MediaType) => Promise<ArenaFilmRef | null>
): Promise<TasteMatchCard[]> {
  const myMap = new Map(myAllTime.map((row) => [filmKey(row.tmdb_id, row.media_type), row.rank_position]));
  const friendIds = [...new Set(allRows.map((row) => row.user_id).filter((id) => id !== userId))];
  const built = await Promise.all(
    friendIds.map(async (friendId): Promise<TasteMatchCard | null> => {
      const friendRows = allRows.filter((row) => row.user_id === friendId && row.list_type === ALL_TIME);
      if (friendRows.length === 0) {
        return null;
      }

      const sharedKeys = friendRows.map((row) => filmKey(row.tmdb_id, row.media_type)).filter((key) => myMap.has(key));

      if (sharedKeys.length < 2) {
        return null;
      }

      let diffSum = 0;
      let maxDiff = 0;
      let maxDiffKey = sharedKeys[0];
      for (const key of sharedKeys) {
        const friendRow = friendRows.find((row) => filmKey(row.tmdb_id, row.media_type) === key)!;
        const diff = Math.abs(myMap.get(key)! - friendRow.rank_position);
        diffSum += diff;
        if (diff > maxDiff) {
          maxDiff = diff;
          maxDiffKey = key;
        }
      }

      const matchPercent = Math.max(0, Math.round(100 - (diffSum / sharedKeys.length / 9) * 100));
      const friend = friendRef(friendRows[0]);
      const sharedHydrated: TasteMatchSharedFilm[] = [];

      const sharedRows = sharedKeys.slice(0, 4).map((key) => ({
        key,
        friendRow: friendRows.find((row) => filmKey(row.tmdb_id, row.media_type) === key)!
      }));
      const sharedFilms = await Promise.all(
        sharedRows.map(({ friendRow }) => hydrateFilm(friendRow.tmdb_id, friendRow.media_type as MediaType))
      );
      for (const [index, { key, friendRow }] of sharedRows.entries()) {
        const film = sharedFilms[index];
        if (film) {
          sharedHydrated.push({
            ...film,
            rank_position: myMap.get(key)!,
            friend_rank: friendRow.rank_position
          });
        }
      }

      const disagreeRow = friendRows.find((row) => filmKey(row.tmdb_id, row.media_type) === maxDiffKey);
      const disagreeFilm = disagreeRow
        ? await hydrateFilm(disagreeRow.tmdb_id, disagreeRow.media_type as MediaType)
        : null;

      return {
        id: `tm-${friendId}`,
        kind: matchPercent >= 70 ? "percent" : "overlap-count",
        headline:
          matchPercent >= 70
            ? `${capitalize(friend.username)}: ${matchPercent}% ranking match`
            : `${capitalize(friend.username)} shares ${sharedKeys.length} of your Top 10`,
        friend,
        match_percent: matchPercent,
        detail: {
          friend,
          match_percent: matchPercent,
          shared: sharedHydrated,
          biggest_disagreement:
            disagreeFilm && disagreeRow && maxDiff >= 3
              ? {
                  title: disagreeFilm.title,
                  your_rank: myMap.get(maxDiffKey)!,
                  their_rank: disagreeRow.rank_position
                }
              : undefined
        }
      };
    })
  );
  const cards = built.filter((card): card is TasteMatchCard => card !== null);

  return cards.sort((a, b) => (b.match_percent ?? 0) - (a.match_percent ?? 0)).slice(0, 6);
}

async function buildPrompts(
  prompts: RankingPromptRow[],
  hydrateFilm: (tmdbId: number, mediaType: MediaType) => Promise<ArenaFilmRef | null>
): Promise<RankWithFriendsPrompt[]> {
  const results: RankWithFriendsPrompt[] = [];

  const promptSlice = prompts.slice(0, 8);
  const promptFilms = await Promise.all(promptSlice.map((prompt) => hydrateAll(prompt.films.slice(0, 5), hydrateFilm)));

  for (const [index, prompt] of promptSlice.entries()) {
    const films = promptFilms[index];

    if (films.length < 2) {
      continue;
    }

    results.push({
      id: prompt.id,
      title: prompt.title,
      subtitle: prompt.subtitle,
      source: prompt.source,
      mode: prompt.mode,
      films
    });
  }

  if (!results.some((prompt) => prompt.mode === "blind_rank")) {
    const fallbackRefs: { tmdb_id: number; media_type: MediaType }[] = [
      { tmdb_id: 438631, media_type: "movie" },
      { tmdb_id: 329865, media_type: "movie" },
      { tmdb_id: 264660, media_type: "movie" },
      { tmdb_id: 300668, media_type: "movie" },
      { tmdb_id: 157336, media_type: "movie" }
    ];
    const films = await hydrateAll(fallbackRefs, hydrateFilm);

    if (films.length >= 2) {
      results.push({
        id: "fallback-blind-rank-sci-fi",
        title: "Blind rank: sci-fi gut check",
        subtitle: "No overthinking. Place each film as it appears.",
        source: "app",
        mode: "blind_rank",
        films
      });
    }
  }

  return results;
}

async function buildEdgesOut(
  myAllTime: RawRankingRow[],
  allRows: RawRankingRow[],
  friendIds: string[],
  hydrateFilm: (tmdbId: number, mediaType: MediaType) => Promise<ArenaFilmRef | null>
): Promise<EdgeOutCard[]> {
  const cards: EdgeOutCard[] = [];
  const myByRank = new Map(myAllTime.map((row) => [row.rank_position, row]));
  const candidates: {
    friendId: string;
    friendRows: RawRankingRow[];
    rank: number;
    sharedKey: string;
    myRow: RawRankingRow;
    friendAtRank: RawRankingRow;
  }[] = [];

  for (const friendId of friendIds) {
    const friendRows = allRows.filter((row) => row.user_id === friendId && row.list_type === ALL_TIME);
    const friendByRank = new Map(friendRows.map((row) => [row.rank_position, row]));

    for (let rank = 1; rank <= 10; rank += 1) {
      const myRow = myByRank.get(rank);
      const friendAtRank = friendByRank.get(rank);
      if (!myRow || !friendAtRank) {
        continue;
      }

      const sharedKey = filmKey(myRow.tmdb_id, myRow.media_type);
      const friendPickKey = filmKey(friendAtRank.tmdb_id, friendAtRank.media_type);
      if (sharedKey === friendPickKey) {
        continue;
      }

      const friendAtRankAbove = friendByRank.get(rank - 1);
      const friendAtRankBelow = friendByRank.get(rank + 1);
      const sharedOneSlotAway =
        (friendAtRankAbove && filmKey(friendAtRankAbove.tmdb_id, friendAtRankAbove.media_type) === sharedKey) ||
        (friendAtRankBelow && filmKey(friendAtRankBelow.tmdb_id, friendAtRankBelow.media_type) === sharedKey);

      if (!sharedOneSlotAway) {
        continue;
      }

      candidates.push({
        friendId,
        friendRows,
        rank,
        sharedKey,
        myRow,
        friendAtRank
      });
    }
  }

  const hydrated = await Promise.all(
    candidates.map(({ myRow, friendAtRank }) =>
      Promise.all([
        hydrateFilm(myRow.tmdb_id, myRow.media_type as MediaType),
        hydrateFilm(friendAtRank.tmdb_id, friendAtRank.media_type as MediaType)
      ])
    )
  );

  for (const [index, { friendId, friendRows, rank, sharedKey }] of candidates.entries()) {
    const [sharedFilm, winningFilm] = hydrated[index];
    if (!sharedFilm || !winningFilm) {
      continue;
    }

    cards.push({
      id: `eo-${friendId}-${rank}-${sharedKey}`,
      headline: `${winningFilm.title} edges out ${sharedFilm.title}`,
      winning_title: winningFilm.title,
      losing_title: sharedFilm.title,
      winning_film: winningFilm,
      losing_film: sharedFilm,
      friend: friendRef(friendRows[0]),
      your_rank: rank,
      their_rank: rank,
      list_label: "all-time Top 10"
    });
  }

  return cards.slice(0, 8);
}

async function buildFeaturedRanking(input: {
  userId: string;
  username: string;
  avatar_url: string | null;
  customLists: RawCustomListRow[];
  rankings: RawRankingRow[];
  prompts: RankingPromptRow[];
  devFeatured: DevFeaturedRankingDraft | null;
  publishedFeatured: PublishedRanking | null;
  hydrateFilm: (tmdbId: number, mediaType: MediaType) => Promise<ArenaFilmRef | null>;
}): Promise<FeaturedRanking | null> {
  const devDraft = input.devFeatured;
  if (devDraft?.title.trim() && devDraft.films.length > 0) {
    const films = toRankedFilms(devDraft.films);
    return {
      id: "dev-featured",
      title: devDraft.title.trim(),
      hook: devDraft.hook.trim() || "A ranking with a point of view — not just ten favorites.",
      owner: {
        user_id: input.userId,
        username: input.username,
        avatar_url: input.avatar_url
      },
      films,
      entry_count: films.length
    };
  }

  const featuredPrompt = input.prompts.find((prompt) => prompt.is_featured);
  if (featuredPrompt) {
    const hydrated = await hydrateAll(featuredPrompt.films.slice(0, 10), input.hydrateFilm);

    if (hydrated.length > 0) {
      const films = toRankedFilms(hydrated);
      return {
        id: featuredPrompt.id,
        title: featuredPrompt.title,
        hook: featuredPrompt.hook?.trim() || featuredPrompt.subtitle,
        owner: {
          user_id: "curator",
          username: "Curator",
          avatar_url: null
        },
        films,
        entry_count: films.length
      };
    }
  }

  if (input.publishedFeatured) {
    return publishedRankingToFeatured(input.publishedFeatured);
  }

  const candidates = input.customLists
    .filter((list) => list.entry_count >= 3 && list.name.length > 12)
    .sort((a, b) => Number(b.entry_count) - Number(a.entry_count));

  const pick = candidates[0];
  if (!pick) {
    return null;
  }

  const rows = input.rankings
    .filter((row) => row.user_id === pick.user_id && row.list_type === pick.list_type)
    .sort((a, b) => a.rank_position - b.rank_position)
    .slice(0, 10);

  const films = await hydrateRanked(rows, input.hydrateFilm);

  if (films.length === 0) {
    return null;
  }

  return {
    id: pick.id,
    title: pick.name,
    hook: "A ranking with a point of view — not just ten favorites.",
    owner: {
      user_id: pick.user_id,
      username: pick.username,
      avatar_url: pick.avatar_url
    },
    films,
    entry_count: Number(pick.entry_count)
  };
}

async function buildHotSeat(
  rankings: RawRankingRow[],
  friendIds: string[],
  hydrateFilm: (tmdbId: number, mediaType: MediaType) => Promise<ArenaFilmRef | null>
): Promise<HotSeatCard | null> {
  let best: { friendId: string; listType: string; count: number } | null = null;

  for (const friendId of friendIds) {
    const genreRows = rankings.filter(
      (row) => row.user_id === friendId && row.list_type !== ALL_TIME && !isCustomRankingListType(row.list_type)
    );
    const byList = new Map<string, RawRankingRow[]>();
    for (const row of genreRows) {
      const bucket = byList.get(row.list_type) ?? [];
      bucket.push(row);
      byList.set(row.list_type, bucket);
    }

    for (const [listType, rows] of byList) {
      if (rows.length >= 3 && (!best || rows.length > best.count)) {
        best = { friendId, listType, count: rows.length };
      }
    }
  }

  if (!best) {
    return null;
  }

  const rows = rankings
    .filter((row) => row.user_id === best!.friendId && row.list_type === best!.listType)
    .sort((a, b) => a.rank_position - b.rank_position)
    .slice(0, 5);

  const preview = await hydrateRanked(rows, hydrateFilm);

  if (preview.length === 0) {
    return null;
  }

  const friend = friendRef(rows[0]);
  const listLabel = rankingListLabel(best.listType as RankingListType);

  return {
    id: `hs-${best.friendId}-${best.listType}`,
    friend,
    list_title: `Top 10 ${listLabel}`,
    list_type: best.listType,
    list_type_label: listLabel,
    preview
  };
}

async function buildDisagreements(
  myAllTime: RawRankingRow[],
  allRows: RawRankingRow[],
  friendIds: string[],
  hydrateFilm: (tmdbId: number, mediaType: MediaType) => Promise<ArenaFilmRef | null>
): Promise<RankedDisagreement[]> {
  const byFilm = new Map<string, { friend: ArenaFriendRef; rank_position: number }[]>();

  for (const row of [
    ...myAllTime,
    ...allRows.filter((r) => friendIds.includes(r.user_id) && r.list_type === ALL_TIME)
  ]) {
    const key = filmKey(row.tmdb_id, row.media_type);
    const placements = byFilm.get(key) ?? [];
    placements.push({
      friend: friendRef(row),
      rank_position: row.rank_position
    });
    byFilm.set(key, placements);
  }

  const cards: RankedDisagreement[] = [];
  const contested = [...byFilm].filter(([, placements]) => {
    const ranks = placements.map((p) => p.rank_position);
    return placements.length >= 2 && Math.max(...ranks) - Math.min(...ranks) >= MIN_DISAGREEMENT_GAP;
  });
  const contestedFilms = await Promise.all(
    contested.map(([key]) => {
      // filmKey is "<mediaType>-<tmdbId>".
      const [mediaType, tmdbId] = key.split("-");
      return hydrateFilm(Number(tmdbId), mediaType as MediaType);
    })
  );

  for (const [index, [key, placements]] of contested.entries()) {
    const film = contestedFilms[index];
    if (!film) {
      continue;
    }

    const sorted = placements.slice().sort((a, b) => a.rank_position - b.rank_position);
    const low = sorted[0];
    const high = sorted[sorted.length - 1];
    cards.push({
      id: `rd-${key}`,
      title: `${film.title} is @${high.friend.username}'s #${high.rank_position} and @${low.friend.username}'s #${low.rank_position}`,
      film,
      placements: sorted
    });
  }

  return cards.slice(0, 6);
}

async function buildTasteTrails(
  myAllTime: RawRankingRow[],
  allRows: RawRankingRow[],
  customLists: RawCustomListRow[],
  hydrateFilm: (tmdbId: number, mediaType: MediaType) => Promise<ArenaFilmRef | null>
): Promise<TasteTrail[]> {
  const anchors = myAllTime.filter((row) => row.rank_position <= 5).slice(0, 2);
  const listNameByType = new Map(customLists.map((list) => [list.list_type, list]));
  const trails: TasteTrail[] = [];

  const anchorFilms = await Promise.all(
    anchors.map((anchor) => hydrateFilm(anchor.tmdb_id, anchor.media_type as MediaType))
  );

  for (const [index, anchor] of anchors.entries()) {
    const film = anchorFilms[index];
    if (!film) {
      continue;
    }

    const appears_in: TasteTrail["appears_in"] = [];
    const seen = new Set<string>();

    for (const row of allRows) {
      if (row.tmdb_id !== anchor.tmdb_id || row.media_type !== anchor.media_type) {
        continue;
      }
      if (!isCustomRankingListType(row.list_type)) {
        continue;
      }
      const meta = listNameByType.get(row.list_type);
      if (!meta || seen.has(meta.name)) {
        continue;
      }
      seen.add(meta.name);
      appears_in.push({
        list_title: meta.name,
        owner: {
          user_id: meta.user_id,
          username: meta.username,
          avatar_url: meta.avatar_url
        }
      });
    }

    if (appears_in.length === 0) {
      continue;
    }

    trails.push({
      id: `tt-${filmKey(anchor.tmdb_id, anchor.media_type)}`,
      anchor_film: film,
      your_rank: anchor.rank_position,
      appears_in: appears_in.slice(0, 6)
    });
  }

  return trails;
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
