import AsyncStorage from "@react-native-async-storage/async-storage";
import type { MediaType } from "../types";
import { supabase } from "./supabase";

export const PROFILE_BACKDROP_SLOTS = 3;
export const PROFILE_QUOTE_MAX_LENGTH = 200;
/** Lines picked from the splash list can be longer: dialogue keeps its ((Speaker)) marks. */
const STORED_QUOTE_MAX_LENGTH = 600;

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

/** How the stills are arranged at the top of a profile. */
export type ProfileStillLayout = "triptych" | "wide" | "pair" | "quote" | "feature";

export const PROFILE_STILL_LAYOUTS: { layout: ProfileStillLayout; label: string; slots: number }[] = [
  { layout: "triptych", label: "Three stills", slots: 3 },
  { layout: "wide", label: "One wide still", slots: 1 },
  { layout: "pair", label: "Two side by side", slots: 2 },
  { layout: "quote", label: "Still and a line", slots: 1 },
  { layout: "feature", label: "One big, two small", slots: 3 }
];

export function slotsForLayout(layout: ProfileStillLayout) {
  return PROFILE_STILL_LAYOUTS.find((option) => option.layout === layout)?.slots ?? PROFILE_BACKDROP_SLOTS;
}

export type ProfileShowcase = {
  layout: ProfileStillLayout;
  slots: ProfileBackdrops;
  /** Line shown on the "quote" layout, credited to the first still's film. */
  quote: string | null;
  /** English translation of that line, when it was picked from a translated splash line. */
  quoteTranslation: string | null;
};

export const EMPTY_SHOWCASE: ProfileShowcase = {
  layout: "triptych",
  slots: [null, null, null],
  quote: null,
  quoteTranslation: null
};

function storageKey(userId: string) {
  return `curator.profileBackdrops.v1.${userId}`;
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

function parseSlots(value: unknown): ProfileBackdrops {
  const rows = Array.isArray(value) ? value : [];
  return [parseSlot(rows[0]), parseSlot(rows[1]), parseSlot(rows[2])];
}

function cleanQuote(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const text = value.replace(/\s+/g, " ").trim().slice(0, STORED_QUOTE_MAX_LENGTH);
  return text || null;
}

/**
 * Stored shape in users.profile_backdrops: the original 3-slot array, with
 * `layout` and `quote` as extra keys on a v2 object. Plain arrays are v1 (three stills).
 */
function normalize(value: unknown): ProfileShowcase {
  if (Array.isArray(value)) {
    return { layout: "triptych", slots: parseSlots(value), quote: null, quoteTranslation: null };
  }
  if (!value || typeof value !== "object") {
    return EMPTY_SHOWCASE;
  }
  const row = value as { layout?: unknown; slots?: unknown; quote?: unknown; quoteTranslation?: unknown };
  const layout = PROFILE_STILL_LAYOUTS.some((option) => option.layout === row.layout)
    ? (row.layout as ProfileStillLayout)
    : "triptych";
  const quote = cleanQuote(row.quote);
  return {
    layout,
    slots: parseSlots(row.slots),
    quote,
    quoteTranslation: quote ? cleanQuote(row.quoteTranslation) : null
  };
}

async function readLocal(userId: string): Promise<ProfileShowcase> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    return raw ? normalize(JSON.parse(raw)) : EMPTY_SHOWCASE;
  } catch {
    return EMPTY_SHOWCASE;
  }
}

async function writeLocal(userId: string, showcase: ProfileShowcase) {
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(showcase));
}

export async function getProfileShowcase(userId: string): Promise<ProfileShowcase> {
  const local = await readLocal(userId);

  try {
    const { data, error } = await supabase.from("users").select("profile_backdrops").eq("id", userId).maybeSingle();
    if (error) {
      if (!isMissingColumn(error)) {
        return local;
      }
    } else if (data && "profile_backdrops" in data) {
      const stored = (data as { profile_backdrops?: unknown }).profile_backdrops;
      // Column just added: stills saved on this phone before then are the only copy, so upload them.
      const ownProfile = (await supabase.auth.getSession()).data.session?.user.id === userId;
      if (stored == null && ownProfile && local.slots.some(Boolean)) {
        return saveShowcase(userId, {}).catch(() => local);
      }
      const parsed = normalize(stored);
      await writeLocal(userId, parsed);
      return parsed;
    }
  } catch {
    // Keep whatever this device already has.
  }

  return local;
}

async function saveShowcase(userId: string, patch: Partial<ProfileShowcase>): Promise<ProfileShowcase> {
  const next = { ...(await readLocal(userId)), ...patch };
  await writeLocal(userId, next);

  // v1 builds read an array here, so keep the triptych as a plain array until a v2 feature is used.
  const stored = next.layout === "triptych" && !next.quote ? next.slots : next;
  const { error } = await supabase.from("users").update({ profile_backdrops: stored }).eq("id", userId);
  if (error && !isMissingColumn(error)) {
    throw new Error(error.message);
  }

  return next;
}

export async function setProfileBackdropSlot(
  userId: string,
  index: number,
  slot: ProfileBackdropSlot | null
): Promise<ProfileShowcase> {
  if (index < 0 || index >= PROFILE_BACKDROP_SLOTS) {
    throw new Error("That still slot does not exist.");
  }

  const current = await readLocal(userId);
  const slots = [...current.slots] as ProfileBackdrops;
  slots[index] = slot;
  // A line belongs to the first still's film, so it goes when that film changes.
  const filmChanged = index === 0 && current.slots[0]?.tmdbId !== slot?.tmdbId;
  return saveShowcase(userId, filmChanged ? { slots, quote: null, quoteTranslation: null } : { slots });
}

export function setProfileStillLayout(userId: string, layout: ProfileStillLayout) {
  return saveShowcase(userId, { layout });
}

export function setProfileQuote(userId: string, quote: string | null, translation: string | null = null) {
  const text = cleanQuote(quote);
  return saveShowcase(userId, { quote: text, quoteTranslation: text ? cleanQuote(translation) : null });
}

export function hasProfileBackdrops(showcase: ProfileShowcase) {
  return showcase.slots.slice(0, slotsForLayout(showcase.layout)).some(Boolean);
}

const LAYOUT_TIP_KEY = "curator.profile.layoutTip.v1";

/** The "Hold to change layout" note shows until the first hold, like the Rankings backdrop note. */
export async function hasSeenProfileLayoutTip(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(LAYOUT_TIP_KEY)) === "1";
  } catch {
    return false;
  }
}

export async function markProfileLayoutTipSeen(): Promise<void> {
  await AsyncStorage.setItem(LAYOUT_TIP_KEY, "1");
}

const BIO_TIP_KEY = "curator.profile.bioTip.v1";

/** The "*Tap to add a bio" note on your own profile shows until tapped once. */
export async function hasSeenBioTip(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(BIO_TIP_KEY)) === "1";
  } catch {
    return false;
  }
}

export async function markBioTipSeen(): Promise<void> {
  await AsyncStorage.setItem(BIO_TIP_KEY, "1");
}
