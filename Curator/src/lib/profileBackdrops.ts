import AsyncStorage from "@react-native-async-storage/async-storage";
import type { MediaType } from "../types";
import { supabase } from "./supabase";

export const PROFILE_BACKDROP_SLOTS = 3;

export type ProfileBackdropSlot = {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  backdropPath: string;
};

export type ProfileBackdrops = [
  ProfileBackdropSlot | null,
  ProfileBackdropSlot | null,
  ProfileBackdropSlot | null
];

function storageKey(userId: string) {
  return `curator.profileBackdrops.v1.${userId}`;
}

function emptySlots(): ProfileBackdrops {
  return [null, null, null];
}

function isMissingColumn(error: { message?: string; code?: string }) {
  const message = (error.message ?? "").toLowerCase();
  return (
    error.code === "42703" ||
    message.includes("profile_backdrops") ||
    message.includes("does not exist") ||
    message.includes("schema cache")
  );
}

function parseSlot(value: unknown): ProfileBackdropSlot | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const row = value as Partial<ProfileBackdropSlot>;
  if (
    typeof row.tmdbId !== "number" ||
    (row.mediaType !== "movie" && row.mediaType !== "tv") ||
    typeof row.title !== "string" ||
    typeof row.backdropPath !== "string" ||
    !row.backdropPath.startsWith("/")
  ) {
    return null;
  }

  return {
    tmdbId: row.tmdbId,
    mediaType: row.mediaType,
    title: row.title,
    backdropPath: row.backdropPath
  };
}

function normalize(value: unknown): ProfileBackdrops {
  const rows = Array.isArray(value) ? value : [];
  return [parseSlot(rows[0]), parseSlot(rows[1]), parseSlot(rows[2])];
}

async function readLocal(userId: string): Promise<ProfileBackdrops> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    return raw ? normalize(JSON.parse(raw)) : emptySlots();
  } catch {
    return emptySlots();
  }
}

async function writeLocal(userId: string, slots: ProfileBackdrops) {
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(slots));
}

export async function getProfileBackdrops(userId: string): Promise<ProfileBackdrops> {
  const local = await readLocal(userId);

  try {
    const { data, error } = await supabase.from("users").select("profile_backdrops").eq("id", userId).maybeSingle();
    if (error) {
      if (!isMissingColumn(error)) {
        return local;
      }
    } else if (data && "profile_backdrops" in data) {
      const parsed = normalize((data as { profile_backdrops?: unknown }).profile_backdrops);
      await writeLocal(userId, parsed);
      return parsed;
    }
  } catch {
    // Keep whatever this device already has.
  }

  return local;
}

export async function setProfileBackdropSlot(
  userId: string,
  index: number,
  slot: ProfileBackdropSlot | null
): Promise<ProfileBackdrops> {
  if (index < 0 || index >= PROFILE_BACKDROP_SLOTS) {
    throw new Error("That still slot does not exist.");
  }

  const next = [...(await readLocal(userId))] as ProfileBackdrops;
  next[index] = slot;
  await writeLocal(userId, next);

  const { error } = await supabase.from("users").update({ profile_backdrops: next }).eq("id", userId);
  if (error && !isMissingColumn(error)) {
    throw new Error(error.message);
  }

  return next;
}

export function hasProfileBackdrops(slots: ProfileBackdrops) {
  return slots.some(Boolean);
}
