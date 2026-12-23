import { DEFAULT_RANKING_LIST_TYPE } from "./rankingListTypes";
import { getPutMeOnFeed } from "./putMeOnFeed";
import {
  getDailyFeaturedTop10,
  getFeaturedPublishedRankings,
  getPublishedRankings
} from "./publishedRankings";
import { getIncomingPendingRecommendations } from "./recommendations";
import { getTmdbTitle } from "./tmdb";
import { supabase } from "./supabase";
import {
  filmFromTmdb,
  seatOccupants,
  emptySeatGrid,
  THEATER_EXTENDED_COLS,
  THEATER_EXTENDED_ROWS,
  type TheaterFilm,
  type TheaterHouse,
  type TheaterOccupant
} from "./friendsTheaterMock";
import type { FriendActivityFeedItem, MediaType, TmdbSearchResult, UserProfile } from "../types";

const PRESHOW_MAX_FILMS = 12;

export type TheaterPreshow = {
  films: TheaterFilm[];
};

const WATCHING_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

type RankOneRow = {
  user_id: string;
  tmdb_id: number;
  media_type: MediaType;
};

type YourLatestRating = {
  tmdb_id: number;
  media_type: MediaType;
  rating_value: number;
  rated_at: string;
};

function isRecent(dateString: string) {
  return Date.now() - new Date(dateString).getTime() < WATCHING_WINDOW_MS;
}

function titleKey(tmdbId: number, mediaType: MediaType) {
  return `${mediaType}-${tmdbId}`;
}

function latestActivityByUser(activity: FriendActivityFeedItem[]) {
  const latest = new Map<string, FriendActivityFeedItem>();
  for (const item of activity) {
    const existing = latest.get(item.user_id);
    if (!existing || new Date(item.rated_at) > new Date(existing.rated_at)) {
      latest.set(item.user_id, item);
    }
  }
  return latest;
}

function resolveActivityFilm(
  item: FriendActivityFeedItem,
  titles: Map<string, TmdbSearchResult>
): TheaterFilm | null {
  const tmdb = titles.get(titleKey(item.tmdb_id, item.media_type)) ?? item.tmdb;
  if (tmdb) {
    return filmFromTmdb(tmdb);
  }
  if (!item.tmdb_id) {
    return null;
  }
  return {
    tmdb_id: item.tmdb_id,
    media_type: item.media_type,
    title: "Untitled",
    year: "",
    poster_path: null
  };
}

async function hydrateTitles(refs: { tmdb_id: number; media_type: MediaType }[]) {
  const unique = new Map<string, Promise<TmdbSearchResult>>();
  for (const ref of refs) {
    const key = titleKey(ref.tmdb_id, ref.media_type);
    if (!unique.has(key)) {
      unique.set(key, getTmdbTitle(ref.tmdb_id, ref.media_type));
    }
  }

  const resolved = new Map<string, TmdbSearchResult>();
  await Promise.all(
    [...unique.entries()].map(async ([key, pending]) => {
      resolved.set(key, await pending);
    })
  );
  return resolved;
}

async function loadRankOnes(userIds: string[]): Promise<RankOneRow[]> {
  if (userIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from("user_rankings")
    .select("user_id, tmdb_id, media_type")
    .in("user_id", userIds)
    .eq("list_type", DEFAULT_RANKING_LIST_TYPE)
    .eq("rank_position", 1);

  if (error) {
    return [];
  }

  return (data ?? []).map((row) => ({
    user_id: String(row.user_id),
    tmdb_id: Number(row.tmdb_id),
    media_type: row.media_type === "tv" ? "tv" : "movie"
  }));
}

async function loadYourLatestRating(userId: string): Promise<YourLatestRating | null> {
  const { data, error } = await supabase
    .from("title_ratings")
    .select("tmdb_id, media_type, rating_value, rated_at")
    .eq("user_id", userId)
    .order("rated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    tmdb_id: Number(data.tmdb_id),
    media_type: data.media_type === "tv" ? "tv" : "movie",
    rating_value: Number(data.rating_value),
    rated_at: String(data.rated_at)
  };
}

function uniquePreshowFilms(films: TheaterFilm[]) {
  const seen = new Set<string>();
  const next: TheaterFilm[] = [];
  for (const film of films) {
    if (!film.poster_path) {
      continue;
    }
    const key = titleKey(film.tmdb_id, film.media_type);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    next.push(film);
  }
  return next;
}

function shuffleFilms(films: TheaterFilm[]) {
  const next = films.slice();
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    const current = next[index]!;
    next[index] = next[swap]!;
    next[swap] = current;
  }
  return next;
}

async function filmsFromInbox(userId: string): Promise<TheaterFilm[]> {
  const recs = await getIncomingPendingRecommendations(userId);
  const titles = await hydrateTitles(recs.map((rec) => ({ tmdb_id: rec.tmdb_id, media_type: rec.media_type })));
  return uniquePreshowFilms(
    recs.map((rec) => {
      const tmdb = titles.get(titleKey(rec.tmdb_id, rec.media_type));
      return tmdb ? filmFromTmdb(tmdb) : null;
    }).filter((film): film is TheaterFilm => film != null)
  );
}

async function filmsFromPutMeOn(userId: string, friends: UserProfile[]): Promise<TheaterFilm[]> {
  const feed = await getPutMeOnFeed(userId, Promise.resolve(friends));
  const tmdb = [
    ...feed.yourRequests.flatMap((request) => [...request.exampleFilms, ...request.hiddenPosters]),
    ...feed.openRequests.flatMap((request) => [...request.exampleFilms, ...request.hiddenPosters]),
    ...(feed.gauntlet?.posters ?? [])
  ];
  return uniquePreshowFilms(tmdb.map(filmFromTmdb));
}

async function filmsFromFeaturedRanking(): Promise<TheaterFilm[]> {
  const { rows } = await getPublishedRankings();
  const featured = getDailyFeaturedTop10(rows) ?? getFeaturedPublishedRankings(rows)[0] ?? null;
  if (!featured) {
    return [];
  }
  return uniquePreshowFilms(
    featured.films.map((film) => ({
      tmdb_id: film.tmdb_id,
      media_type: film.media_type,
      title: film.title,
      year: film.year ?? "",
      poster_path: film.poster_path
    }))
  );
}

/** House ads for empty seats: inbox, Put Me On, and featured rankings, shuffled together. */
export async function loadTheaterPreshow(
  userId: string,
  friends: UserProfile[]
): Promise<TheaterPreshow> {
  const results = await Promise.allSettled([
    filmsFromInbox(userId),
    filmsFromPutMeOn(userId, friends),
    filmsFromFeaturedRanking()
  ]);
  const pooled = results.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
  return { films: shuffleFilms(uniquePreshowFilms(pooled)).slice(0, PRESHOW_MAX_FILMS) };
}

function decorateOccupant(input: {
  person: Pick<UserProfile, "id" | "username" | "avatar_url">;
  isYou?: boolean;
  activity?: FriendActivityFeedItem;
  titles: Map<string, TmdbSearchResult>;
  canonFilm?: TheaterFilm;
  canonRating?: number;
}): TheaterOccupant {
  const occupant: TheaterOccupant = {
    id: input.person.id,
    username: input.person.username,
    avatar_url: input.person.avatar_url,
    isYou: input.isYou
  };

  const watchingFilm =
    input.activity && isRecent(input.activity.rated_at)
      ? resolveActivityFilm(input.activity, input.titles)
      : null;
  if (watchingFilm) {
    occupant.watching = {
      film: watchingFilm,
      note: input.activity?.notes ?? null,
      rating: input.activity?.rating_value
    };
  }

  if (input.canonFilm) {
    occupant.canon = {
      film: input.canonFilm,
      rating: input.canonRating ?? 0
    };
  }

  return occupant;
}

export async function buildFriendsTheaterHouse(input: {
  you: Pick<UserProfile, "id" | "username" | "avatar_url">;
  friends: UserProfile[];
  activity: FriendActivityFeedItem[];
}): Promise<TheaterHouse> {
  const friends = input.friends.filter(
    (friend) => friend.id && friend.id !== input.you.id && friend.username && !friend.id.startsWith("mock-")
  );
  const activityByUser = latestActivityByUser(input.activity);
  const yourActivity = activityByUser.get(input.you.id);
  const [rankOnes, yourLatest] = await Promise.all([
    loadRankOnes([input.you.id, ...friends.map((friend) => friend.id)]),
    yourActivity ? Promise.resolve(null) : loadYourLatestRating(input.you.id)
  ]);

  const titleRefs = [
    ...rankOnes,
    ...input.activity.map((item) => ({ tmdb_id: item.tmdb_id, media_type: item.media_type })),
    ...(yourLatest ? [{ tmdb_id: yourLatest.tmdb_id, media_type: yourLatest.media_type }] : [])
  ];
  const titles = await hydrateTitles(titleRefs);
  const rankOneByUser = new Map(rankOnes.map((row) => [row.user_id, row]));

  function canonFor(userId: string) {
    const row = rankOneByUser.get(userId);
    if (!row) {
      return undefined;
    }
    const tmdb = titles.get(titleKey(row.tmdb_id, row.media_type));
    return tmdb ? filmFromTmdb(tmdb) : undefined;
  }

  const youWatching: FriendActivityFeedItem | undefined = yourActivity
    ? yourActivity
    : yourLatest && isRecent(yourLatest.rated_at)
      ? {
          tmdb_id: yourLatest.tmdb_id,
          media_type: yourLatest.media_type,
          rating_value: yourLatest.rating_value,
          rated_at: yourLatest.rated_at,
          user_id: input.you.id,
          username: input.you.username,
          avatar_url: input.you.avatar_url,
          tmdb: titles.get(titleKey(yourLatest.tmdb_id, yourLatest.media_type))
        }
      : undefined;

  const you = decorateOccupant({
    person: input.you,
    isYou: true,
    activity: youWatching,
    titles,
    canonFilm: canonFor(input.you.id)
  });

  const realOccupants = friends.map((friend) => {
    const activity = activityByUser.get(friend.id);
    return decorateOccupant({
      person: friend,
      activity,
      titles,
      canonFilm: canonFor(friend.id)
    });
  });

  const occupants = [you, ...realOccupants];
  const rows = seatOccupants(
    emptySeatGrid(THEATER_EXTENDED_ROWS, THEATER_EXTENDED_COLS),
    you.id,
    realOccupants.map((person) => person.id)
  );

  return { occupants, rows };
}

export function fallbackTheaterHouse(
  you: Pick<UserProfile, "id" | "username" | "avatar_url">
): TheaterHouse {
  return {
    occupants: [
      {
        id: you.id,
        username: you.username,
        avatar_url: you.avatar_url,
        isYou: true
      }
    ],
    rows: seatOccupants(emptySeatGrid(THEATER_EXTENDED_ROWS, THEATER_EXTENDED_COLS), you.id, [])
  };
}
