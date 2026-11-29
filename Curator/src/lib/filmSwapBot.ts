import type { TmdbSearchResult } from "../types";
import { joinFilmSwapWithPicks } from "./filmSwaps";
import { getOnboardingFilmGrid, ONBOARDING_PICK_COUNT, slimPick } from "./onboarding";
import { supabase } from "./supabase";

/** Dev only: drives @curator_swapbot from supabase/dev-film-swaps.sql so the loop can be tested solo. */

export const SWAP_BOT_USERNAME = "curator_swapbot";

export type SwapBotResponseMode = "rate" | "save" | "seen_all";

function botError(error: { message?: string; code?: string }) {
  const missing = error.code === "PGRST202" || error.code === "42883";
  return new Error(missing ? "Run supabase/dev-film-swaps.sql first." : error.message ?? "Swap bot failed.");
}

function shuffled<T>(items: T[]) {
  return [...items].sort(() => Math.random() - 0.5);
}

/** Queues the bot with random popular picks, then joins with your saved picks so you're paired at once. */
export async function devMatchWithSwapBot(userId: string, myPicks: TmdbSearchResult[]) {
  if (myPicks.length === 0) {
    throw new Error("Deal a hand first (Join card in the inbox), or redo onboarding.");
  }

  const mine = new Set(myPicks.map((pick) => pick.id));
  const grid = await getOnboardingFilmGrid();
  const botPicks = shuffled(grid.filter((film) => !mine.has(film.id)))
    .slice(0, ONBOARDING_PICK_COUNT)
    .map(slimPick);

  const { error } = await supabase.rpc("dev_queue_swap_bot", { p_picks: botPicks });
  if (error) {
    throw botError(error);
  }

  const state = await joinFilmSwapWithPicks(userId, myPicks);
  if (!state.swap) {
    throw new Error("Bot was queued but no swap was created.");
  }
  if (state.swap.partner.username !== SWAP_BOT_USERNAME) {
    throw new Error(`Still showing your ${state.swap.status} swap with @${state.swap.partner.username}. Re-run dev-film-swaps.sql.`);
  }
}

export async function devSwapBotRespond(mode: SwapBotResponseMode) {
  const { error } = await supabase.rpc("dev_swap_bot_respond", { p_mode: mode });
  if (error) {
    throw botError(error);
  }
}

/** The bot recommends a random popular film on your newest Put Me On request. */
export async function devSwapBotReplyPutMeOn() {
  const [film] = shuffled(await getOnboardingFilmGrid());
  if (!film) {
    throw new Error("Couldn't load a film from TMDB.");
  }

  const { error } = await supabase.rpc("dev_swap_bot_reply_put_me_on", {
    p_tmdb_id: film.id,
    p_media_type: film.media_type
  });
  if (error) {
    throw botError(error);
  }
}
