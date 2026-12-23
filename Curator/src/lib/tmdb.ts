import AsyncStorage from "@react-native-async-storage/async-storage";
import { env } from "./env";
import { backdropBaseUrl, posterBaseUrl } from "../theme";
import type { MediaType, TmdbSearchResult, TmdbTitleDetail } from "../types";

const baseUrl = "https://api.themoviedb.org/3";

type RawTmdbResult = {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path: string | null;
  backdrop_path?: string | null;
  overview?: string | null;
  tagline?: string | null;
  runtime?: number | null;
  episode_run_time?: number[];
  vote_average?: number | null;
};

type RawCredits = {
  crew?: { job: string; name: string }[];
  cast?: { name: string; order?: number }[];
};

type RawVideos = {
  results?: { site: string; type: string; key: string }[];
};

type RawGenre = {
  name: string;
};

type RawReleaseCountry = {
  iso_3166_1: string;
  release_dates?: {
    certification?: string;
    release_date?: string;
    type?: number;
  }[];
};

type RawContentRating = {
  iso_3166_1: string;
  rating?: string;
};

type RawDetailResponse = RawTmdbResult & {
  genres?: RawGenre[];
  credits?: RawCredits;
  videos?: RawVideos;
  created_by?: { name: string }[];
  release_dates?: { results?: RawReleaseCountry[] };
  content_ratings?: { results?: RawContentRating[] };
};

function normalizeResult(item: RawTmdbResult): TmdbSearchResult | null {
  if (item.media_type !== "movie" && item.media_type !== "tv") {
    return null;
  }

  const title = item.media_type === "movie" ? item.title : item.name;
  const date = item.media_type === "movie" ? item.release_date : item.first_air_date;

  if (!title) {
    return null;
  }

  return {
    id: item.id,
    media_type: item.media_type as MediaType,
    title,
    year: date ? date.slice(0, 4) : "Unknown",
    poster_path: item.poster_path,
    overview: item.overview ?? null
  };
}

async function tmdbFetch<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  if (!env.tmdbApiKey) {
    throw new Error("Missing TMDB_API_KEY");
  }

  const url = new URL(`${baseUrl}${path}`);
  url.searchParams.set("api_key", env.tmdbApiKey);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));

  let response = await fetch(url.toString());
  if (response.status === 429) {
    // Screens load films in parallel; back off once if TMDB rate-limits a burst.
    const waitSeconds = Number(response.headers.get("Retry-After")) || 1;
    await new Promise((resolve) => setTimeout(resolve, Math.min(waitSeconds, 5) * 1000));
    response = await fetch(url.toString());
  }
  if (!response.ok) {
    throw new Error(`TMDB request failed: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export async function searchTmdb(query: string): Promise<TmdbSearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return [];
  }

  const data = await tmdbFetch<{ results: RawTmdbResult[] }>("/search/multi", {
    query: trimmed,
    include_adult: "false"
  });

  return data.results.map(normalizeResult).filter((item): item is TmdbSearchResult => Boolean(item)).slice(0, 20);
}

// Holds the pending request too, so two callers asking for the same film share one fetch.
const titleCache = new Map<string, Promise<TmdbSearchResult>>();

/** A map kept across launches, oldest dropped past `max`, so a cold start doesn't refetch every film. */
function savedMap<T>(storageKey: string, max: number) {
  let saved: Promise<Record<string, T>> | null = null;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;

  function read() {
    saved ??= AsyncStorage.getItem(storageKey)
      .then((raw) => (raw ? (JSON.parse(raw) as Record<string, T>) : {}))
      .catch(() => ({}));
    return saved;
  }

  function put(key: string, item: T) {
    void read().then((entries) => {
      delete entries[key];
      entries[key] = item;
      const keys = Object.keys(entries);
      for (const old of keys.slice(0, Math.max(0, keys.length - max))) {
        delete entries[old];
      }
      if (saveTimer) {
        clearTimeout(saveTimer);
      }
      // One write after a burst of fetches, not one per title.
      saveTimer = setTimeout(() => {
        void AsyncStorage.setItem(storageKey, JSON.stringify(entries)).catch(() => undefined);
      }, 1500);
    });
  }

  return { read, put };
}

const savedTitles = savedMap<TmdbSearchResult>("curator.tmdb.titles.v1", 600);
const DETAIL_MAX_AGE_MS = 7 * 86_400_000;
const savedDetails = savedMap<{ at: number; detail: TmdbTitleDetail }>("curator.tmdb.details.v1", 80);

export function getTmdbTitle(tmdbId: number, mediaType: MediaType): Promise<TmdbSearchResult> {
  const cacheKey = `${mediaType}-${tmdbId}`;
  const cached = titleCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const request = savedTitles.read().then(
    (saved) =>
      saved[cacheKey] ??
      fetchTmdbTitle(tmdbId, mediaType).then((item) => {
        savedTitles.put(cacheKey, item);
        return item;
      })
  );
  titleCache.set(cacheKey, request);
  request.catch(() => titleCache.delete(cacheKey));
  return request;
}

async function fetchTmdbTitle(tmdbId: number, mediaType: MediaType): Promise<TmdbSearchResult> {
  const item = await tmdbFetch<RawTmdbResult>(`/${mediaType}/${tmdbId}`);
  const title =
    normalizeResult({ ...item, media_type: mediaType }) ?? {
      id: tmdbId,
      media_type: mediaType,
      title: "Unknown title",
      year: "Unknown",
      poster_path: null,
      overview: null
    };

  return title;
}

function directorFromDetail(item: RawDetailResponse, mediaType: MediaType): string | null {
  const crewDirector = item.credits?.crew?.find((person) => person.job === "Director")?.name;
  if (crewDirector) {
    return crewDirector;
  }

  if (mediaType === "tv") {
    return item.created_by?.[0]?.name ?? null;
  }

  return null;
}

function starringFromDetail(item: RawDetailResponse): string[] {
  return [...(item.credits?.cast ?? [])]
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
    .map((person) => person.name)
    .filter(Boolean)
    .slice(0, 3);
}

function runtimeFromDetail(item: RawDetailResponse, mediaType: MediaType): number | null {
  if (mediaType === "movie") {
    return item.runtime ?? null;
  }

  const episodeRuntime = item.episode_run_time?.find((value) => value > 0);
  return episodeRuntime ?? null;
}

function trailerKeyFromDetail(item: RawDetailResponse): string | null {
  const trailer = item.videos?.results?.find(
    (video) => video.site === "YouTube" && (video.type === "Trailer" || video.type === "Teaser")
  );
  return trailer?.key ?? null;
}

function usRelease(item: RawDetailResponse) {
  const us = item.release_dates?.results?.find((country) => country.iso_3166_1 === "US");
  const dated = [...(us?.release_dates ?? [])].sort((a, b) => (a.type === 3 ? -1 : b.type === 3 ? 1 : 0));
  return dated.find((entry) => entry.certification || entry.release_date) ?? dated[0] ?? null;
}

function certificationFromDetail(item: RawDetailResponse, mediaType: MediaType): string | null {
  if (mediaType === "tv") {
    const rating = item.content_ratings?.results?.find((entry) => entry.iso_3166_1 === "US")?.rating?.trim();
    return rating || null;
  }

  const certification = usRelease(item)?.certification?.trim();
  return certification || null;
}

function releaseDateFromDetail(item: RawDetailResponse, mediaType: MediaType): string | null {
  const usDate = usRelease(item)?.release_date?.slice(0, 10);
  if (usDate) {
    return usDate;
  }

  const fallback = mediaType === "movie" ? item.release_date : item.first_air_date;
  return fallback?.slice(0, 10) || null;
}

function genresFromDetail(item: RawDetailResponse): string[] {
  return (item.genres ?? []).map((genre) => genre.name).filter(Boolean).slice(0, 3);
}

type RawTmdbImage = {
  file_path: string;
  iso_639_1?: string | null;
};

const backdropListCache = new Map<string, string[]>();
const backdropStillCache = new Map<string, string | null>();

async function fetchTmdbBackdropPaths(tmdbId: number, mediaType: MediaType): Promise<string[]> {
  const cacheKey = `${mediaType}-${tmdbId}`;
  if (backdropListCache.has(cacheKey)) {
    return backdropListCache.get(cacheKey) ?? [];
  }

  const data = await tmdbFetch<{ backdrops?: RawTmdbImage[] }>(`/${mediaType}/${tmdbId}/images`, {
    include_image_language: "en,null"
  });
  const paths = [...new Set((data.backdrops ?? []).map((item) => item.file_path).filter(Boolean))];
  backdropListCache.set(cacheKey, paths);
  return paths;
}

export async function listTmdbBackdrops(tmdbId: number, mediaType: MediaType): Promise<string[]> {
  try {
    return await fetchTmdbBackdropPaths(tmdbId, mediaType);
  } catch {
    return [];
  }
}

const primaryBackdropCache = new Map<string, string | null>();

export async function getTmdbPrimaryBackdrop(tmdbId: number, mediaType: MediaType): Promise<string | null> {
  const cacheKey = `${mediaType}-${tmdbId}`;
  if (primaryBackdropCache.has(cacheKey)) {
    return primaryBackdropCache.get(cacheKey) ?? null;
  }

  try {
    const item = await tmdbFetch<RawTmdbResult>(`/${mediaType}/${tmdbId}`);
    const path = item.backdrop_path ?? null;
    primaryBackdropCache.set(cacheKey, path);
    return path;
  } catch {
    primaryBackdropCache.set(cacheKey, null);
    return null;
  }
}

export async function getTmdbBackdropStill(tmdbId: number, mediaType: MediaType): Promise<string | null> {
  const cacheKey = `${mediaType}-${tmdbId}`;
  if (backdropStillCache.has(cacheKey)) {
    return backdropStillCache.get(cacheKey) ?? null;
  }

  try {
    const backdrops = await fetchTmdbBackdropPaths(tmdbId, mediaType);
    const path = backdrops[1] ?? backdrops[0] ?? null;
    backdropStillCache.set(cacheKey, path);
    return path;
  } catch {
    backdropStillCache.set(cacheKey, null);
    return null;
  }
}

const titleDetailCache = new Map<string, Promise<TmdbTitleDetail>>();

export function getTmdbTitleDetail(tmdbId: number, mediaType: MediaType): Promise<TmdbTitleDetail> {
  const cacheKey = `${mediaType}-${tmdbId}`;
  const cached = titleDetailCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const request = savedDetails.read().then((saved) => {
    const entry = saved[cacheKey];
    if (entry && Date.now() - entry.at < DETAIL_MAX_AGE_MS) {
      return entry.detail;
    }
    return fetchTmdbTitleDetail(tmdbId, mediaType).then((detail) => {
      savedDetails.put(cacheKey, { at: Date.now(), detail });
      return detail;
    });
  });
  titleDetailCache.set(cacheKey, request);
  request.catch(() => titleDetailCache.delete(cacheKey));
  return request;
}

async function fetchTmdbTitleDetail(tmdbId: number, mediaType: MediaType): Promise<TmdbTitleDetail> {
  const item = await tmdbFetch<RawDetailResponse>(`/${mediaType}/${tmdbId}`, {
    append_to_response: "credits,videos,release_dates,content_ratings"
  });

  const base =
    normalizeResult({ ...item, media_type: mediaType }) ?? {
      id: tmdbId,
      media_type: mediaType,
      title: "Unknown title",
      year: "Unknown",
      poster_path: null,
      overview: null
    };

  return {
    ...base,
    backdrop_path: item.backdrop_path ?? null,
    runtime_minutes: runtimeFromDetail(item, mediaType),
    tagline: item.tagline ?? null,
    director: directorFromDetail(item, mediaType),
    starring: starringFromDetail(item),
    vote_average: item.vote_average ?? null,
    trailer_key: trailerKeyFromDetail(item),
    certification: certificationFromDetail(item, mediaType),
    releaseDate: releaseDateFromDetail(item, mediaType),
    genres: genresFromDetail(item)
  };
}

export async function getTrendingThisWeek(): Promise<TmdbSearchResult[]> {
  const data = await tmdbFetch<{ results: RawTmdbResult[] }>("/trending/all/week");
  return data.results
    .map((item) => normalizeResult(item))
    .filter((item): item is TmdbSearchResult => Boolean(item))
    .slice(0, 20);
}

export async function getPopularMovies(): Promise<TmdbSearchResult[]> {
  const data = await tmdbFetch<{ results: RawTmdbResult[] }>("/movie/popular");
  return data.results
    .map((item) => normalizeResult({ ...item, media_type: "movie" }))
    .filter((item): item is TmdbSearchResult => Boolean(item))
    .slice(0, 20);
}

/** Most-voted movies on TMDB: the films the most people have actually seen. */
export async function getMostWatchedMovies(pages = 2): Promise<TmdbSearchResult[]> {
  const responses = await Promise.all(
    Array.from({ length: pages }, (_, index) =>
      tmdbFetch<{ results: RawTmdbResult[] }>("/discover/movie", {
        sort_by: "vote_count.desc",
        include_adult: "false",
        page: String(index + 1)
      })
    )
  );

  return responses
    .flatMap((data) => data.results)
    .map((item) => normalizeResult({ ...item, media_type: "movie" }))
    .filter((item): item is TmdbSearchResult => Boolean(item));
}

export async function getPopularTv(): Promise<TmdbSearchResult[]> {
  const data = await tmdbFetch<{ results: RawTmdbResult[] }>("/tv/popular");
  return data.results
    .map((item) => normalizeResult({ ...item, media_type: "tv" }))
    .filter((item): item is TmdbSearchResult => Boolean(item))
    .slice(0, 20);
}

export async function getDiscoveryBackdropUris(): Promise<string[]> {
  const [trending, movies] = await Promise.all([
    tmdbFetch<{ results: RawTmdbResult[] }>("/trending/all/week"),
    tmdbFetch<{ results: RawTmdbResult[] }>("/movie/popular")
  ]);

  const uris: string[] = [];
  const seen = new Set<string>();
  for (const item of [...(trending.results ?? []), ...(movies.results ?? [])]) {
    const path = item.backdrop_path || item.poster_path;
    if (!path || seen.has(path)) {
      continue;
    }
    seen.add(path);
    uris.push(`${item.backdrop_path ? backdropBaseUrl : posterBaseUrl}${path}`);
  }
  return uris.slice(0, 16);
}

export async function getDiscoveryTitlePool(): Promise<TmdbSearchResult[]> {
  const [trending, movies, tv] = await Promise.all([getTrendingThisWeek(), getPopularMovies(), getPopularTv()]);
  const seen = new Set<string>();
  const pool: TmdbSearchResult[] = [];

  for (const item of [...trending, ...movies, ...tv]) {
    const key = `${item.media_type}-${item.id}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    pool.push(item);
  }

  return pool;
}
