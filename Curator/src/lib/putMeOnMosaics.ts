import { getDiscoveryBackdropUris, getTmdbPrimaryBackdrop, getTmdbTitle } from "./tmdb";
import { getAllUserRankingTitles } from "./userRankings";
import { supabase } from "./supabase";
import { backdropBaseUrl, posterLargeBaseUrl } from "../theme";
import type { MediaType } from "../types";

const POOL_CAP = 16;

export type PutMeOnMosaicPools = {
  app: string[];
  rankings: string[];
};

function isMissingTable(error: { message?: string; code?: string }) {
  const message = (error.message ?? "").toLowerCase();
  return error.code === "42P01" || message.includes("title_ratings") || message.includes("does not exist");
}

export async function uriForTitle(tmdbId: number, mediaType: MediaType, posterPath?: string | null): Promise<string | null> {
  const backdrop = await getTmdbPrimaryBackdrop(tmdbId, mediaType);
  if (backdrop) {
    return `${backdropBaseUrl}${backdrop}`;
  }
  if (posterPath) {
    return `${posterLargeBaseUrl}${posterPath}`;
  }
  const title = await getTmdbTitle(tmdbId, mediaType).catch(() => null);
  return title?.poster_path ? `${posterLargeBaseUrl}${title.poster_path}` : null;
}

function posterUri(path?: string | null) {
  return path ? `${posterLargeBaseUrl}${path}` : null;
}

/**
 * Instant paint from whatever path we already have on the film object.
 * Prefers backdrop (landscape mosaic), then poster — never drops a film silently.
 */
export function progressiveFillUris(
  films: { poster_path?: string | null; backdrop_path?: string | null }[],
  slotCount = 4
): string[] {
  return films
    .slice(0, slotCount)
    .map((film) => {
      if ("backdrop_path" in film && film.backdrop_path) {
        return `${backdropBaseUrl}${film.backdrop_path}`;
      }
      return posterUri(film.poster_path);
    })
    .filter((uri): uri is string => Boolean(uri));
}

/**
 * Resolve mosaic art by tmdb id. Always tries backdrop first (fits the landscape strip),
 * then poster. Returns one URI per film in order — length matches films when TMDB works.
 */
export async function resolveProgressiveFillUris(
  films: { id: number; media_type: MediaType; poster_path?: string | null }[],
  slotCount = 4
): Promise<string[]> {
  const limited = films.slice(0, slotCount);

  const uris = await Promise.all(
    limited.map(async (film) => {
      try {
        const backdrop = await getTmdbPrimaryBackdrop(film.id, film.media_type);
        if (backdrop) {
          return `${backdropBaseUrl}${backdrop}`;
        }
      } catch {
        // fall through to poster
      }

      if (film.poster_path) {
        return posterUri(film.poster_path);
      }

      try {
        const title = await getTmdbTitle(film.id, film.media_type);
        if (title?.poster_path) {
          return posterUri(title.poster_path);
        }
      } catch {
        // leave slot unresolved
      }

      return null;
    })
  );

  return uris.filter((uri): uri is string => Boolean(uri));
}

/** @deprecated Prefer progressiveFillUris — kept for any leftover callers. */
export function posterFillSlots(
  films: { poster_path?: string | null }[],
  slotCount = 4
): (string | null)[] {
  const filled = progressiveFillUris(films, slotCount);
  const slots: (string | null)[] = [...filled];
  while (slots.length < slotCount) {
    slots.push(null);
  }
  return slots;
}

/** @deprecated Prefer resolveProgressiveFillUris */
export async function resolvePutMeOnFillSlots(
  films: { id: number; media_type: MediaType; poster_path?: string | null }[],
  slotCount = 4
): Promise<(string | null)[]> {
  const filled = await resolveProgressiveFillUris(films, slotCount);
  const slots: (string | null)[] = [...filled];
  while (slots.length < slotCount) {
    slots.push(null);
  }
  return slots;
}

async function urisFromSlots(slots: { tmdb_id: number; media_type: MediaType; poster_path?: string | null }[]) {
  const unique = new Map<string, { tmdb_id: number; media_type: MediaType; poster_path?: string | null }>();
  for (const slot of slots) {
    const key = `${slot.media_type}-${slot.tmdb_id}`;
    if (!unique.has(key)) {
      unique.set(key, slot);
    }
  }

  const picked = [...unique.values()].slice(0, POOL_CAP);
  // Prefer posters already on hand for decorative pools — avoids a backdrop fetch storm on tab open.
  const uris = await Promise.all(
    picked.map(async (slot) => {
      if (slot.poster_path) {
        return `${posterLargeBaseUrl}${slot.poster_path}`;
      }
      return uriForTitle(slot.tmdb_id, slot.media_type, slot.poster_path).catch(() => null);
    })
  );
  return [...new Set(uris.filter((uri): uri is string => Boolean(uri)))];
}

async function loadRatedSlots(userId: string) {
  const { data, error } = await supabase
    .from("title_ratings")
    .select("tmdb_id, media_type")
    .eq("user_id", userId)
    .order("rated_at", { ascending: false })
    .limit(POOL_CAP);

  if (error) {
    if (isMissingTable(error)) {
      return [];
    }
    throw error;
  }

  return ((data ?? []) as { tmdb_id: number; media_type: MediaType }[]).map((row) => ({
    tmdb_id: row.tmdb_id,
    media_type: row.media_type === "tv" ? ("tv" as const) : ("movie" as const)
  }));
}

function mergePool(preferred: string[], fallback: string[]) {
  const merged = [...preferred];
  const seen = new Set(preferred);
  for (const uri of fallback) {
    if (seen.has(uri)) {
      continue;
    }
    seen.add(uri);
    merged.push(uri);
    if (merged.length >= POOL_CAP) {
      break;
    }
  }
  return merged;
}

let housePoolCache: string[] | null = null;

async function loadHousePool() {
  if (housePoolCache && housePoolCache.length >= 4) {
    return housePoolCache;
  }
  const house = await getDiscoveryBackdropUris().catch(() => []);
  if (house.length >= 4) {
    housePoolCache = house;
  }
  return house;
}

const poolCache = new Map<string, PutMeOnMosaicPools>();

/** Last pools loaded this session, so the tab paints its backdrops at once on return. */
export function getCachedPutMeOnMosaicPools(userId: string): PutMeOnMosaicPools | null {
  return poolCache.get(userId) ?? null;
}

export async function loadPutMeOnMosaicPools(userId: string): Promise<PutMeOnMosaicPools> {
  const [rated, ranked, house] = await Promise.all([
    loadRatedSlots(userId).catch(() => []),
    getAllUserRankingTitles(userId).catch(() => []),
    loadHousePool()
  ]);

  const [app, rankings] = await Promise.all([
    urisFromSlots(rated),
    urisFromSlots(
      ranked.map((title) => ({
        tmdb_id: title.id,
        media_type: title.media_type,
        poster_path: title.poster_path
      }))
    )
  ]);

  const pools = {
    app: mergePool(app, house),
    rankings: mergePool(rankings, house)
  };
  poolCache.set(userId, pools);
  return pools;
}

export function pickMosaicTiles(pool: string[], seed: number, salt: string): string[] {
  if (pool.length === 0) {
    return [];
  }

  const shuffled = [...pool];
  let rng = Math.abs(seed + hashSalt(salt)) || 1;
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    const swap = rng % (index + 1);
    const current = shuffled[index]!;
    shuffled[index] = shuffled[swap]!;
    shuffled[swap] = current;
  }

  const size = shuffled.length >= 8 ? 16 : 4;
  const tiles: string[] = [];
  for (let index = 0; index < size; index += 1) {
    tiles.push(shuffled[index % shuffled.length]!);
  }
  return tiles;
}

function hashSalt(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (Math.imul(hash, 31) + value.charCodeAt(index)) | 0;
  }
  return hash;
}
