import AsyncStorage from "@react-native-async-storage/async-storage";
import { getBlockedUserIds } from "./moderation";
import { supabase } from "./supabase";
import type { Friendship, UserProfile } from "../types";

/** docs/privacy.html, published as index.html on the gh-pages branch. */
export const PRIVACY_URL = "https://iamkenean.github.io/Curator/";

/** Shown at sign-up and in Settings. Keep it true: it describes the read policies and instant-friends.sql. */
export const WHO_CAN_SEE_YOU =
  "Everyone on Curator can see your profile. Anyone can add you as a friend without asking, and friends see your ratings, notes and rankings.";

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const { data, error } = await supabase.from("users").select("*").eq("id", userId).maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

export async function searchUsers(username: string, currentUserId: string): Promise<UserProfile[]> {
  const trimmed = username.trim();
  if (trimmed.length < 2) {
    return [];
  }

  const { data, error } = await supabase
    .from("users")
    .select("*")
    .ilike("username", `%${trimmed}%`)
    .neq("id", currentUserId)
    .limit(20);

  if (error) {
    throw error;
  }

  const blockedIds = await getBlockedUserIds(currentUserId);
  return (data ?? []).filter((profile) => !blockedIds.has(profile.id));
}

function friendshipPairFilter(currentUserId: string, friendId: string) {
  return `and(user_id.eq.${currentUserId},friend_id.eq.${friendId}),and(user_id.eq.${friendId},friend_id.eq.${currentUserId})`;
}

/** Adding a person writes an accepted row both can see. No request / accept step. */
export async function addFriend(currentUserId: string, friendId: string) {
  const { data: existing, error: existingError } = await supabase
    .from("friendships")
    .select("id, status")
    .or(friendshipPairFilter(currentUserId, friendId))
    .maybeSingle();

  if (existingError) {
    throw existingError;
  }

  if (existing?.status === "accepted") {
    throw new Error("You are already friends with this user.");
  }

  if (existing) {
    const { error } = await supabase.from("friendships").update({ status: "accepted" }).eq("id", existing.id);
    if (error) {
      throw error;
    }
    friendshipsInFlight = null;
    return;
  }

  const { error } = await supabase.from("friendships").insert({
    user_id: currentUserId,
    friend_id: friendId,
    status: "accepted"
  });

  if (error) {
    throw error;
  }
  friendshipsInFlight = null;
}

export async function sendFriendRequest(currentUserId: string, friendId: string) {
  return addFriend(currentUserId, friendId);
}

let friendshipsInFlight: { userId: string; request: Promise<Friendship[]> } | null = null;

/** Every tab asks for this at launch, so calls made at the same moment share one request. */
export function getFriendships(currentUserId: string): Promise<Friendship[]> {
  if (friendshipsInFlight?.userId === currentUserId) {
    return friendshipsInFlight.request;
  }
  const request = fetchFriendships(currentUserId).finally(() => {
    if (friendshipsInFlight?.request === request) {
      friendshipsInFlight = null;
    }
  });
  friendshipsInFlight = { userId: currentUserId, request };
  return request;
}

async function fetchFriendships(currentUserId: string): Promise<Friendship[]> {
  const { data, error } = await supabase
    .from("friendships")
    .select("*")
    .or(`user_id.eq.${currentUserId},friend_id.eq.${currentUserId}`)
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  const rows = (data ?? []) as Friendship[];
  const pendingIds = rows.filter((row) => row.status === "pending").map((row) => row.id);
  if (pendingIds.length > 0) {
    await supabase.from("friendships").update({ status: "accepted" }).in("id", pendingIds);
  }

  const userIds = [...new Set(rows.flatMap((row) => [row.user_id, row.friend_id]))];
  const { data: users, error: usersError } = await supabase.from("users").select("*").in("id", userIds);

  if (usersError) {
    throw usersError;
  }

  const usersById = new Map((users ?? []).map((user) => [user.id, user]));

  return rows.map((row) => ({
    ...row,
    status: "accepted" as const,
    user: usersById.get(row.user_id),
    friend: usersById.get(row.friend_id)
  }));
}

export function getOtherUser(friendship: Friendship, currentUserId: string): UserProfile | undefined {
  return friendship.user_id === currentUserId ? friendship.friend : friendship.user;
}

export type FriendshipState = "none" | "accepted";

export function getFriendshipState(friendships: Friendship[], currentUserId: string, targetUserId: string): FriendshipState {
  const connected = friendships.some(
    (friendship) =>
      (friendship.user_id === currentUserId && friendship.friend_id === targetUserId) ||
      (friendship.friend_id === currentUserId && friendship.user_id === targetUserId)
  );
  return connected ? "accepted" : "none";
}

const STARTER_FRIENDS_KEY = "curator.starterFriends.v1.";

/** They said no to being introduced at setup: never add starter friends for them. */
export async function skipStarterFriends(userId: string) {
  await AsyncStorage.setItem(`${STARTER_FRIENDS_KEY}${userId}`, "1").catch(() => undefined);
}

/**
 * First run with no friends: adds the most active people on Curator, once per account,
 * so the feed isn't empty. Returns how many were added. Never runs again after that,
 * so removing everyone later doesn't bring them back.
 */
export async function addStarterFriendsOnce(userId: string): Promise<number> {
  const key = `${STARTER_FRIENDS_KEY}${userId}`;
  if ((await AsyncStorage.getItem(key).catch(() => null)) === "1") {
    return 0;
  }
  const { data, error } = await supabase.rpc("add_starter_friends", { p_limit: 8 });
  if (error) {
    // supabase/starter-friends.sql not run yet: try again next launch.
    return 0;
  }
  friendshipsInFlight = null;
  await AsyncStorage.setItem(key, "1").catch(() => undefined);
  return typeof data === "number" ? data : 0;
}
