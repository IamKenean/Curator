import AsyncStorage from "@react-native-async-storage/async-storage";
import type { MediaType } from "../types";
import { rememberRankingSplashStill } from "./rankingSplashIndex";
import { supabase } from "./supabase";

export type TitleStill = {
  /** Backdrop the person picked, or null for the film's own. */
  path: string | null;
  hidePoster: boolean;
};

type TitleStillRow = {
  tmdb_id: number;
  media_type: MediaType;
  backdrop_path: string | null;
  /** Absent until title-stills.sql has been re-run. */
  hide_poster?: boolean;
};

function localKey(userId: string, tmdbId: number, mediaType: MediaType) {
  return `curator.titleStill.v1.${userId}.${mediaType}-${tmdbId}`;
}

function hidePosterKey(userId: string, tmdbId: number, mediaType: MediaType) {
  return `curator.titleStill.hidePoster.v1.${userId}.${mediaType}-${tmdbId}`;
}

function isMissingTable(error: { message?: string; code?: string }) {
  const message = (error.message ?? "").toLowerCase();
  return error.code === "42P01" || message.includes("user_title_stills") || message.includes("does not exist");
}

// Ten ranking cards ask at the same moment; they share one request for all of that person's stills.
const inFlight = new Map<string, Promise<Map<string, TitleStillRow>>>();

function fetchStills(userId: string) {
  const running = inFlight.get(userId);
  if (running) {
    return running;
  }
  const request = (async () => {
    const { data, error } = await supabase.from("user_title_stills").select("*").eq("user_id", userId);
    if (error) {
      throw new Error(error.message);
    }
    return new Map((data as TitleStillRow[]).map((row) => [`${row.media_type}-${row.tmdb_id}`, row]));
  })().finally(() => {
    if (inFlight.get(userId) === request) {
      inFlight.delete(userId);
    }
  });
  inFlight.set(userId, request);
  return request;
}

/** What this device already knows; no network. */
export async function peekTitleStillSettings(userId: string, tmdbId: number, mediaType: MediaType): Promise<TitleStill> {
  const [path, hide] = await Promise.all([
    peekTitleStillLocal(userId, tmdbId, mediaType),
    AsyncStorage.getItem(hidePosterKey(userId, tmdbId, mediaType)).catch(() => null)
  ]);
  return { path, hidePoster: hide === "1" };
}

export async function getTitleStillSettings(userId: string, tmdbId: number, mediaType: MediaType): Promise<TitleStill> {
  const local = await peekTitleStillSettings(userId, tmdbId, mediaType);
  let row: TitleStillRow | undefined;
  try {
    row = (await fetchStills(userId)).get(`${mediaType}-${tmdbId}`);
  } catch {
    // Table missing or offline: keep whatever this device already has.
  }
  if (!row) {
    return local;
  }

  const path = row.backdrop_path ?? local.path;
  const hidePoster = row.hide_poster ?? local.hidePoster;
  if (path && path !== local.path) {
    void AsyncStorage.setItem(localKey(userId, tmdbId, mediaType), path).catch(() => undefined);
  }
  if (hidePoster !== local.hidePoster) {
    void AsyncStorage.setItem(hidePosterKey(userId, tmdbId, mediaType), hidePoster ? "1" : "0").catch(() => undefined);
  }
  return { path, hidePoster };
}

export async function getTitleStill(userId: string, tmdbId: number, mediaType: MediaType): Promise<string | null> {
  return (await getTitleStillSettings(userId, tmdbId, mediaType)).path;
}

/** Shows or hides the small poster on this film's ranking card, for you and for friends looking at your list. */
export async function setTitlePosterHidden(
  userId: string,
  tmdbId: number,
  mediaType: MediaType,
  hidden: boolean
): Promise<void> {
  await AsyncStorage.setItem(hidePosterKey(userId, tmdbId, mediaType), hidden ? "1" : "0");
  inFlight.delete(userId);

  const { error } = await supabase.from("user_title_stills").upsert({
    user_id: userId,
    tmdb_id: tmdbId,
    media_type: mediaType,
    hide_poster: hidden,
    updated_at: new Date().toISOString()
  });

  // Before title-stills.sql is re-run the column doesn't exist: the choice stays on this device.
  if (error && !isMissingTable(error) && error.code !== "PGRST204") {
    throw new Error(error.message);
  }
}

export async function peekTitleStillLocal(
  userId: string,
  tmdbId: number,
  mediaType: MediaType
): Promise<string | null> {
  try {
    return (await AsyncStorage.getItem(localKey(userId, tmdbId, mediaType))) || null;
  } catch {
    return null;
  }
}

export async function setTitleStill(
  userId: string,
  tmdbId: number,
  mediaType: MediaType,
  backdropPath: string
): Promise<void> {
  const path = backdropPath.trim();
  if (!path.startsWith("/")) {
    throw new Error("Choose a still from TMDB.");
  }

  await AsyncStorage.setItem(localKey(userId, tmdbId, mediaType), path);
  void rememberRankingSplashStill(userId, tmdbId, mediaType, path);
  inFlight.delete(userId);

  const { error } = await supabase.from("user_title_stills").upsert({
    user_id: userId,
    tmdb_id: tmdbId,
    media_type: mediaType,
    backdrop_path: path,
    updated_at: new Date().toISOString()
  });

  if (error && !isMissingTable(error)) {
    throw new Error(error.message);
  }
}
