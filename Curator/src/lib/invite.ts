import { Share } from "react-native";

const INVITE_URL = process.env.EXPO_PUBLIC_INVITE_URL?.trim() ?? "";

export function buildInviteMessage(username?: string | null) {
  const handle = username ? `@${username}` : "my username";
  const lines = [
    "Get on Curator with me. Pick your 3 favorite films and strangers put you on to new ones.",
    `When it asks who sent you, search ${handle}.`
  ];

  if (INVITE_URL) {
    lines.push(INVITE_URL);
  }

  return lines.join("\n");
}

export async function shareCuratorInvite(username?: string | null) {
  await Share.share({ message: buildInviteMessage(username) });
}
