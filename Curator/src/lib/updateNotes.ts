import AsyncStorage from "@react-native-async-storage/async-storage";

/** Bump this when the next Curator drop should land in inbox again. */
export const UPDATE_NOTES_VERSION = "2026-12-24-coming-soon";

export type UpdateNote = {
  title: string;
  body: string;
};

export const UPDATE_NOTES: UpdateNote[] = [
  // TestFlight only: take this one out of the build that goes to App Review.
  {
    title: "Coming soon to a phone near you",
    body: "Curator is almost ready for its premiere on the App Store. You got in for the preview screening, so save your friends a seat."
  },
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
  "Curator is coming soon. Places, everyone.";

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
