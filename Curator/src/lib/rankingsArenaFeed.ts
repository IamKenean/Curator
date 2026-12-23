import { buildRankingsArenaFeed } from "./rankingsArenaBuilder";
import { getDevFeaturedRanking } from "./featuredRankingDev";
import type {
  ArenaFilmRef,
  RankingPromptRow,
  RankingsArenaLoadResult,
  RawCustomListRow,
  RawRankingRow
} from "./rankingsArenaTypes";
import { EMPTY_RANKINGS_ARENA_FEED, parseRankingPromptMode } from "./rankingsArenaTypes";
import { getDailyFeaturedTop10, getPublishedRankings } from "./publishedRankings";
import { getTmdbTitle } from "./tmdb";
import { supabase } from "./supabase";
import type { MediaType } from "../types";

function isMissingRpc(error: { message?: string; code?: string }) {
  const message = (error.message ?? "").toLowerCase();
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    message.includes("could not find the function") ||
    message.includes("does not exist")
  );
}

function isMissingTable(error: { message?: string; code?: string }) {
  const message = (error.message ?? "").toLowerCase();
  return error.code === "42P01" || message.includes("does not exist");
}

async function hydrateArenaFilm(tmdbId: number, mediaType: MediaType): Promise<ArenaFilmRef | null> {
  // One failed TMDB lookup (rate limit, removed title) must not take down the whole feed.
  let tmdb: Awaited<ReturnType<typeof getTmdbTitle>> | null = null;
  try {
    tmdb = await getTmdbTitle(tmdbId, mediaType);
  } catch (error) {
    console.warn(`Rankings arena: skipped ${mediaType} ${tmdbId}:`, (error as Error).message);
    return null;
  }
  if (!tmdb) {
    return null;
  }

  return {
    tmdb_id: tmdb.id,
    media_type: tmdb.media_type,
    title: tmdb.title,
    poster_path: tmdb.poster_path,
    year: tmdb.year
  };
}

async function fetchRankings(userId: string): Promise<{ rows: RawRankingRow[]; ready: boolean }> {
  const { data, error } = await supabase.rpc("get_rankings_arena_rankings", { p_user_id: userId });
  if (error) {
    if (isMissingRpc(error)) {
      console.warn("Rankings arena setup:", error.message);
      return { rows: [], ready: false };
    }
    throw new Error(error.message);
  }

  return { rows: (data ?? []) as RawRankingRow[], ready: true };
}

async function fetchCustomLists(userId: string): Promise<{ rows: RawCustomListRow[]; ready: boolean }> {
  const { data, error } = await supabase.rpc("get_rankings_arena_custom_lists", { p_user_id: userId });
  if (error) {
    if (isMissingRpc(error)) {
      console.warn("Rankings arena setup:", error.message);
      return { rows: [], ready: false };
    }
    throw new Error(error.message);
  }

  return {
    rows: ((data ?? []) as RawCustomListRow[]).map((row) => ({
      ...row,
      entry_count: Number(row.entry_count)
    })),
    ready: true
  };
}

async function fetchPrompts(): Promise<{ rows: RankingPromptRow[]; ready: boolean }> {
  const { data, error } = await supabase
    .from("ranking_prompts")
    .select("id, title, subtitle, source, mode, films, is_featured, hook")
    .eq("active", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) {
    if (isMissingTable(error)) {
      console.warn("Rankings arena setup:", error.message);
      return { rows: [], ready: false };
    }
    throw new Error(error.message);
  }

  return {
    rows: (data ?? []).map((row) => ({
      id: String(row.id),
      title: String(row.title),
      subtitle: String(row.subtitle ?? ""),
      source: row.source as RankingPromptRow["source"],
      mode: parseRankingPromptMode(row.mode),
      films: Array.isArray(row.films) ? (row.films as RankingPromptRow["films"]) : [],
      is_featured: Boolean(row.is_featured),
      hook: row.hook as string | null | undefined
    })),
    ready: true
  };
}

export async function loadRankingsArenaFeed(userId: string): Promise<RankingsArenaLoadResult> {
  const [rankingsResult, customListsResult, promptsResult, devFeatured, publishedResult] = await Promise.all([
    fetchRankings(userId),
    fetchCustomLists(userId),
    fetchPrompts(),
    getDevFeaturedRanking(userId),
    getPublishedRankings()
  ]);

  const backendReady = rankingsResult.ready && customListsResult.ready && promptsResult.ready;

  if (!backendReady) {
    return { feed: EMPTY_RANKINGS_ARENA_FEED, backendReady: false, published: publishedResult };
  }

  const feed = await buildRankingsArenaFeed({
    userId,
    rankings: rankingsResult.rows,
    customLists: customListsResult.rows,
    prompts: promptsResult.rows,
    devFeatured,
    publishedFeatured: getDailyFeaturedTop10(publishedResult.rows),
    hydrateFilm: hydrateArenaFilm
  });

  return { feed, backendReady: true, published: publishedResult };
}

export type {
  RankingsArenaFeed,
  RankingsArenaLoadResult,
  TasteMatchCard,
  ArenaFilmRef,
  EdgeOutCard
} from "./rankingsArenaTypes";
