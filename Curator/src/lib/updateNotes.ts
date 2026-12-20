import AsyncStorage from "@react-native-async-storage/async-storage";

/** Bump this when the next Curator drop should land in inbox again. */
export const UPDATE_NOTES_VERSION = "2026-12-19-house-lights";

export type UpdateNote = {
  title: string;
  body: string;
};

export const UPDATE_NOTES: UpdateNote[] = [
  {
    title: "Film pages",
    body: "Tap any film for a cleaner page. Ratings show your stars next to the TMDB average, with the trailer one tap away."
  },
  {
    title: "Rankings",
    body: "Reordering your top 10 no longer reloads the list. Drop a film and it stays put."
  },
  {
    title: "Journal and Settings",
    body: "Your Journal reads like a ledger, filters sit quietly under the tabs, and Settings matches the rest of the house."
  },
  {
    title: "Your account",
    body: "Report or block anyone from their profile menu. Delete your account any time in Settings."
  }
];

export const UPDATE_NOTE_HOOK = "What's new";
export const UPDATE_NOTE_LINE =
  "Cleaner film pages, smoother rankings, a quieter Journal and Settings, plus report, block and account deletion.";

function storageKey(userId: string) {
  return `curator.update_notes.seen.${userId}`;
}

export async function hasSeenUpdateNotes(userId: string): Promise<boolean> {
  try {
    const seen = await AsyncStorage.getItem(storageKey(userId));
    return seen === UPDATE_NOTES_VERSION;
  } catch {
    return false;
  }
}

export async function markUpdateNotesSeen(userId: string) {
  await AsyncStorage.setItem(storageKey(userId), UPDATE_NOTES_VERSION);
}
