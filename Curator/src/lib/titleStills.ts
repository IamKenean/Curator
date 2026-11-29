import AsyncStorage from "@react-native-async-storage/async-storage";
import type { MediaType } from "../types";
import { rememberRankingSplashStill } from "./rankingSplashIndex";
import { supabase } from "./supabase";

type TitleStillRow = {
  user_id: string;
  tmdb_id: number;
  media_type: MediaType;
  backdrop_path: string;
};

function localKey(userId: string, tmdbId: number, mediaType: MediaType) {
  return `curator.titleStill.v1.${userId}.${mediaType}-${tmdbId}`;
}

function isMissingTable(error: { message?: string; code?: string }) {
  const message = (error.message ?? "").toLowerCase();
  return error.code === "42P01" || message.includes("user_title_stills") || message.includes("does not exist");
}

export async function getTitleStill(
  userId: string,
  tmdbId: number,
  mediaType: MediaType
): Promise<string | null> {
  let local: string | null = null;
  try {
    local = await AsyncStorage.getItem(localKey(userId, tmdbId, mediaType));
  } catch {
    local = null;
  }

  try {
    const { data, error } = await supabase
      .from("user_title_stills")
      .select("backdrop_path")
      .eq("user_id", userId)
      .eq("tmdb_id", tmdbId)
      .eq("media_type", mediaType)
      .maybeSingle();

    if (error) {
      if (!isMissingTable(error)) {
        return local;
      }
    } else if (data?.backdrop_path) {
      const path = String((data as TitleStillRow).backdrop_path);
      if (path !== local) {
        await AsyncStorage.setItem(localKey(userId, tmdbId, mediaType), path);
      }
      return path;
    }
  } catch {
    // Keep whatever this device already has.
  }

  return local;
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
