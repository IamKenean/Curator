import AsyncStorage from "@react-native-async-storage/async-storage";
import type { MediaType, TmdbSearchResult, UserProfile } from "../types";
import { supabase } from "./supabase";

export const FILM_SWAP_EXTRA_PICKS = 2;
const DISMISSED_KEY = "curator.filmSwaps.dismissed.v1";
const PAUSED_KEY = "curator.filmSwaps.paused.v1";

export type FilmSwapStatus = "active" | "complete" | "expired";

export type FilmSwapResponse = {
  tmdb_id: number;
  media_type: MediaType;
  title: string;
  poster_path: string | null;
  action: "rated" | "saved";
  stars: number | null;
  seen_all: boolean;
};

type DbFilmSwap = {
  id: string;
  user_a: string;
  user_b: string;
  a_picks: TmdbSearchResult[];
  b_picks: TmdbSearchResult[];
  a_response: FilmSwapResponse | null;
  b_response: FilmSwapResponse | null;
  a_extra_picks: TmdbSearchResult[];
  b_extra_picks: TmdbSearchResult[];
  a_selected?: TmdbSearchResult[];
  b_selected?: TmdbSearchResult[];
  status: FilmSwapStatus;
  created_at: string;
  expires_at: string;
  completed_at: string | null;
};

export type FilmSwap = {
  id: string;
  status: FilmSwapStatus;
  partner: UserProfile;
  myPicks: TmdbSearchResult[];
  partnerPicks: TmdbSearchResult[];
  myExtraPicks: TmdbSearchResult[];
  partnerExtraPicks: TmdbSearchResult[];
  /** Partner picks the user already sent to their inbox. */
  mySelectedPicks: TmdbSearchResult[];
  /** My picks the partner sent to their inbox; empty means they haven't opened the swap. */
  partnerSelectedPicks: TmdbSearchResult[];
  myResponse: FilmSwapResponse | null;
  partnerResponse: FilmSwapResponse | null;
  createdAt: string;
  expiresAt: string;
  completedAt: string | null;
};

export function formatFilmSwapCountdown(expiresAt: string, now = new Date()) {
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (ms <= 0) {
    return "Ended";
  }
  const days = Math.floor(ms / (1000 * 60 * 60 * 24));
  const hours = Math.ceil(ms / (1000 * 60 * 60));
  if (days >= 1) {
    return `${days}d`;
  }
  return `${hours}h`;
}

export function filmKey(item: Pick<TmdbSearchResult, "id" | "media_type">) {
  return `${item.media_type}:${item.id}`;
}

export function isFilmSwapRecommendation(recommendation: { film_swap_id?: string | null; reason?: string | null }) {
  return Boolean(recommendation.film_swap_id) || recommendation.reason === "Film swap";
}

export type FilmSwapState = {
  backendReady: boolean;
  queued: boolean;
  /** The user left the pool and has to rejoin before being matched again. */
  paused?: boolean;
  swap: FilmSwap | null;
};

export type FilmSwapAlert = {
  title: string;
  line: string;
};

function isMissingBackend(error: { message?: string; code?: string }) {
  const message = (error.message ?? "").toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "PGRST202" ||
    error.code === "PGRST205" ||
    error.code === "42883" ||
    message.includes("could not find") ||
    message.includes("does not exist")
  );
}

function dismissedKey(userId: string) {
  return `${DISMISSED_KEY}.${userId}`;
}

async function readDismissed(userId: string): Promise<string[]> {
  const raw = await AsyncStorage.getItem(dismissedKey(userId));
  if (!raw) {
    return [];
  }

  try {
    return JSON.parse(raw) as string[];
  } catch {
    return [];
  }
}

export async function isFilmSwapPaused(userId: string) {
  return (await AsyncStorage.getItem(`${PAUSED_KEY}.${userId}`)) === "1";
}

async function setFilmSwapPaused(userId: string, paused: boolean) {
  if (paused) {
    await AsyncStorage.setItem(`${PAUSED_KEY}.${userId}`, "1");
  } else {
    await AsyncStorage.removeItem(`${PAUSED_KEY}.${userId}`);
  }
}

/**
 * Dev: delete every swap involving this user (so test accounts can be re-paired),
 * leave the pool, and stay out until they pick fresh films to rejoin.
 */
export async function devLeaveFilmSwap(userId: string) {
  const { error } = await supabase.rpc("dev_reset_film_swaps");
  if (error) {
    throw new Error(isMissingBackend(error) ? "Run supabase/dev-film-swaps.sql first." : error.message);
  }
  await AsyncStorage.removeItem(dismissedKey(userId));
  await setFilmSwapPaused(userId, true);
}

export async function joinFilmSwapWithPicks(userId: string, picks: TmdbSearchResult[]) {
  const { error } = await supabase.from("users").update({ swap_picks: picks }).eq("id", userId);
  if (error) {
    throw new Error(error.message);
  }
  await setFilmSwapPaused(userId, false);
  return loadFilmSwap(userId, true);
}

export async function dismissFilmSwap(userId: string, swapId: string) {
  const dismissed = await readDismissed(userId);
  if (!dismissed.includes(swapId)) {
    await AsyncStorage.setItem(dismissedKey(userId), JSON.stringify([swapId, ...dismissed].slice(0, 50)));
  }
}

async function toFilmSwap(row: DbFilmSwap, userId: string): Promise<FilmSwap | null> {
  const iAmA = row.user_a === userId;
  const partnerId = iAmA ? row.user_b : row.user_a;
  const { data: partner, error } = await supabase.from("users").select("*").eq("id", partnerId).maybeSingle();

  if (error) {
    throw error;
  }

  if (!partner) {
    return null;
  }

  return {
    id: row.id,
    status: row.status,
    partner: partner as UserProfile,
    myPicks: (iAmA ? row.a_picks : row.b_picks) ?? [],
    partnerPicks: (iAmA ? row.b_picks : row.a_picks) ?? [],
    myExtraPicks: (iAmA ? row.a_extra_picks : row.b_extra_picks) ?? [],
    partnerExtraPicks: (iAmA ? row.b_extra_picks : row.a_extra_picks) ?? [],
    mySelectedPicks: (iAmA ? row.a_selected : row.b_selected) ?? [],
    partnerSelectedPicks: (iAmA ? row.b_selected : row.a_selected) ?? [],
    myResponse: iAmA ? row.a_response : row.b_response,
    partnerResponse: iAmA ? row.b_response : row.a_response,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    completedAt: row.completed_at
  };
}

async function fetchSwapById(swapId: string): Promise<DbFilmSwap | null> {
  const { data, error } = await supabase.from("film_swaps").select("*").eq("id", swapId).maybeSingle();
  if (error) {
    throw error;
  }
  return (data as DbFilmSwap | null) ?? null;
}

async function fetchLatestSwap(userId: string): Promise<DbFilmSwap | null> {
  const { data, error } = await supabase
    .from("film_swaps")
    .select("*")
    .or(`user_a.eq.${userId},user_b.eq.${userId}`)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return (data as DbFilmSwap | null) ?? null;
}

function isLive(row: DbFilmSwap) {
  return row.status === "active" && new Date(row.expires_at).getTime() > Date.now();
}

/**
 * Returns the swap the user should see right now. When nothing is showing, this
 * joins the matching pool, which either pairs them immediately or queues them.
 */
export async function loadFilmSwap(userId: string, hasPicks: boolean): Promise<FilmSwapState> {
  let latest: DbFilmSwap | null;
  try {
    latest = await fetchLatestSwap(userId);
  } catch (error) {
    if (isMissingBackend(error as { message?: string; code?: string })) {
      return { backendReady: false, queued: false, swap: null };
    }
    throw error;
  }

  if (latest && isLive(latest)) {
    return { backendReady: true, queued: false, swap: await toFilmSwap(latest, userId) };
  }

  // Finished swaps only linger until the week ends; then force a rematch.
  if (
    latest &&
    latest.status === "complete" &&
    new Date(latest.expires_at).getTime() > Date.now()
  ) {
    const dismissed = await readDismissed(userId);
    if (!dismissed.includes(latest.id)) {
      return { backendReady: true, queued: false, swap: await toFilmSwap(latest, userId) };
    }
  }

  if (await isFilmSwapPaused(userId)) {
    return { backendReady: true, queued: false, paused: true, swap: null };
  }

  // Already waiting — skip join_film_swap on every home focus (that RPC was the extra second).
  const queued = await isInFilmSwapQueue(userId);
  if (queued) {
    return { backendReady: true, queued: true, swap: null };
  }

  if (!hasPicks) {
    return { backendReady: true, queued: false, swap: null };
  }

  const { data: swapId, error } = await joinFilmSwapRpc();
  if (error) {
    if (isMissingBackend(error)) {
      return { backendReady: false, queued: false, swap: null };
    }
    throw error;
  }

  if (!swapId) {
    return { backendReady: true, queued: true, swap: null };
  }

  const row = await fetchSwapById(String(swapId));
  return { backendReady: true, queued: false, swap: row ? await toFilmSwap(row, userId) : null };
}

function deviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}

/** The week ends Sunday 00:00 in this phone's time zone (supabase/film-swap-fixes.sql). */
async function joinFilmSwapRpc() {
  const result = await supabase.rpc("join_film_swap", { p_tz: deviceTimeZone() });
  // Older backend without film-swap-fixes.sql: join_film_swap takes no arguments.
  if (result.error?.code === "PGRST202") {
    return supabase.rpc("join_film_swap");
  }
  return result;
}

async function isInFilmSwapQueue(userId: string) {
  const { data, error } = await supabase
    .from("film_swap_queue")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    if (isMissingBackend(error)) {
      return false;
    }
    throw error;
  }

  return Boolean(data);
}

export async function respondToFilmSwap(swapId: string, response: FilmSwapResponse) {
  const { error } = await supabase.rpc("respond_film_swap", {
    p_swap_id: swapId,
    p_response: response
  });

  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Rating or saving a swap film from the inbox counts as your response, unless you
 * already responded. Never throws: the rating itself already went through.
 */
export async function respondToFilmSwapFromInbox(
  swapId: string,
  item: Pick<TmdbSearchResult, "id" | "media_type" | "title" | "poster_path">,
  action: FilmSwapResponse["action"],
  stars: number | null
) {
  const response: FilmSwapResponse = {
    tmdb_id: item.id,
    media_type: item.media_type,
    title: item.title,
    poster_path: item.poster_path,
    action,
    stars,
    seen_all: false
  };
  const { error } = await supabase.rpc("respond_film_swap_if_open", { p_swap_id: swapId, p_response: response });
  if (error && !isMissingBackend(error)) {
    console.warn("Film swap response skipped:", error.message);
  }
}

const SKIP_AFTER_MS = 2 * 24 * 60 * 60 * 1000;

/** Partner hasn't opened the swap in 2 days: offer to find someone else. */
export function canSkipFilmSwap(swap: FilmSwap, now = Date.now()) {
  return (
    swap.status === "active" &&
    new Date(swap.expiresAt).getTime() > now &&
    !swap.partnerResponse &&
    swap.partnerSelectedPicks.length === 0 &&
    now - new Date(swap.createdAt).getTime() >= SKIP_AFTER_MS
  );
}

/** Ends this swap so the next load matches someone new. */
export async function skipFilmSwap(swapId: string) {
  const { error } = await supabase.rpc("skip_film_swap", { p_swap_id: swapId });
  if (error) {
    throw new Error(isMissingBackend(error) ? "Run supabase/film-swap-fixes.sql first." : error.message);
  }
}

/** Extra picks the partner added that the user hasn't put in their inbox yet. */
export function newExtraPicks(swap: FilmSwap) {
  if (swap.status === "expired" || new Date(swap.expiresAt).getTime() <= Date.now()) {
    return [];
  }
  const selected = new Set(swap.mySelectedPicks.map(filmKey));
  return swap.partnerExtraPicks.filter((pick) => !selected.has(filmKey(pick)));
}

/** Copy chosen partner picks into the caller's inbox as swap-tagged recommendations. */
export async function selectFilmSwapInbox(swapId: string, picks: TmdbSearchResult[]) {
  const { error } = await supabase.rpc("select_film_swap_inbox", {
    p_swap_id: swapId,
    p_picks: picks
  });

  if (error) {
    throw new Error(
      isMissingBackend(error) ? "Run supabase/film-swap-week.sql first." : error.message
    );
  }
}

export function needsInboxSelection(swap: FilmSwap) {
  return (
    swap.status === "active" &&
    new Date(swap.expiresAt).getTime() > Date.now() &&
    swap.mySelectedPicks.length === 0
  );
}

export async function addFilmSwapExtraPicks(swapId: string, picks: TmdbSearchResult[]) {
  const { error } = await supabase.rpc("add_film_swap_extra_picks", {
    p_swap_id: swapId,
    p_picks: picks.slice(0, FILM_SWAP_EXTRA_PICKS)
  });

  if (error) {
    throw new Error(error.message);
  }
}

export function needsMyFilmSwapResponse(swap: FilmSwap) {
  return swap.status === "active" && !swap.myResponse;
}

export function needsMyExtraPicks(swap: FilmSwap) {
  return swap.status !== "expired" && Boolean(swap.partnerResponse?.seen_all) && swap.myExtraPicks.length === 0;
}

export function describeFilmSwapResponse(response: FilmSwapResponse) {
  if (response.action === "rated" && response.stars != null) {
    return `rated ${response.title} ${response.stars}★`;
  }
  return `saved ${response.title} to watch`;
}

export function getFilmSwapAlert(swap: FilmSwap | null): FilmSwapAlert | null {
  if (!swap) {
    return null;
  }

  const handle = `@${swap.partner.username}`;

  if (needsInboxSelection(swap)) {
    return { title: `Film swap with ${handle}`, line: "Pick which of their films to watch this week." };
  }

  if (needsMyFilmSwapResponse(swap)) {
    return { title: `Film swap with ${handle}`, line: "Respond: rate one of theirs, or save one." };
  }

  if (needsMyExtraPicks(swap)) {
    return { title: `${handle} has seen all your picks`, line: "Add up to 2 more films for them." };
  }

  if (newExtraPicks(swap).length > 0) {
    return { title: `${handle} added more films`, line: "Pick which ones go in your inbox." };
  }

  if (swap.status === "complete") {
    return { title: `${handle} finished your swap`, line: "Add them as a friend, or tap Done for a new swap." };
  }

  return { title: `Film swap with ${handle}`, line: "Swap films are in your inbox." };
}
