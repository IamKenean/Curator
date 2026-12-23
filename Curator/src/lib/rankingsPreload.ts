import { DEFAULT_RANKING_LIST_TYPE, type RankingListType } from "./rankingListTypes";
import {
  getUserRatingCount,
  isRankingsBackendReady,
  RANKINGS_UNLOCK_RATING_COUNT
} from "./titleRatings";
import { hasSavedState, saveState } from "./savedState";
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

const inflightByKey = new Map<string, Promise<UserRankingsSnapshot>>();

/** Key for useSavedState. */
export function rankingsKey(userId: string, listType: RankingListType) {
  return `rankings.${userId}.${listType}`;
}

export async function fetchUserRankingsSnapshot(
  targetUserId: string,
  listType: RankingListType,
  options: { readOnly?: boolean; currentUserId?: string } = {}
): Promise<UserRankingsSnapshot> {
  const { readOnly = false, currentUserId } = options;
  const ownerId = readOnly ? undefined : currentUserId;
  const [backendReady, customLists, rankings, ratingCount] = await Promise.all([
    isRankingsBackendReady(),
    getUserCustomRankingLists(targetUserId),
    getUserTop10(targetUserId, listType),
    ownerId ? getUserRatingCount(ownerId) : 0
  ]);

  return {
    backendReady,
    customLists,
    rankings,
    ratingCount,
    unlocked: !ownerId || ratingCount >= RANKINGS_UNLOCK_RATING_COUNT
  };
}

/** Loads your list ahead of the Rankings tab, so it opens ready. Does nothing once it has loaded this session. */
export async function preloadUserRankings(
  userId: string,
  listType: RankingListType = DEFAULT_RANKING_LIST_TYPE
): Promise<void> {
  if (!hasSavedState(rankingsKey(userId, listType))) {
    await loadOwnRankings(userId, listType).catch(() => undefined);
  }
}

/** Your own list. Joins a load that is already running, unless `fresh`: use that after changing the list. */
export function loadOwnRankings(
  userId: string,
  listType: RankingListType,
  { fresh = false }: { fresh?: boolean } = {}
): Promise<UserRankingsSnapshot> {
  const key = rankingsKey(userId, listType);
  const inflight = inflightByKey.get(key);
  if (inflight && !fresh) {
    return inflight;
  }
  const request: Promise<UserRankingsSnapshot> = fetchUserRankingsSnapshot(userId, listType, { currentUserId: userId })
    .then((snapshot) => (inflightByKey.get(key) === request ? saveState(key, snapshot) : snapshot))
    .finally(() => {
      if (inflightByKey.get(key) === request) {
        inflightByKey.delete(key);
      }
    });
  inflightByKey.set(key, request);
  return request;
}
