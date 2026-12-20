import { getBlockedUserIds } from "./moderation";
import { supabase } from "./supabase";
import type { Friendship, UserProfile } from "../types";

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
}

export async function sendFriendRequest(currentUserId: string, friendId: string) {
  return addFriend(currentUserId, friendId);
}

export async function getFriendships(currentUserId: string): Promise<Friendship[]> {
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
