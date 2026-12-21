import { getTmdbTitle } from "./tmdb";
import { supabase } from "./supabase";
import { loadSplashQuotes, type SplashQuote } from "./splashQuotes";
import { rankingTitleMatchesQuote } from "./splashRankingStartup";
import type { MediaType, TmdbSearchResult, UserProfile } from "../types";

/** Curator numbers for one film (supabase/title-search.sql). Null when that SQL isn't run yet. */
export type TitleStats = {
  putOnCount: number;
  top10Count: number;
  ratingCount: number;
  curatorAvg: number | null;
  friends: { user: UserProfile; stars: number; isFavorite: boolean }[];
};

/** One short line per search result. */
export type TitleStatsLine = {
  putOnCount: number;
  top10Count: number;
  friendUsername: string | null;
  friendStars: number | null;
};

export type LobbyFilm = TmdbSearchResult & { count: number };

type TitleRef = { id: number; media_type: MediaType };

function key(item: { id?: number; tmdb_id?: number; media_type: MediaType }) {
  return `${item.media_type}:${item.tmdb_id ?? item.id}`;
}

function warn(name: string, message: string) {
  console.warn(`Title search: ${name} unavailable (${message}). Run supabase/title-search.sql.`);
}

export async function getTitleStats(item: TitleRef): Promise<TitleStats | null> {
  const { data, error } = await supabase.rpc("get_title_stats", {
    p_tmdb_id: item.id,
    p_media_type: item.media_type
  });
  if (error || !data) {
    if (error) {
      warn("get_title_stats", error.message);
    }
    return null;
  }

  const raw = data as {
    put_on_count?: number;
    top10_count?: number;
    rating_count?: number;
    curator_avg?: number | null;
    friends?: { user_id: string; username: string; avatar_url: string | null; stars: number; is_favorite: boolean }[];
  };

  return {
    putOnCount: Number(raw.put_on_count ?? 0),
    top10Count: Number(raw.top10_count ?? 0),
    ratingCount: Number(raw.rating_count ?? 0),
    curatorAvg: raw.curator_avg == null ? null : Number(raw.curator_avg),
    friends: (raw.friends ?? []).map((friend) => ({
      user: { id: friend.user_id, username: friend.username, avatar_url: friend.avatar_url } as UserProfile,
      stars: Number(friend.stars),
      isFavorite: Boolean(friend.is_favorite)
    }))
  };
}

export async function getTitleStatsLines(items: TitleRef[]): Promise<Map<string, TitleStatsLine>> {
  const lines = new Map<string, TitleStatsLine>();
  if (items.length === 0) {
    return lines;
  }

  const { data, error } = await supabase.rpc("get_title_stats_batch", {
    p_titles: items.map((item) => ({ tmdb_id: item.id, media_type: item.media_type }))
  });
  if (error) {
    warn("get_title_stats_batch", error.message);
    return lines;
  }

  for (const row of (data ?? []) as {
    tmdb_id: number;
    media_type: MediaType;
    put_on_count: number;
    top10_count: number;
    friend_username: string | null;
    friend_stars: number | null;
  }[]) {
    lines.set(key(row), {
      putOnCount: Number(row.put_on_count),
      top10Count: Number(row.top10_count),
      friendUsername: row.friend_username,
      friendStars: row.friend_stars == null ? null : Number(row.friend_stars)
    });
  }
  return lines;
}

export function titleStatsLineFor(lines: Map<string, TitleStatsLine>, item: TitleRef) {
  return lines.get(key(item)) ?? null;
}

/** "@maya ★4.5 · Put on 12 · In 4 top 10s", only the parts above zero. */
export function describeTitleStatsLine(line: TitleStatsLine | null) {
  if (!line) {
    return null;
  }
  const parts = [
    line.friendUsername && line.friendStars != null ? `@${line.friendUsername} ★${line.friendStars}` : null,
    line.putOnCount > 0 ? `Put on ${line.putOnCount}` : null,
    line.top10Count > 0 ? `In ${line.top10Count} top 10${line.top10Count === 1 ? "" : "s"}` : null
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

async function hydrateLobby(
  rows: { tmdb_id: number; media_type: MediaType; count: number }[]
): Promise<LobbyFilm[]> {
  const films = await Promise.all(
    rows.map(async (row) => {
      try {
        return { ...(await getTmdbTitle(row.tmdb_id, row.media_type)), count: row.count };
      } catch {
        return null;
      }
    })
  );
  return films.filter((film): film is LobbyFilm => film != null);
}

export async function getNowShowing(limit = 12): Promise<LobbyFilm[]> {
  const { data, error } = await supabase.rpc("get_now_showing", { p_limit: limit });
  if (error) {
    warn("get_now_showing", error.message);
    return [];
  }
  return hydrateLobby(
    ((data ?? []) as { tmdb_id: number; media_type: MediaType; put_on_count: number }[]).map((row) => ({
      tmdb_id: row.tmdb_id,
      media_type: row.media_type,
      count: Number(row.put_on_count)
    }))
  );
}

export async function getMostTop10(limit = 12): Promise<LobbyFilm[]> {
  const { data, error } = await supabase.rpc("get_most_top10", { p_limit: limit });
  if (error) {
    warn("get_most_top10", error.message);
    return [];
  }
  return hydrateLobby(
    ((data ?? []) as { tmdb_id: number; media_type: MediaType; top10_count: number }[]).map((row) => ({
      tmdb_id: row.tmdb_id,
      media_type: row.media_type,
      count: Number(row.top10_count)
    }))
  );
}

/** The splash line from this film, if it's one of the splash films. */
export async function getSplashLineForTitle(title: Pick<TmdbSearchResult, "title" | "year">): Promise<SplashQuote | null> {
  const quotes = await loadSplashQuotes();
  return quotes.find((quote) => rankingTitleMatchesQuote({ title: title.title, year: title.year }, quote)) ?? null;
}
