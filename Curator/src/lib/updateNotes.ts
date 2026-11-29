import AsyncStorage from "@react-native-async-storage/async-storage";

/** Bump this when the next Curator drop should land in inbox again. */
export const UPDATE_NOTES_VERSION = "2026-11-28-film-swap";

export type UpdateNote = {
  title: string;
  body: string;
};

export const UPDATE_NOTES: UpdateNote[] = [
  {
    title: "Film swap",
    body: "Trade three favorites with a stranger each week (Sun–Sun). Match from the inbox, pick what to watch, respond, then rate when you've seen it."
  },
  {
    title: "Onboarding",
    body: "New users pick their top three, get an app-wide Put Me On, and can say who sent them. Existing accounts see it once."
  },
  {
    title: "Inbox",
    body: "Swap films land next to normal recs with a slate Swap tag. Tap the swap card to pick films or respond — no hop to Put Me On."
  },
  {
    title: "Put Me On",
    body: "A compact swap strip sits at the top for status. The full hand and respond sheet stay on Home."
  }
];

export const UPDATE_NOTE_HOOK = "What's new";
export const UPDATE_NOTE_LINE = "Weekly film swaps are live. Deal a hand, pick what to watch, respond from the inbox.";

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
