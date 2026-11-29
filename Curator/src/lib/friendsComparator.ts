import { getUserPutMeOnRequests, isPutMeOnRequestOpen } from "./putMeOnRequests";
import { TRUST_EARLY_COUNT, trustPhraseFromPercent } from "./ratings";
import { supabase } from "./supabase";
import type { MediaType, TmdbSearchResult } from "../types";

export const COMPARATOR_PAGE_LIMIT = 5;
const RATING_FLOOR = 4;

export type ComparatorTrust = {
  percent: number | null;
  totalRecs: number;
};

export type ComparatorFriend = {
  id: string;
  username: string;
  avatar_url: string | null;
};

export type ComparatorCandidate = {
  key: string;
  tmdb_id: number;
  media_type: MediaType;
  tmdb?: TmdbSearchResult;
  friend: ComparatorFriend;
  kind: "rated" | "put_me_on";
  rating: number | null;
  note: string | null;
  trustPercent: number | null;
  totalRecs: number;
};

export type FriendsComparatorPage = {
  key: string;
  tmdb_id: number;
  media_type: MediaType;
  tmdb?: TmdbSearchResult;
  friend: ComparatorFriend;
  kind: "rated" | "put_me_on";
  rating: number | null;
  note: string | null;
  trustLine: "Close" | "Reads you" | null;
};

type RatedRow = {
  user_id: string;
  tmdb_id: number;
  media_type: MediaType;
  rating_value: number;
  notes: string | null;
};

function titleKey(tmdbId: number, mediaType: MediaType) {
  return `${mediaType}-${tmdbId}`;
}

function candidateKey(friendId: string, tmdbId: number, mediaType: MediaType, kind: ComparatorCandidate["kind"]) {
  return `${kind}:${friendId}:${titleKey(tmdbId, mediaType)}`;
}

export function isCloseTrust(percent: number | null, totalRecs: number) {
  if (percent == null) {
    return false;
  }
  if (totalRecs < TRUST_EARLY_COUNT) {
    return false;
  }
  return percent >= 75;
}

export function comparatorTrustLine(percent: number | null, totalRecs: number): FriendsComparatorPage["trustLine"] {
  if (!isCloseTrust(percent, totalRecs)) {
    return null;
  }
  const phrase = trustPhraseFromPercent(percent, totalRecs);
  if (phrase === "Reads you" || phrase === "Close") {
    return phrase;
  }
  return null;
}

function laneOf(candidate: ComparatorCandidate) {
  const close = isCloseTrust(candidate.trustPercent, candidate.totalRecs);
  if (candidate.kind === "rated") {
    return close ? 1 : 2;
  }
  return close ? 3 : 4;
}

export function compareComparatorCandidates(left: ComparatorCandidate, right: ComparatorCandidate) {
  const laneDiff = laneOf(left) - laneOf(right);
  if (laneDiff !== 0) {
    return laneDiff;
  }

  if (left.kind === "rated" && right.kind === "rated") {
    const ratingDiff = (right.rating ?? 0) - (left.rating ?? 0);
    if (ratingDiff !== 0) {
      return ratingDiff;
    }
  }

  return (right.trustPercent ?? -1) - (left.trustPercent ?? -1);
}

function toPage(candidate: ComparatorCandidate): FriendsComparatorPage {
  return {
    key: candidate.key,
    tmdb_id: candidate.tmdb_id,
    media_type: candidate.media_type,
    tmdb: candidate.tmdb,
    friend: candidate.friend,
    kind: candidate.kind,
    rating: candidate.kind === "rated" ? candidate.rating : null,
    note: candidate.note,
    trustLine: comparatorTrustLine(candidate.trustPercent, candidate.totalRecs)
  };
}

function applyTrust(candidate: Omit<ComparatorCandidate, "trustPercent" | "totalRecs">, trust: ComparatorTrust): ComparatorCandidate {
  return {
    ...candidate,
    trustPercent: trust.percent,
    totalRecs: trust.totalRecs
  };
}

export function attachComparatorTrust(
  candidates: Omit<ComparatorCandidate, "trustPercent" | "totalRecs">[],
  trustByFriendId: Record<string, ComparatorTrust>
): ComparatorCandidate[] {
  return candidates.map((candidate) =>
    applyTrust(candidate, trustByFriendId[candidate.friend.id] ?? { percent: null, totalRecs: 0 })
  );
}

export function selectComparatorPages(
  candidates: ComparatorCandidate[],
  options?: { friendId?: string | null; limit?: number }
): FriendsComparatorPage[] {
  const friendId = options?.friendId;
  const limit = options?.limit ?? COMPARATOR_PAGE_LIMIT;
  const scoped = friendId ? candidates.filter((candidate) => candidate.friend.id === friendId) : candidates;
  const ranked = [...scoped].sort(compareComparatorCandidates);
  const winners = new Map<string, ComparatorCandidate>();

  for (const candidate of ranked) {
    const key = titleKey(candidate.tmdb_id, candidate.media_type);
    const existing = winners.get(key);
    if (!existing || compareComparatorCandidates(candidate, existing) < 0) {
      winners.set(key, candidate);
    }
  }

  return [...winners.values()].sort(compareComparatorCandidates).slice(0, limit).map(toPage);
}

async function loadSeenKeys(userId: string) {
  const keys = new Set<string>();
  const { data, error } = await supabase.from("title_ratings").select("tmdb_id, media_type").eq("user_id", userId);

  if (!error) {
    for (const row of data ?? []) {
      keys.add(titleKey(Number(row.tmdb_id), row.media_type === "tv" ? "tv" : "movie"));
    }
  }

  return keys;
}

async function loadFriendTitleRatings(friendIds: string[]): Promise<RatedRow[]> {
  if (friendIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from("title_ratings")
    .select("user_id, tmdb_id, media_type, rating_value")
    .in("user_id", friendIds)
    .gte("rating_value", RATING_FLOOR)
    .limit(160);

  if (error || !data) {
    return [];
  }

  return data.map((row) => ({
    user_id: String(row.user_id),
    tmdb_id: Number(row.tmdb_id),
    media_type: row.media_type === "tv" ? "tv" : "movie",
    rating_value: Number(row.rating_value),
    notes: null
  }));
}

async function loadFriendRecRatings(friendIds: string[]): Promise<RatedRow[]> {
  if (friendIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from("ratings")
    .select("user_id, rating_value, notes, recommendation_id")
    .in("user_id", friendIds)
    .gte("rating_value", RATING_FLOOR)
    .limit(120);

  if (error || !data || data.length === 0) {
    return [];
  }

  const recIds = [...new Set(data.map((row) => String(row.recommendation_id)))];
  const { data: recs, error: recError } = await supabase
    .from("recommendations")
    .select("id, tmdb_id, media_type, status")
    .in("id", recIds);

  if (recError || !recs) {
    return [];
  }

  const recById = new Map(recs.map((row) => [String(row.id), row as { tmdb_id: number; media_type: MediaType; status: string }]));

  return data.flatMap((row) => {
    const rec = recById.get(String(row.recommendation_id));
    if (!rec || rec.status === "pending") {
      return [];
    }
    return [
      {
        user_id: String(row.user_id),
        tmdb_id: Number(rec.tmdb_id),
        media_type: rec.media_type === "tv" ? "tv" : "movie",
        rating_value: Number(row.rating_value),
        notes: typeof row.notes === "string" ? row.notes : null
      }
    ];
  });
}

function mergeRatedRows(titleRows: RatedRow[], recRows: RatedRow[]) {
  const merged = new Map<string, RatedRow>();

  for (const row of [...titleRows, ...recRows]) {
    const key = `${row.user_id}:${titleKey(row.tmdb_id, row.media_type)}`;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, row);
      continue;
    }
    existing.rating_value = Math.max(existing.rating_value, row.rating_value);
    existing.notes = existing.notes?.trim() || row.notes;
  }

  return [...merged.values()];
}

async function loadSettledPutMeOnPicks(userId: string, friendById: Map<string, ComparatorFriend>) {
  try {
    const requests = await getUserPutMeOnRequests(userId);
    const picks: Omit<ComparatorCandidate, "trustPercent" | "totalRecs">[] = [];

    for (const request of requests) {
      if (isPutMeOnRequestOpen(request)) {
        continue;
      }

      for (const response of request.responses) {
        const friend = friendById.get(response.from_user_id);
        if (!friend) {
          continue;
        }
        picks.push({
          key: candidateKey(friend.id, response.tmdb_id, response.media_type, "put_me_on"),
          tmdb_id: response.tmdb_id,
          media_type: response.media_type,
          tmdb: response.tmdb,
          friend,
          kind: "put_me_on",
          rating: null,
          note: null
        });
      }
    }

    return picks;
  } catch {
    return [];
  }
}

export async function loadFriendsComparatorCandidates(
  userId: string,
  friends: ComparatorFriend[],
  trustByFriendId: Record<string, ComparatorTrust>
): Promise<ComparatorCandidate[]> {
  const friendById = new Map(friends.filter((friend) => friend.id && friend.id !== userId).map((friend) => [friend.id, friend]));
  const friendIds = [...friendById.keys()];

  const [seen, titleRows, recRows, putMeOn] = await Promise.all([
    loadSeenKeys(userId),
    loadFriendTitleRatings(friendIds),
    loadFriendRecRatings(friendIds),
    loadSettledPutMeOnPicks(userId, friendById)
  ]);

  const rated: Omit<ComparatorCandidate, "trustPercent" | "totalRecs">[] = [];

  for (const row of mergeRatedRows(titleRows, recRows)) {
    if (seen.has(titleKey(row.tmdb_id, row.media_type))) {
      continue;
    }
    const friend = friendById.get(row.user_id);
    if (!friend) {
      continue;
    }
    rated.push({
      key: candidateKey(friend.id, row.tmdb_id, row.media_type, "rated"),
      tmdb_id: row.tmdb_id,
      media_type: row.media_type,
      friend,
      kind: "rated",
      rating: row.rating_value,
      note: row.notes?.trim() || null
    });
  }

  const unseenPicks = putMeOn.filter((pick) => !seen.has(titleKey(pick.tmdb_id, pick.media_type)));
  const ratedKeys = new Set(rated.map((item) => `${item.friend.id}:${titleKey(item.tmdb_id, item.media_type)}`));
  const picks = unseenPicks.filter(
    (pick) => !ratedKeys.has(`${pick.friend.id}:${titleKey(pick.tmdb_id, pick.media_type)}`)
  );

  return attachComparatorTrust([...rated, ...picks], trustByFriendId);
}
