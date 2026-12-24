import type { TmdbSearchResult, UserProfile } from "../types";
import { loadFilmSwap } from "./filmSwaps";
import { createPutMeOnRequest } from "./putMeOnRequests";
import { addFriend, skipStarterFriends } from "./social";
import { supabase } from "./supabase";
import { upsertTitleRating } from "./titleRatings";
import { getMostWatchedMovies, getTrendingThisWeek } from "./tmdb";

export const ONBOARDING_PICK_COUNT = 3;

/** `undefined` means the onboarding SQL has not been run, so the flow stays off. */
export function needsOnboarding(profile: UserProfile | null) {
  return profile != null && profile.onboarded_at === null;
}

export async function getOnboardingFilmGrid(): Promise<TmdbSearchResult[]> {
  const [mostWatched, trending] = await Promise.all([
    getMostWatchedMovies(2),
    getTrendingThisWeek().catch(() => [] as TmdbSearchResult[])
  ]);

  const seen = new Set<string>();
  const grid: TmdbSearchResult[] = [];
  for (const item of [...mostWatched, ...trending.filter((title) => title.media_type === "movie")]) {
    const key = `${item.media_type}-${item.id}`;
    if (seen.has(key) || !item.poster_path) {
      continue;
    }
    seen.add(key);
    grid.push(item);
  }

  return grid.slice(0, 45);
}

function buildRequestPrompt(picks: TmdbSearchResult[]) {
  const titles = picks.map((pick) => pick.title);
  const list =
    titles.length <= 1 ? titles.join("") : `${titles.slice(0, -1).join(", ")} and ${titles[titles.length - 1]}`;
  return `New here. I love ${list}. What should I watch next?`;
}

export function slimPick(pick: TmdbSearchResult): TmdbSearchResult {
  return {
    id: pick.id,
    media_type: pick.media_type,
    title: pick.title,
    year: pick.year,
    poster_path: pick.poster_path
  };
}

export type OnboardingResult = {
  referrerAdded: boolean;
  requestPosted: boolean;
  swapStarted: boolean;
};

export async function completeOnboarding(input: {
  userId: string;
  picks: TmdbSearchResult[];
  referrer: UserProfile | null;
  /** The setup switch. False: no public request, no film swap, no starter friends. */
  introduce: boolean;
}): Promise<OnboardingResult> {
  const picks = input.picks.slice(0, ONBOARDING_PICK_COUNT).map(slimPick);

  const { error } = await supabase
    .from("users")
    // Home joins a swap and adds starter friends for anyone with saved picks, so a "no" saves none.
    .update({ swap_picks: input.introduce ? picks : [], onboarded_at: new Date().toISOString() })
    .eq("id", input.userId);

  if (error) {
    throw new Error(
      error.message.includes("onboarded_at") || error.message.includes("swap_picks")
        ? "Run supabase/onboarding-swaps.sql in the Supabase SQL Editor, then try again."
        : error.message
    );
  }

  // Everything below is a bonus: a failure here should never trap someone in onboarding.
  await Promise.allSettled(
    picks.map((pick) => upsertTitleRating(input.userId, pick, { stars: 5, isFavorite: true }))
  );

  let referrerAdded = false;
  if (input.referrer) {
    try {
      await addFriend(input.userId, input.referrer.id);
      referrerAdded = true;
    } catch (friendError) {
      referrerAdded = (friendError as Error).message.includes("already friends");
    }
  }

  if (!input.introduce) {
    await skipStarterFriends(input.userId);
    return { referrerAdded, requestPosted: false, swapStarted: false };
  }

  let requestPosted = false;
  try {
    await createPutMeOnRequest(input.userId, {
      prompt: buildRequestPrompt(picks),
      audience: "public",
      friendIds: [],
      genres: [],
      exampleFilms: picks
    });
    requestPosted = true;
  } catch {
    requestPosted = false;
  }

  let swapStarted = false;
  try {
    const state = await loadFilmSwap(input.userId, true);
    swapStarted = state.backendReady && (state.queued || state.swap != null);
  } catch {
    swapStarted = false;
  }

  return { referrerAdded, requestPosted, swapStarted };
}
