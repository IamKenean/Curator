import AsyncStorage from "@react-native-async-storage/async-storage";

/** Bump this when the next Curator drop should land in inbox again. */
export const UPDATE_NOTES_VERSION = "2026-12-24-coming-soon";

export type UpdateNote = {
  title: string;
  body: string;
};

export const UPDATE_NOTES: UpdateNote[] = [
  {
    title: "Forgot your password?",
    body: "Reset links work now. Ask for one on the sign-in screen and open it on your phone."
  },
  {
    title: "Keeping it friendly",
    body: "Tap the three dots to report a post. Settings has a list of people you blocked, in case you change your mind."
  },
  {
    title: "Your stills, uncovered",
    body: "Hold a film in your Top 10 to hide its poster and let the still have the whole card."
  },
  {
    title: "House lights",
    body: "Pages open faster, with a small line to read while the reel loads."
  }
];

export const UPDATE_NOTE_HOOK = "What's new";
export const UPDATE_NOTE_LINE =
  "Password resets, reporting and blocking, and faster pages.";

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
