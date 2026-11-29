import AsyncStorage from "@react-native-async-storage/async-storage";
import type { MediaType } from "../types";

export type RankingSplashTitle = {
  id: number;
  media_type: MediaType;
  title: string;
  year: string;
};

export type RankingSplashIndex = {
  titles: RankingSplashTitle[];
  stills: Record<string, string>;
};

function storageKey(userId: string) {
  return `curator.rankingSplashIndex.v1.${userId}`;
}

export function rankingSplashTitleKey(title: Pick<RankingSplashTitle, "id" | "media_type">) {
  return `${title.media_type}-${title.id}`;
}

function isTitle(value: unknown): value is RankingSplashTitle {
  if (!value || typeof value !== "object") {
    return false;
  }

  const title = value as RankingSplashTitle;
  return (
    typeof title.id === "number" &&
    (title.media_type === "movie" || title.media_type === "tv") &&
    typeof title.title === "string" &&
    title.title.trim().length > 0 &&
    typeof title.year === "string"
  );
}

export async function loadRankingSplashIndex(userId: string): Promise<RankingSplashIndex> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (!raw) {
      return { titles: [], stills: {} };
    }

    const parsed = JSON.parse(raw) as Partial<RankingSplashIndex>;
    const stills =
      parsed.stills && typeof parsed.stills === "object" && !Array.isArray(parsed.stills)
        ? Object.fromEntries(
            Object.entries(parsed.stills).filter(
              (entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].startsWith("/")
            )
          )
        : {};

    return {
      titles: Array.isArray(parsed.titles) ? parsed.titles.filter(isTitle) : [],
      stills
    };
  } catch {
    return { titles: [], stills: {} };
  }
}

async function saveRankingSplashIndex(userId: string, index: RankingSplashIndex) {
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(index));
}

export async function rememberRankingSplashTitles(
  userId: string,
  incoming: RankingSplashTitle[],
  options: { replace?: boolean } = {}
) {
  const current = await loadRankingSplashIndex(userId);
  if (options.replace) {
    await saveRankingSplashIndex(userId, { ...current, titles: incoming.filter(isTitle) });
    return;
  }

  const next = new Map(current.titles.map((title) => [rankingSplashTitleKey(title), title]));
  for (const title of incoming.filter(isTitle)) {
    next.set(rankingSplashTitleKey(title), title);
  }

  await saveRankingSplashIndex(userId, { ...current, titles: [...next.values()] });
}

export async function rememberRankingSplashStill(
  userId: string,
  tmdbId: number,
  mediaType: MediaType,
  backdropPath: string
) {
  const path = backdropPath.trim();
  if (!path.startsWith("/")) {
    return;
  }

  const current = await loadRankingSplashIndex(userId);
  current.stills[`${mediaType}-${tmdbId}`] = path;
  await saveRankingSplashIndex(userId, current);
}
