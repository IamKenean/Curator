import { getUtcDayEnd, getUtcDayKey, pickDailyItems } from "./dailyFeatures";
import { setTitleStill } from "./titleStills";
import { getTmdbTitle } from "./tmdb";
import { supabase } from "./supabase";
import type { MediaType, TmdbSearchResult, UserProfile } from "../types";

export const REC_OF_WEEK_MAX_CANDIDATES = 10;
export const REC_OF_WEEK_PREVIEW_COUNT = 5;

type StoredSubmission = {
  id: string;
  user_id: string;
  tmdb_id: number;
  media_type: MediaType;
  pitch: string | null;
  backdrop_path?: string | null;
  week_start: string;
  created_at: string;
};

export type RecOfWeekEntry = {
  submissionId: string;
  rank: number;
  voteCount: number;
  user: UserProfile;
  tmdb: TmdbSearchResult;
  pitch: string | null;
  backdropPath: string | null;
  createdAt: string;
  isOwnSubmission: boolean;
  isDailyDefault?: boolean;
};

export type RecOfWeekBoard = {
  weekStart: string;
  /** A string when the board comes from saved state. */
  endsAt: Date | string;
  countdownLabel: string;
  entries: RecOfWeekEntry[];
  totalCandidates: number;
  userVoteSubmissionId: string | null;
  userSubmissionId: string | null;
  canSubmit: boolean;
  canChangePick: boolean;
  submissionsEnabled: boolean;
  votingEnabled: boolean;
  usingDailyDefaults: boolean;
};

export type WeekBounds = {
  weekStart: Date;
  weekEnd: Date;
  weekStartKey: string;
};

export function getCurrentWeekBounds(now = new Date()): WeekBounds {
  const local = new Date(now);
  local.setHours(0, 0, 0, 0);
  const day = local.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const weekStart = new Date(local);
  weekStart.setDate(local.getDate() + mondayOffset);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 7);
  return {
    weekStart,
    weekEnd,
    weekStartKey: weekStart.toISOString().slice(0, 10)
  };
}

export function formatRecOfWeekCountdown(endsAt: Date | string, now = new Date()): string {
  const ms = new Date(endsAt).getTime() - now.getTime();
  if (ms <= 0) {
    return "Ending soon";
  }

  const days = Math.floor(ms / 86_400_000);
  const hours = Math.floor((ms % 86_400_000) / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);

  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

function isMissingTable(error: { message: string }, table: string) {
  const message = error.message.toLowerCase();
  const tableName = table.toLowerCase();
  return (
    message.includes(tableName) &&
    (message.includes("does not exist") || message.includes("could not find"))
  );
}

function setupError(table: string) {
  return `Run supabase/rec-of-week.sql in Supabase SQL Editor to enable Rec of the Week (${table}).`;
}

function isMissingColumn(error: { message?: string; code?: string }, column: string) {
  const message = (error.message ?? "").toLowerCase();
  return (
    error.code === "PGRST204" ||
    (message.includes(column.toLowerCase()) &&
      (message.includes("does not exist") ||
        message.includes("schema cache") ||
        message.includes("could not find")))
  );
}

type ServerTopRankTitle = {
  tmdb_id: number;
  media_type: MediaType;
  user_id: string;
  username: string;
  avatar_url: string | null;
  rank_position: number;
};

async function getDailyRecOfWeekDefaults(): Promise<RecOfWeekEntry[]> {
  const { data, error } = await supabase.rpc("get_server_top_rank_titles");
  if (error) {
    if (
      error.code === "PGRST202" ||
      error.code === "42883" ||
      (error.message ?? "").toLowerCase().includes("could not find the function")
    ) {
      return [];
    }
    throw error;
  }

  const candidates = ((data ?? []) as ServerTopRankTitle[])
    .filter((row) => row.media_type === "movie" || row.media_type === "tv")
    .slice()
    .sort((left, right) => {
      if (left.tmdb_id !== right.tmdb_id) {
        return left.tmdb_id - right.tmdb_id;
      }
      return left.media_type.localeCompare(right.media_type);
    });

  const picked = pickDailyItems(candidates, 3, "rec-of-week");
  const dayKey = getUtcDayKey();

  return Promise.all(
    picked.map(async (row, index) => ({
      submissionId: `daily-${dayKey}-${row.media_type}-${row.tmdb_id}`,
      rank: index + 1,
      voteCount: 0,
      user: {
        id: row.user_id,
        username: row.username,
        avatar_url: row.avatar_url,
        created_at: dayKey
      },
      tmdb: await getTmdbTitle(row.tmdb_id, row.media_type),
      pitch: `Ranked #${row.rank_position} on their all-time Top 10`,
      backdropPath: null,
      createdAt: dayKey,
      isOwnSubmission: false,
      isDailyDefault: true
    }))
  );
}

async function hydrateSubmitters(submissions: StoredSubmission[]): Promise<Map<string, UserProfile>> {
  const ids = [...new Set(submissions.map((row) => row.user_id))];
  if (ids.length === 0) {
    return new Map();
  }

  const { data, error } = await supabase.from("users").select("*").in("id", ids);
  if (error) {
    throw error;
  }

  return new Map((data ?? []).map((user: UserProfile) => [user.id, user]));
}

export async function getRecOfWeekBoard(currentUserId: string, friendIds: string[]): Promise<RecOfWeekBoard> {
  const { weekEnd, weekStartKey } = getCurrentWeekBounds();
  const networkIds = [currentUserId, ...friendIds];

  let submissions: StoredSubmission[] = [];
  let submissionsEnabled = true;

  const { data, error } = await supabase
    .from("rec_of_week_submissions")
    .select("*")
    .eq("week_start", weekStartKey)
    .in("user_id", networkIds)
    .order("created_at", { ascending: false });

  if (error) {
    if (isMissingTable(error, "rec_of_week_submissions")) {
      submissionsEnabled = false;
    } else {
      throw error;
    }
  } else {
    submissions = (data ?? []) as StoredSubmission[];
  }

  const userSubmission = submissions.find((row) => row.user_id === currentUserId) ?? null;
  const submissionIds = submissions.map((row) => row.id);

  let votesBySubmission = new Map<string, number>();
  let userVoteSubmissionId: string | null = null;
  let votingEnabled = submissionsEnabled;

  const usersPromise = hydrateSubmitters(submissions);
  usersPromise.catch(() => undefined); // awaited below; this only silences an early unhandled rejection

  if (submissionIds.length > 0 && submissionsEnabled) {
    const { data: votes, error: votesError } = await supabase
      .from("rec_of_week_votes")
      .select("submission_id, voter_id")
      .eq("week_start", weekStartKey)
      .in("submission_id", submissionIds);

    if (votesError) {
      if (isMissingTable(votesError, "rec_of_week_votes")) {
        votingEnabled = false;
      } else {
        throw votesError;
      }
    } else {
      for (const vote of votes ?? []) {
        votesBySubmission.set(vote.submission_id, (votesBySubmission.get(vote.submission_id) ?? 0) + 1);
        if (vote.voter_id === currentUserId) {
          userVoteSubmissionId = vote.submission_id;
        }
      }
    }
  }

  const usersById = await usersPromise;

  const ranked = submissions
    .map((row) => ({
      row,
      voteCount: votesBySubmission.get(row.id) ?? 0
    }))
    .sort((a, b) => {
      if (b.voteCount !== a.voteCount) {
        return b.voteCount - a.voteCount;
      }
      return new Date(b.row.created_at).getTime() - new Date(a.row.created_at).getTime();
    })
    .slice(0, REC_OF_WEEK_MAX_CANDIDATES);

  const entries: RecOfWeekEntry[] = await Promise.all(
    ranked.map(async ({ row, voteCount }, index) => ({
      submissionId: row.id,
      rank: index + 1,
      voteCount,
      user: usersById.get(row.user_id)!,
      tmdb: await getTmdbTitle(row.tmdb_id, row.media_type),
      pitch: row.pitch,
      backdropPath: row.backdrop_path?.startsWith("/") ? row.backdrop_path : null,
      createdAt: row.created_at,
      isOwnSubmission: row.user_id === currentUserId
    }))
  );

  const boardFull = submissions.length >= REC_OF_WEEK_MAX_CANDIDATES;
  const usingDailyDefaults = entries.length === 0;
  const defaultEntries = usingDailyDefaults ? await getDailyRecOfWeekDefaults() : [];
  const endsAt = defaultEntries.length > 0 ? getUtcDayEnd() : weekEnd;

  return {
    weekStart: weekStartKey,
    endsAt,
    countdownLabel: formatRecOfWeekCountdown(endsAt),
    entries: defaultEntries.length > 0 ? defaultEntries : entries,
    totalCandidates: defaultEntries.length > 0 ? defaultEntries.length : Math.min(submissions.length, REC_OF_WEEK_MAX_CANDIDATES),
    userVoteSubmissionId,
    userSubmissionId: userSubmission?.id ?? null,
    canSubmit: submissionsEnabled && !userSubmission && !boardFull,
    canChangePick: submissionsEnabled && Boolean(userSubmission),
    submissionsEnabled,
    votingEnabled: votingEnabled && defaultEntries.length === 0,
    usingDailyDefaults: defaultEntries.length > 0
  };
}

export async function submitRecOfWeekPick(input: {
  userId: string;
  friendIds: string[];
  tmdbId: number;
  mediaType: MediaType;
  pitch?: string | null;
  weekStart: string;
}): Promise<void> {
  const pitch = input.pitch?.trim().slice(0, 150) ?? null;
  const networkIds = [input.userId, ...input.friendIds];

  const { data: existing, error: existingError } = await supabase
    .from("rec_of_week_submissions")
    .select("id")
    .eq("user_id", input.userId)
    .eq("week_start", input.weekStart)
    .maybeSingle();

  if (existingError) {
    if (isMissingTable(existingError, "rec_of_week_submissions")) {
      throw new Error(setupError("submissions"));
    }
    throw existingError;
  }

  if (existing) {
    const withStill = {
      tmdb_id: input.tmdbId,
      media_type: input.mediaType,
      pitch,
      backdrop_path: null as string | null
    };
    let { error } = await supabase.from("rec_of_week_submissions").update(withStill).eq("id", existing.id);
    if (error && isMissingColumn(error, "backdrop_path")) {
      ({ error } = await supabase
        .from("rec_of_week_submissions")
        .update({
          tmdb_id: input.tmdbId,
          media_type: input.mediaType,
          pitch
        })
        .eq("id", existing.id));
    }

    if (error) {
      throw error;
    }
    return;
  }

  const { count, error: countError } = await supabase
    .from("rec_of_week_submissions")
    .select("id", { count: "exact", head: true })
    .eq("week_start", input.weekStart)
    .in("user_id", networkIds);

  if (countError) {
    throw countError;
  }

  if ((count ?? 0) >= REC_OF_WEEK_MAX_CANDIDATES) {
    throw new Error("This week's board is full. Check back next week.");
  }

  const { error } = await supabase.from("rec_of_week_submissions").insert({
    user_id: input.userId,
    tmdb_id: input.tmdbId,
    media_type: input.mediaType,
    pitch,
    week_start: input.weekStart
  });

  if (error) {
    if (isMissingTable(error, "rec_of_week_submissions")) {
      throw new Error(setupError("submissions"));
    }
    throw error;
  }
}

export async function setRecOfWeekStill(input: {
  submissionId: string;
  userId: string;
  tmdbId: number;
  mediaType: MediaType;
  backdropPath: string;
}): Promise<void> {
  await setTitleStill(input.userId, input.tmdbId, input.mediaType, input.backdropPath);

  const { error } = await supabase
    .from("rec_of_week_submissions")
    .update({ backdrop_path: input.backdropPath })
    .eq("id", input.submissionId)
    .eq("user_id", input.userId);

  if (error && !isMissingColumn(error, "backdrop_path") && !isMissingTable(error, "rec_of_week_submissions")) {
    throw error;
  }
}

export async function voteRecOfWeek(
  currentUserId: string,
  submissionId: string,
  weekStart: string
): Promise<void> {
  const { data: existing, error: existingError } = await supabase
    .from("rec_of_week_votes")
    .select("id")
    .eq("voter_id", currentUserId)
    .eq("week_start", weekStart)
    .maybeSingle();

  if (existingError) {
    if (isMissingTable(existingError, "rec_of_week_votes")) {
      throw new Error(setupError("votes"));
    }
    throw existingError;
  }

  if (existing) {
    const { error } = await supabase
      .from("rec_of_week_votes")
      .update({ submission_id: submissionId })
      .eq("id", existing.id);

    if (error) {
      throw error;
    }
    return;
  }

  const { error } = await supabase.from("rec_of_week_votes").insert({
    voter_id: currentUserId,
    submission_id: submissionId,
    week_start: weekStart
  });

  if (error) {
    if (isMissingTable(error, "rec_of_week_votes")) {
      throw new Error(setupError("votes"));
    }
    throw error;
  }
}
