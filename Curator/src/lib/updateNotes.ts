import AsyncStorage from "@react-native-async-storage/async-storage";

/** Bump this when the next Curator drop should land in inbox again. */
export const UPDATE_NOTES_VERSION = "2026-11-29-rankings-pmo";

export type UpdateNote = {
  title: string;
  body: string;
};

export const UPDATE_NOTES: UpdateNote[] = [
  {
    title: "Rankings",
    body: "Hold a row to reorder your top 10 cleanly. Long-press a still to change the backdrop — a one-time tip shows how."
  },
  {
    title: "Put Me On",
    body: "Your request mosaic fills as people answer. Put-ons show with a red outline inline next to your example films."
  },
  {
    title: "Inbox",
    body: "Replies to your request get a PMO badge. Tap one to see the original prompt and who put you on."
  },
  {
    title: "Film swap",
    body: "Weekly swaps stay in inbox. The Put Me On strip is quieter so status doesn't shout while you wait."
  }
];

export const UPDATE_NOTE_HOOK = "What's new";
export const UPDATE_NOTE_LINE =
  "Rankings drag is smoother, Put Me On mosaics fill in, and request replies land in inbox with context.";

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
