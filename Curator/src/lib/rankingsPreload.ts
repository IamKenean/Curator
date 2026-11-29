import { DEFAULT_RANKING_LIST_TYPE, type RankingListType } from "./rankingListTypes";
import {
  getUserRatingCount,
  isRankingsBackendReady,
  isRankingsUnlocked
} from "./titleRatings";
import { getUserCustomRankingLists } from "./userRankingLists";
import { getUserTop10 } from "./userRankings";
import type { UserRanking, UserRankingListMeta } from "../types";

export type UserRankingsSnapshot = {
  backendReady: boolean;
  customLists: UserRankingListMeta[];
  rankings: UserRanking[];
  ratingCount: number;
  unlocked: boolean;
};

type CacheEntry = {
  snapshot: UserRankingsSnapshot;
  loadedAt: number;
};

const cacheByKey = new Map<string, CacheEntry>();
const inflightByKey = new Map<string, Promise<UserRankingsSnapshot>>();

function cacheKey(userId: string, listType: RankingListType) {
  return `${userId}:${listType}`;
}

export async function fetchUserRankingsSnapshot(
  targetUserId: string,
  listType: RankingListType,
  options: { readOnly?: boolean; currentUserId?: string } = {}
): Promise<UserRankingsSnapshot> {
  const { readOnly = false, currentUserId } = options;
  const ready = await isRankingsBackendReady();
  const [customLists, rankings] = await Promise.all([
    getUserCustomRankingLists(targetUserId),
    getUserTop10(targetUserId, listType)
  ]);

  if (readOnly || !currentUserId) {
    return {
      backendReady: ready,
      customLists,
      rankings,
      ratingCount: 0,
      unlocked: true
    };
  }

  const [ratingCount, unlocked] = await Promise.all([
    getUserRatingCount(currentUserId),
    isRankingsUnlocked(currentUserId)
  ]);

  return {
    backendReady: ready,
    customLists,
    rankings,
    ratingCount,
    unlocked
  };
}

export function peekUserRankingsCache(userId: string, listType: RankingListType) {
  return cacheByKey.get(cacheKey(userId, listType))?.snapshot ?? null;
}

export function setUserRankingsCache(
  userId: string,
  listType: RankingListType,
  snapshot: UserRankingsSnapshot
) {
  cacheByKey.set(cacheKey(userId, listType), {
    snapshot,
    loadedAt: Date.now()
  });
}

export function invalidateUserRankingsCache(userId?: string) {
  if (!userId) {
    cacheByKey.clear();
    inflightByKey.clear();
    return;
  }

  for (const key of cacheByKey.keys()) {
    if (key.startsWith(`${userId}:`)) {
      cacheByKey.delete(key);
      inflightByKey.delete(key);
    }
  }
}

export async function preloadUserRankings(
  userId: string,
  listType: RankingListType = DEFAULT_RANKING_LIST_TYPE
) {
  const key = cacheKey(userId, listType);
  const cached = cacheByKey.get(key);
  if (cached) {
    return cached.snapshot;
  }

  const inflight = inflightByKey.get(key);
  if (inflight) {
    return inflight;
  }

  const promise = fetchUserRankingsSnapshot(userId, listType, { currentUserId: userId })
    .then((snapshot) => {
      setUserRankingsCache(userId, listType, snapshot);
      inflightByKey.delete(key);
      return snapshot;
    })
    .catch((error) => {
      inflightByKey.delete(key);
      throw error;
    });

  inflightByKey.set(key, promise);
  return promise;
}
