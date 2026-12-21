import AsyncStorage from "@react-native-async-storage/async-storage";

/** Bump this when the next Curator drop should land in inbox again. */
export const UPDATE_NOTES_VERSION = "2026-12-21-search-and-swaps";

export type UpdateNote = {
  title: string;
  body: string;
};

export const UPDATE_NOTES: UpdateNote[] = [
  {
    title: "Search",
    body: "Home has a Search tab now. Look up any film and see how many people were put on to it and how many top 10s it sits in."
  },
  {
    title: "Put Me On",
    body: "A quieter tab, split into This week and Requests. Requests read like lines from a script, and asking is calmer to write."
  },
  {
    title: "Film swaps",
    body: "Swaps end on your own Sunday, a quiet partner can be skipped after two days, and new picks show up where you expect them."
  },
  {
    title: "Your profile",
    body: "Pin stills from films you love and hold to change the layout. Collect lines from the splash screen, or request one."
  },
  {
    title: "Notifications",
    body: "Get a push when a friend puts you on or you're matched for a film swap."
  },
  {
    title: "Faster all round",
    body: "Home opens on what you saw last, Rankings loads quicker and posters stay cached."
  }
];

export const UPDATE_NOTE_HOOK = "What's new";
export const UPDATE_NOTE_LINE =
  "Search on Home, a calmer Put Me On, smoother film swaps, profile stills and lines, and push notifications.";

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
