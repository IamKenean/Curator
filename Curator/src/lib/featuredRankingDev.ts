import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ArenaFilmRef } from "./rankingsArenaTypes";

export type DevFeaturedRankingDraft = {
  title: string;
  hook: string;
  films: ArenaFilmRef[];
};

const STORAGE_PREFIX = "curator:dev-featured-ranking:";

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

export async function getDevFeaturedRanking(userId: string): Promise<DevFeaturedRankingDraft | null> {
  const raw = await AsyncStorage.getItem(storageKey(userId));
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as DevFeaturedRankingDraft;
    if (!parsed || typeof parsed.title !== "string" || !Array.isArray(parsed.films)) {
      return null;
    }

    return {
      title: parsed.title,
      hook: typeof parsed.hook === "string" ? parsed.hook : "",
      films: parsed.films
    };
  } catch {
    return null;
  }
}

export async function saveDevFeaturedRanking(userId: string, draft: DevFeaturedRankingDraft): Promise<void> {
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(draft));
}

export async function clearDevFeaturedRanking(userId: string): Promise<void> {
  await AsyncStorage.removeItem(storageKey(userId));
}
