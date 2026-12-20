import AsyncStorage from "@react-native-async-storage/async-storage";
import { parseQuoteSource, splashBackdropUri } from "./splashRankingStartup";
import { FINAL_SPLASH_QUOTE, ORIGINAL_CURATOR_QUOTE, splashQuoteKey, type SplashQuote } from "./splashQuotes";
import { getTmdbPrimaryBackdrop, searchTmdb } from "./tmdb";
import { posterLargeBaseUrl } from "../theme";

const CACHE_KEY = "curator.quoteBanner.v1";
const LOOKUP_MS = 2200;

type BannerCache = Record<string, { stillUri: string }>;

const memory = new Map<string, string | null>();

function foldTitle(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[''`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function isNonFilmSource(source: string) {
  const folded = foldTitle(source);
  return (
    folded === foldTitle(ORIGINAL_CURATOR_QUOTE.source) ||
    folded === foldTitle(FINAL_SPLASH_QUOTE.source) ||
    folded === "curator" ||
    folded === "the doctor"
  );
}

async function readCache(): Promise<BannerCache> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as BannerCache;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function writeCache(cache: BannerCache) {
  await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cache));
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(null);
      });
  });
}

async function lookupBannerUri(quote: SplashQuote): Promise<string | null> {
  if (isNonFilmSource(quote.source)) {
    return null;
  }

  const parsed = parseQuoteSource(quote.source);
  if (!parsed.title) {
    return null;
  }

  const query = parsed.year ? `${parsed.title} ${parsed.year}` : parsed.title;
  const results = await searchTmdb(query);
  const wanted = foldTitle(parsed.title);
  const match =
    results.find((item) => foldTitle(item.title) === wanted && (!parsed.year || item.year === parsed.year)) ??
    results.find((item) => foldTitle(item.title) === wanted) ??
    results.find((item) => foldTitle(item.title).startsWith(wanted) || wanted.startsWith(foldTitle(item.title))) ??
    results[0];

  if (!match) {
    return null;
  }

  const backdropPath = await getTmdbPrimaryBackdrop(match.id, match.media_type);
  if (backdropPath) {
    return splashBackdropUri(backdropPath);
  }

  if (match.poster_path) {
    return `${posterLargeBaseUrl}${match.poster_path}`;
  }

  return null;
}

export async function resolveQuoteBannerUri(quote: SplashQuote): Promise<string | null> {
  const key = splashQuoteKey(quote);
  if (memory.has(key)) {
    return memory.get(key) ?? null;
  }

  const cache = await readCache();
  const cached = cache[key]?.stillUri;
  if (cached) {
    memory.set(key, cached);
    return cached;
  }

  const stillUri = await withTimeout(lookupBannerUri(quote), LOOKUP_MS);
  memory.set(key, stillUri);
  if (stillUri) {
    cache[key] = { stillUri };
    void writeCache(cache);
  }

  return stillUri;
}
