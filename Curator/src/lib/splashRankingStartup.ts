import { splashQuoteKey, type SplashQuote } from "./splashQuotes";
import {
  loadRankingSplashIndex,
  rankingSplashTitleKey,
  rememberRankingSplashStill,
  rememberRankingSplashTitles,
  type RankingSplashTitle
} from "./rankingSplashIndex";
import {
  ensureSplashStillFile,
  loadPreparedSplashCard,
  savePreparedSplashCard
} from "./rankingSplashCard";
import { peekTitleStillLocal } from "./titleStills";
import { getTmdbPrimaryBackdrop } from "./tmdb";
import { getAllUserRankingTitles } from "./userRankings";
import { backdropBaseUrl } from "../theme";

export type RankingSplashLaunch = {
  quote: SplashQuote;
  backdropPath: string | null;
  stillUri: string | null;
};

const hydrateInflight = new Map<string, Promise<RankingSplashTitle[]>>();
const prepareInflight = new Map<string, Promise<RankingSplashLaunch | null>>();

export function splashBackdropUri(backdropPath: string) {
  return `${backdropBaseUrl}${backdropPath}`;
}

function foldTitle(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[''`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function parseQuoteSource(source: string): { title: string; year: string | null } {
  const match = source.trim().match(/^(.*?)\s*\((\d{4})\)\s*$/);
  if (match?.[1] && match[2]) {
    return { title: match[1].trim(), year: match[2] };
  }

  return { title: source.trim(), year: null };
}

export function rankingTitleMatchesQuote(
  title: Pick<RankingSplashTitle, "title" | "year">,
  quote: SplashQuote
): boolean {
  const parsed = parseQuoteSource(quote.source);
  if (foldTitle(parsed.title) !== foldTitle(title.title)) {
    return false;
  }

  if (parsed.year && title.year && title.year !== "Unknown" && parsed.year !== title.year) {
    return false;
  }

  return true;
}

export function rankingSplashCandidates(
  quotes: SplashQuote[],
  titles: RankingSplashTitle[]
): { quote: SplashQuote; title: RankingSplashTitle }[] {
  const pool: { quote: SplashQuote; title: RankingSplashTitle }[] = [];

  for (const title of titles) {
    for (const quote of quotes) {
      if (rankingTitleMatchesQuote(title, quote)) {
        pool.push({ quote, title });
      }
    }
  }

  return pool;
}

function slimTitle(title: {
  id: number;
  media_type: RankingSplashTitle["media_type"];
  title: string;
  year: string;
}): RankingSplashTitle {
  return {
    id: title.id,
    media_type: title.media_type,
    title: title.title,
    year: title.year
  };
}

export async function hydrateRankingSplashIndex(userId: string): Promise<RankingSplashTitle[]> {
  const existing = hydrateInflight.get(userId);
  if (existing) {
    return existing;
  }

  const promise = (async () => {
    const titles = (await getAllUserRankingTitles(userId)).map(slimTitle);
    await rememberRankingSplashTitles(userId, titles, { replace: true });
    return titles;
  })().finally(() => {
    hydrateInflight.delete(userId);
  });

  hydrateInflight.set(userId, promise);
  return promise;
}

async function resolveStillPath(userId: string, title: RankingSplashTitle, indexStills: Record<string, string>) {
  const key = rankingSplashTitleKey(title);
  return (
    indexStills[key] ??
    (await peekTitleStillLocal(userId, title.id, title.media_type)) ??
    (await getTmdbPrimaryBackdrop(title.id, title.media_type))
  );
}

export type RankingSplashOption = {
  key: string;
  quote: SplashQuote;
  title: RankingSplashTitle;
};

function pickCandidate(
  quotes: SplashQuote[],
  titles: RankingSplashTitle[],
  allowedQuoteKeys: string[] = []
) {
  let pool = rankingSplashCandidates(quotes, titles);
  if (allowedQuoteKeys.length > 0) {
    const allowed = new Set(allowedQuoteKeys);
    pool = pool.filter((item) => allowed.has(splashQuoteKey(item.quote)));
  }
  if (pool.length === 0) {
    return null;
  }

  const byTitle = new Map<string, { title: RankingSplashTitle; quotes: SplashQuote[] }>();
  for (const item of pool) {
    const key = rankingSplashTitleKey(item.title);
    const existing = byTitle.get(key);
    if (existing) {
      existing.quotes.push(item.quote);
    } else {
      byTitle.set(key, { title: item.title, quotes: [item.quote] });
    }
  }

  const ranked = [...byTitle.values()];
  const pickedTitle = ranked[Math.floor(Math.random() * ranked.length)]!;
  const pickedQuote = pickedTitle.quotes[Math.floor(Math.random() * pickedTitle.quotes.length)]!;
  return { title: pickedTitle.title, quote: pickedQuote };
}

export async function loadRankingSplashOptions(
  userId: string,
  quotes: SplashQuote[]
): Promise<RankingSplashOption[]> {
  let titles = (await loadRankingSplashIndex(userId)).titles;
  if (titles.length === 0) {
    titles = await hydrateRankingSplashIndex(userId);
  }

  const seen = new Set<string>();
  const options: RankingSplashOption[] = [];
  for (const item of rankingSplashCandidates(quotes, titles)) {
    const key = splashQuoteKey(item.quote);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    options.push({ key, quote: item.quote, title: item.title });
  }

  options.sort((a, b) => a.title.title.localeCompare(b.title.title) || a.quote.quote.localeCompare(b.quote.quote));
  return options;
}

export async function prepareRankingSplashCard(
  userId: string,
  quotes: SplashQuote[],
  allowedQuoteKeys: string[] = []
): Promise<RankingSplashLaunch | null> {
  const inflightKey = `${userId}:${allowedQuoteKeys.slice().sort().join("|")}`;
  const existing = prepareInflight.get(inflightKey);
  if (existing) {
    return existing;
  }

  const promise = (async () => {
    let index = await loadRankingSplashIndex(userId);
    let titles = index.titles;
    if (titles.length === 0) {
      titles = await hydrateRankingSplashIndex(userId);
      index = await loadRankingSplashIndex(userId);
    }

    const picked = pickCandidate(quotes, titles, allowedQuoteKeys);
    if (!picked) {
      return null;
    }

    const backdropPath = await resolveStillPath(userId, picked.title, index.stills);
    if (!backdropPath) {
      return {
        quote: picked.quote,
        backdropPath: null,
        stillUri: null
      };
    }

    void rememberRankingSplashStill(userId, picked.title.id, picked.title.media_type, backdropPath);
    void ensureSplashStillFile(backdropPath);
    void savePreparedSplashCard(userId, {
      quote: picked.quote,
      backdropPath,
      localUri: splashBackdropUri(backdropPath)
    });

    return {
      quote: picked.quote,
      backdropPath,
      stillUri: splashBackdropUri(backdropPath)
    };
  })().finally(() => {
    prepareInflight.delete(inflightKey);
  });

  prepareInflight.set(inflightKey, promise);
  return promise;
}

export async function pickRankingSplashLaunch(
  userId: string,
  quotes: SplashQuote[],
  options: { waitForStill?: boolean; allowedQuoteKeys?: string[] } = {}
): Promise<RankingSplashLaunch | null> {
  try {
    const allowedQuoteKeys = options.allowedQuoteKeys ?? [];
    if (options.waitForStill) {
      return await prepareRankingSplashCard(userId, quotes, allowedQuoteKeys);
    }

    const prepared = await loadPreparedSplashCard(userId);
    const preparedKey = prepared ? splashQuoteKey(prepared.quote) : null;
    // The cached card can predate CSV edits (e.g. a new translation) or the current opener picks.
    const liveQuote = preparedKey ? quotes.find((quote) => splashQuoteKey(quote) === preparedKey) : undefined;
    const stillAllowed =
      preparedKey !== null && (allowedQuoteKeys.length === 0 || allowedQuoteKeys.includes(preparedKey));
    if (prepared && liveQuote && stillAllowed) {
      void prepareRankingSplashCard(userId, quotes, allowedQuoteKeys);
      return {
        quote: liveQuote,
        backdropPath: prepared.backdropPath,
        stillUri: splashBackdropUri(prepared.backdropPath)
      };
    }

    void prepareRankingSplashCard(userId, quotes, allowedQuoteKeys);
    return null;
  } catch {
    return null;
  }
}
