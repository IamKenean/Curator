import { pickDailyItems } from "./dailyFeatures";
import type { ArenaFilmRef, FeaturedRanking } from "./rankingsArenaTypes";
import type { RankingListType, UserRanking, UserRankingListMeta } from "../types";
import {
  isCustomRankingListType,
  rankingListLabel
} from "./rankingListTypes";
import { supabase } from "./supabase";

export type PublishedRankingFilm = ArenaFilmRef & {
  rank_position: number;
};

export type PublishedRanking = {
  id: string;
  user_id: string;
  username: string;
  avatar_url?: string | null;
  list_type: string;
  title: string;
  films: PublishedRankingFilm[];
  featured: boolean;
  featured_by_curator: boolean;
  curator_sort_order: number;
  published_at: string;
};

type PublishedRankingRow = {
  id: string;
  user_id: string;
  username: string;
  avatar_url: string | null;
  list_type: string;
  title: string;
  featured: boolean;
  featured_by_curator: boolean;
  curator_sort_order: number;
  published_at: string;
  films: unknown;
};

function isMissingRpc(error: { message?: string; code?: string }) {
  const message = (error.message ?? "").toLowerCase();
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    message.includes("could not find the function") ||
    message.includes("does not exist")
  );
}

function mapFilm(raw: unknown, index: number): PublishedRankingFilm | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const film = raw as Record<string, unknown>;
  const tmdbId = Number(film.tmdb_id);
  const mediaType = film.media_type;
  if (!Number.isFinite(tmdbId) || (mediaType !== "movie" && mediaType !== "tv")) {
    return null;
  }

  return {
    tmdb_id: tmdbId,
    media_type: mediaType,
    title: typeof film.title === "string" ? film.title : "Unknown title",
    poster_path: typeof film.poster_path === "string" ? film.poster_path : null,
    year: typeof film.year === "string" ? film.year : undefined,
    rank_position:
      typeof film.rank_position === "number" && Number.isFinite(film.rank_position)
        ? film.rank_position
        : index + 1
  };
}

function mapPublishedRow(row: PublishedRankingRow): PublishedRanking | null {
  const rawFilms = Array.isArray(row.films) ? row.films : [];
  const films = rawFilms
    .map((film, index) => mapFilm(film, index))
    .filter((film): film is PublishedRankingFilm => film != null)
    .sort((a, b) => a.rank_position - b.rank_position);

  if (films.length === 0) {
    return null;
  }

  return {
    id: row.id,
    user_id: row.user_id,
    username: row.username,
    avatar_url: row.avatar_url,
    list_type: row.list_type,
    title: row.title,
    films,
    featured: Boolean(row.featured),
    featured_by_curator: Boolean(row.featured_by_curator),
    curator_sort_order: Number(row.curator_sort_order ?? 0),
    published_at: row.published_at
  };
}

export function defaultPublishedRankingTitle(
  username: string,
  listType: RankingListType,
  customLists: Pick<UserRankingListMeta, "list_type" | "name">[] = []
): string {
  if (isCustomRankingListType(listType)) {
    const custom = customLists.find((list) => list.list_type === listType);
    return custom ? `${username}'s ${custom.name}` : `${username}'s Top 10`;
  }

  const label = rankingListLabel(listType, customLists);
  if (listType === "all-time") {
    return `${username}'s Top 10 of all time`;
  }

  return `${username}'s Top 10 ${label}`;
}

export function userRankingsToPublishedFilms(rankings: UserRanking[]): PublishedRankingFilm[] {
  return rankings
    .slice()
    .sort((a, b) => a.rank_position - b.rank_position)
    .map((row) => ({
      tmdb_id: row.tmdb_id,
      media_type: row.media_type,
      title: row.tmdb?.title ?? "Unknown title",
      poster_path: row.tmdb?.poster_path ?? null,
      year: row.tmdb?.year,
      rank_position: row.rank_position
    }));
}

export async function isPublishedRankingsBackendReady(): Promise<boolean> {
  const { error } = await supabase.rpc("get_published_rankings", { p_query: null });
  if (!error) {
    return true;
  }
  return !isMissingRpc(error);
}

export async function getPublishedRankings(query?: string): Promise<{
  rows: PublishedRanking[];
  ready: boolean;
}> {
  const { data, error } = await supabase.rpc("get_published_rankings", {
    p_query: query?.trim() ? query.trim() : null
  });

  if (error) {
    if (isMissingRpc(error)) {
      return { rows: [], ready: false };
    }
    throw new Error(error.message);
  }

  const rows = ((data ?? []) as PublishedRankingRow[])
    .map(mapPublishedRow)
    .filter((row): row is PublishedRanking => row != null);

  return { rows, ready: true };
}

export async function savePublishedRanking(input: {
  userId: string;
  username: string;
  listType: RankingListType;
  title: string;
  films: PublishedRankingFilm[];
  featured: boolean;
}): Promise<PublishedRanking> {
  const { data, error } = await supabase.rpc("publish_ranking", {
    p_list_type: input.listType,
    p_title: input.title.trim(),
    p_featured: input.featured,
    p_films: input.films
  });

  if (error) {
    if (isMissingRpc(error)) {
      throw new Error("Published rankings backend not ready. Run supabase/published-rankings.sql in Supabase SQL Editor.");
    }
    throw new Error(error.message);
  }

  const mapped = mapPublishedRow({
    ...(data as PublishedRankingRow),
    username: input.username,
    avatar_url: null,
    films: input.films
  });

  if (!mapped) {
    throw new Error("Could not publish ranking.");
  }

  const hydrated = await getPublishedRankings();
  const match = hydrated.rows.find((row) => row.id === mapped.id);
  return match ?? mapped;
}

export function searchPublishedRankings(rankings: PublishedRanking[], query: string): PublishedRanking[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return rankings;
  }

  return rankings.filter((ranking) => {
    if (ranking.title.toLowerCase().includes(needle)) {
      return true;
    }
    if (ranking.username.toLowerCase().includes(needle)) {
      return true;
    }
    return ranking.films.some((film) => film.title.toLowerCase().includes(needle));
  });
}

export function getFeaturedPublishedRankings(rankings: PublishedRanking[]): PublishedRanking[] {
  return rankings
    .filter((ranking) => ranking.featured || ranking.featured_by_curator)
    .sort((a, b) => {
      if (a.featured_by_curator !== b.featured_by_curator) {
        return a.featured_by_curator ? -1 : 1;
      }
      if (a.curator_sort_order !== b.curator_sort_order) {
        return a.curator_sort_order - b.curator_sort_order;
      }
      if (a.featured !== b.featured) {
        return a.featured ? -1 : 1;
      }
      return new Date(b.published_at).getTime() - new Date(a.published_at).getTime();
    });
}

function sortPublishedById(rankings: PublishedRanking[]): PublishedRanking[] {
  return rankings.slice().sort((left, right) => left.id.localeCompare(right.id));
}

export function getDailyFeaturedTop10(rankings: PublishedRanking[]): PublishedRanking | null {
  const allTime = rankings.filter((ranking) => ranking.list_type === "all-time" && ranking.films.length >= 3);
  const pool = allTime.length > 0 ? allTime : rankings.filter((ranking) => ranking.films.length >= 3);
  return pickDailyItems(sortPublishedById(pool), 1, "featured-top-10")[0] ?? null;
}

export function getDailyFeaturedRankings(
  rankings: PublishedRanking[],
  excludeId?: string | null
): PublishedRanking[] {
  const available = rankings.filter((ranking) => ranking.id !== excludeId);
  const curator = available.filter((ranking) => ranking.featured_by_curator);
  const pool = curator.length > 0 ? curator : available;
  return pickDailyItems(sortPublishedById(pool), 1, "featured-rankings");
}

export function publishedRankingToFeatured(ranking: PublishedRanking): FeaturedRanking {
  return {
    id: ranking.id,
    title: ranking.title,
    hook: "",
    owner: {
      user_id: ranking.user_id,
      username: ranking.username,
      avatar_url: ranking.avatar_url ?? null
    },
    films: ranking.films,
    entry_count: ranking.films.length
  };
}
