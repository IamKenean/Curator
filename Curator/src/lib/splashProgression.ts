import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  FINAL_SPLASH_QUOTE,
  ORIGINAL_CURATOR_QUOTE,
  loadSeenSplashQuoteKeys,
  loadSplashQuotes,
  saveSeenSplashQuoteKeys,
  splashQuoteKey,
  type SplashQuote
} from "./splashQuotes";
import { resolveQuoteBannerUri } from "./splashQuoteBanner";
import { pickNewLineKey } from "./splashPick";
import { pickRankingSplashLaunch } from "./splashRankingStartup";

const SPLASH_PREFS_KEY = "curator.splashPrefs.v1";
const SPLASH_DEV_SEEN_OVERRIDE_KEY = "curator.splashDevSeenOverride";

export type SplashQuoteMode =
  | "random"
  | "favorite"
  | "random_unlocked"
  | "quote_of_day"
  | "original"
  | "favorites_collection";

export type SplashPrefs = {
  mode: SplashQuoteMode;
  favoriteKey: string | null;
  favoriteKeys: string[];
  celebratedMilestones: number[];
  collectionCompleteCelebrated: boolean;
  rankingsStartup: boolean;
  rankingSplashQuoteKeys: string[];
};

export type SplashLaunch = {
  quote: SplashQuote;
  backdropPath: string | null;
  stillUri: string | null;
};

export type SplashLogoTier = {
  id: "dormant" | "ember" | "crimson" | "flare" | "gold";
  logoColor: string;
  glowColor: string | null;
  glowRadius: number;
  curtainMix: number;
};

export type SplashMilestone = {
  count: number;
  title: string;
};

export const SPLASH_MILESTONES: SplashMilestone[] = [
  { count: 10, title: "The Collection Begins" },
  { count: 25, title: "Every Story Matters" },
  { count: 50, title: "Halfway Through the Archive" },
  { count: 75, title: "A Keen Eye for Greatness" },
  { count: 100, title: "Master Collector" }
];

const DEFAULT_PREFS: SplashPrefs = {
  mode: "random",
  favoriteKey: null,
  favoriteKeys: [],
  celebratedMilestones: [],
  collectionCompleteCelebrated: false,
  rankingsStartup: false,
  rankingSplashQuoteKeys: []
};

export function getSplashLogoTier(seenCount: number, totalCount: number): SplashLogoTier {
  const percent = totalCount <= 0 ? 0 : (seenCount / totalCount) * 100;

  if (percent >= 100) {
    return {
      id: "gold",
      logoColor: "#D4AF37",
      glowColor: "rgba(212, 175, 55, 0.55)",
      glowRadius: 14,
      curtainMix: 0.22
    };
  }

  if (percent >= 75) {
    return {
      id: "flare",
      logoColor: "#FF2A2A",
      glowColor: "rgba(212, 175, 55, 0.35)",
      glowRadius: 10,
      curtainMix: 0.26
    };
  }

  if (percent >= 50) {
    return {
      id: "crimson",
      logoColor: "#DC143C",
      glowColor: "rgba(220, 20, 60, 0.28)",
      glowRadius: 8,
      curtainMix: 0.28
    };
  }

  if (percent >= 25) {
    return {
      id: "ember",
      logoColor: "#8B0000",
      glowColor: null,
      glowRadius: 0,
      curtainMix: 0.3
    };
  }

  return {
    id: "dormant",
    logoColor: "#6E4545",
    glowColor: null,
    glowRadius: 0,
    curtainMix: 0.42
  };
}

export function milestoneForCount(seenCount: number, totalCount: number): SplashMilestone | null {
  // Full collection is the special ceremony only — never a second "Curator" under the logo.
  if (seenCount >= totalCount && totalCount > 0) {
    return null;
  }

  return SPLASH_MILESTONES.find((milestone) => milestone.count === seenCount) ?? null;
}

export function isSplashCustomizeUnlocked(seenCount: number, totalCount: number) {
  return seenCount >= 100 || (totalCount > 0 && seenCount >= totalCount);
}

export async function loadSplashPrefs(): Promise<SplashPrefs> {
  const raw = await AsyncStorage.getItem(SPLASH_PREFS_KEY);
  if (!raw) {
    return { ...DEFAULT_PREFS };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<SplashPrefs>;
    return {
      mode: parsed.mode ?? DEFAULT_PREFS.mode,
      favoriteKey: parsed.favoriteKey ?? null,
      favoriteKeys: Array.isArray(parsed.favoriteKeys)
        ? parsed.favoriteKeys.filter((key): key is string => typeof key === "string")
        : [],
      celebratedMilestones: Array.isArray(parsed.celebratedMilestones)
        ? parsed.celebratedMilestones.filter((value): value is number => typeof value === "number")
        : [],
      collectionCompleteCelebrated: Boolean(parsed.collectionCompleteCelebrated),
      rankingsStartup: Boolean(parsed.rankingsStartup),
      rankingSplashQuoteKeys: Array.isArray(parsed.rankingSplashQuoteKeys)
        ? parsed.rankingSplashQuoteKeys.filter((key): key is string => typeof key === "string")
        : []
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export async function saveSplashPrefs(prefs: SplashPrefs): Promise<void> {
  await AsyncStorage.setItem(SPLASH_PREFS_KEY, JSON.stringify(prefs));
}

export async function updateSplashPrefs(patch: Partial<SplashPrefs>): Promise<SplashPrefs> {
  const current = await loadSplashPrefs();
  const next = { ...current, ...patch };
  await saveSplashPrefs(next);
  return next;
}

export async function getDevSeenOverride(): Promise<number | null> {
  const raw = await AsyncStorage.getItem(SPLASH_DEV_SEEN_OVERRIDE_KEY);
  if (raw == null || raw === "") {
    return null;
  }

  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : null;
}

export async function setDevSeenOverride(count: number | null): Promise<void> {
  if (count == null) {
    await AsyncStorage.removeItem(SPLASH_DEV_SEEN_OVERRIDE_KEY);
    return;
  }

  await AsyncStorage.setItem(SPLASH_DEV_SEEN_OVERRIDE_KEY, String(Math.max(0, Math.floor(count))));
}

/** Dev helper: rewrite seen keys to the first `count` quotes (final quote last in catalog). */
export async function setSeenSplashQuoteCount(count: number): Promise<number> {
  const quotes = await loadSplashQuotes();
  const capped = Math.max(0, Math.min(count, quotes.length));
  const keys = quotes.slice(0, capped).map(splashQuoteKey);
  await saveSeenSplashQuoteKeys(keys);
  await setDevSeenOverride(capped);
  await updateSplashPrefs({
    celebratedMilestones: [],
    collectionCompleteCelebrated: false
  });
  return capped;
}

export async function clearDevSeenOverride(): Promise<void> {
  await AsyncStorage.removeItem(SPLASH_DEV_SEEN_OVERRIDE_KEY);
}

function quoteByKey(quotes: SplashQuote[], key: string | null): SplashQuote | null {
  if (!key) {
    return null;
  }

  return quotes.find((quote) => splashQuoteKey(quote) === key) ?? null;
}

function unlockedQuotes(quotes: SplashQuote[], seenKeys: string[]): SplashQuote[] {
  const seen = new Set(seenKeys);
  return quotes.filter((quote) => seen.has(splashQuoteKey(quote)));
}

function daySeed(): number {
  const now = new Date();
  return now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
}

function pickBySeed(quotes: SplashQuote[], seed: number): SplashQuote {
  if (quotes.length === 0) {
    return FINAL_SPLASH_QUOTE;
  }

  return quotes[Math.abs(seed) % quotes.length]!;
}

export async function resolveSplashLaunchQuote(input: {
  quotes: SplashQuote[];
  seenKeys: string[];
  prefs: SplashPrefs;
  userId?: string | null;
  waitForStill?: boolean;
  /** Played from Settings: shows the greeting without handing out a new line. */
  preview?: boolean;
}): Promise<SplashLaunch> {
  if (!input.preview) {
    const customized = input.prefs.rankingsStartup || input.prefs.mode !== "random";
    const fresh = quoteByKey(
      input.quotes,
      pickNewLineKey(input.quotes.map(splashQuoteKey), input.seenKeys, customized)
    );
    if (fresh) {
      return { quote: fresh, backdropPath: null, stillUri: await resolveQuoteBannerUri(fresh) };
    }
  }

  if (input.prefs.rankingsStartup && input.userId) {
    const rankingLaunch = await pickRankingSplashLaunch(input.userId, input.quotes, {
      waitForStill: input.waitForStill,
      allowedQuoteKeys: input.prefs.rankingSplashQuoteKeys
    });
    if (rankingLaunch) {
      if (rankingLaunch.stillUri) {
        return rankingLaunch;
      }
      return {
        ...rankingLaunch,
        stillUri: await resolveQuoteBannerUri(rankingLaunch.quote)
      };
    }
  }

  const unlocked = unlockedQuotes(input.quotes, input.seenKeys);
  let quote: SplashQuote;

  switch (input.prefs.mode) {
    case "favorite": {
      quote =
        quoteByKey(input.quotes, input.prefs.favoriteKey) ??
        pickBySeed(unlocked.length > 0 ? unlocked : input.quotes, Date.now());
      break;
    }
    case "random_unlocked": {
      const pool = unlocked.length > 0 ? unlocked : input.quotes;
      quote = pool[Math.floor(Math.random() * pool.length)]!;
      break;
    }
    case "quote_of_day": {
      const pool = unlocked.length > 0 ? unlocked : input.quotes;
      quote = pickBySeed(pool, daySeed());
      break;
    }
    case "original":
      quote = ORIGINAL_CURATOR_QUOTE;
      break;
    case "favorites_collection": {
      const favorites = input.prefs.favoriteKeys
        .map((key) => quoteByKey(input.quotes, key))
        .filter((quote): quote is SplashQuote => quote != null);
      const pool = favorites.length > 0 ? favorites : unlocked.length > 0 ? unlocked : input.quotes;
      quote = pool[Math.floor(Math.random() * pool.length)]!;
      break;
    }
    case "random":
    default: {
      const pool = unlocked.length > 0 ? unlocked : input.quotes;
      quote = pool[Math.floor(Math.random() * pool.length)]!;
      break;
    }
  }

  const stillUri = await resolveQuoteBannerUri(quote);
  return { quote, backdropPath: null, stillUri };
}

export async function markMilestoneCelebrated(count: number): Promise<void> {
  const prefs = await loadSplashPrefs();
  if (prefs.celebratedMilestones.includes(count)) {
    return;
  }

  await updateSplashPrefs({
    celebratedMilestones: [...prefs.celebratedMilestones, count]
  });
}

export async function markCollectionCompleteCelebrated(): Promise<void> {
  await updateSplashPrefs({ collectionCompleteCelebrated: true });
}

export function shouldCelebrateMilestone(
  seenCount: number,
  totalCount: number,
  prefs: SplashPrefs
): SplashMilestone | null {
  const milestone = milestoneForCount(seenCount, totalCount);
  if (!milestone) {
    return null;
  }

  if (prefs.celebratedMilestones.includes(milestone.count)) {
    return null;
  }

  return milestone;
}

export function shouldPlayCollectionComplete(seenCount: number, totalCount: number, prefs: SplashPrefs) {
  return totalCount > 0 && seenCount >= totalCount && !prefs.collectionCompleteCelebrated;
}
