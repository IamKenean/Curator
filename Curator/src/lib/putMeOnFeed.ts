import { getBlockedUserIds } from "./moderation";
import type { UserProfile } from "../types";
import { trustScoreToPercent } from "./ratings";
import { isMockDataEnabled } from "./mockDataSettings";
import { supabase } from "./supabase";
import { getDiscoveryTitlePool } from "./tmdb";
import {
  fetchVisibleOpenPutMeOnRequests,
  getUserPutMeOnRequests,
  isPutMeOnBackendReady,
  isPutMeOnRequestVisibleToViewer,
  toActivePutMeOnRequest,
  toPutMeOnRequest,
  type ActivePutMeOnRequest,
  type PutMeOnRequest
} from "./putMeOnRequests";

export type GenreGauntlet = {
  id: string;
  label: string;
  title: string;
  subtitle: string;
  daysLeft: number;
  posters: import("../types").TmdbSearchResult[];
};

export type LeaderboardEntry = {
  rank: number;
  user: UserProfile;
  badge: string;
  trustPercent: number;
  responseCount: number;
  responsesToYou: number;
};

export type PutMeOnFeed = {
  yourRequests: ActivePutMeOnRequest[];
  openRequests: PutMeOnRequest[];
  gauntlet: GenreGauntlet | null;
  leaderboard: LeaderboardEntry[];
  backendReady: boolean;
};

export type PutMeOnSort = "most_responses" | "ending_soon";

function isMissingRpc(error: { message?: string; code?: string }) {
  const message = (error.message ?? "").toLowerCase();
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    message.includes("could not find the function") ||
    message.includes("does not exist")
  );
}

function badgeForRank(rank: number) {
  if (rank === 1) {
    return "Top responder";
  }
  if (rank === 2) {
    return "Runner up";
  }
  if (rank === 3) {
    return "On the board";
  }
  return `#${rank}`;
}

function pick(pool: import("../types").TmdbSearchResult[], start: number, count: number) {
  const picks: import("../types").TmdbSearchResult[] = [];
  for (let index = 0; index < count; index += 1) {
    picks.push(pool[(start + index) % pool.length]);
  }
  return picks;
}

function buildMockGauntlet(pool: import("../types").TmdbSearchResult[]): GenreGauntlet {
  return {
    id: "gauntlet-horror",
    label: "Genre Gauntlet",
    title: "Horror Gauntlet",
    subtitle: "Best horror rec wins",
    daysLeft: 5,
    posters: pick(pool, 16, 4)
  };
}

type LeaderboardRow = {
  friend_id: string;
  username: string;
  avatar_url: string | null;
  trust_score: number;
  response_count: number;
  responses_to_you: number;
};

async function fetchPutMeOnLeaderboard(currentUserId: string): Promise<LeaderboardEntry[]> {
  const { data, error } = await supabase.rpc("get_put_me_on_leaderboard", {
    p_user_id: currentUserId
  });

  if (error) {
    if (isMissingRpc(error)) {
      return [];
    }
    throw error;
  }

  return ((data ?? []) as LeaderboardRow[]).map((row, index) => {
    const rank = index + 1;
    return {
      rank,
      user: {
        id: row.friend_id,
        username: row.username,
        avatar_url: row.avatar_url,
        created_at: ""
      },
      badge: badgeForRank(rank),
      trustPercent: trustScoreToPercent(Number(row.trust_score)),
      responseCount: Number(row.response_count),
      responsesToYou: Number(row.responses_to_you)
    };
  });
}

export async function getPutMeOnFeed(currentUserId: string, friends: UserProfile[]): Promise<PutMeOnFeed> {
  const pool = await getDiscoveryTitlePool();
  const backendReady = await isPutMeOnBackendReady();

  const yourStored = await getUserPutMeOnRequests(currentUserId);
  const yourRequests = yourStored.map(toActivePutMeOnRequest);

  const ownersById = new Map(friends.map((friend) => [friend.id, friend]));
  const openRequests: PutMeOnRequest[] = [];

  if (backendReady) {
    const [allOpenStored, blockedIds] = await Promise.all([
      fetchVisibleOpenPutMeOnRequests(currentUserId),
      getBlockedUserIds(currentUserId)
    ]);
    const friendOpenStored = allOpenStored.filter((request) => !blockedIds.has(request.owner_id));
    const missingOwnerIds = [
      ...new Set(friendOpenStored.map((request) => request.owner_id).filter((ownerId) => !ownersById.has(ownerId)))
    ];

    if (missingOwnerIds.length > 0) {
      const { data: users, error } = await supabase.from("users").select("*").in("id", missingOwnerIds);
      if (error) {
        throw error;
      }

      for (const user of users ?? []) {
        ownersById.set(user.id, user as UserProfile);
      }
    }

    for (const request of friendOpenStored) {
      if (!isPutMeOnRequestVisibleToViewer(request, currentUserId)) {
        continue;
      }

      const owner = ownersById.get(request.owner_id);
      if (!owner) {
        continue;
      }

      openRequests.push(toPutMeOnRequest(request, owner));
    }
  }

  openRequests.sort((a, b) => b.responseCount - a.responseCount);

  const useMockData = isMockDataEnabled();
  let leaderboard: LeaderboardEntry[] = [];

  if (backendReady) {
    try {
      leaderboard = await fetchPutMeOnLeaderboard(currentUserId);
    } catch {
      leaderboard = [];
    }
  }

  return {
    yourRequests,
    openRequests,
    backendReady,
    gauntlet: useMockData ? buildMockGauntlet(pool) : null,
    leaderboard
  };
}

export { MAX_PUT_ME_ON_RESPONSES, MAX_USER_PUT_ME_ON_REQUESTS } from "./putMeOnRequests";
