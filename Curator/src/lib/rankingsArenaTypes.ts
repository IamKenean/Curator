import type { PublishedRanking } from "./publishedRankings";
/** View models + raw row types for the Rankings arena feed. */

export type ArenaFriendRef = {
  user_id: string;
  username: string;
  avatar_url: string | null;
};

export type ArenaFilmRef = {
  tmdb_id: number;
  media_type: "movie" | "tv";
  title: string;
  poster_path: string | null;
  year?: string;
};

export type ArenaRankedFilm = ArenaFilmRef & {
  rank_position: number;
};

export type TasteMatchSharedFilm = ArenaRankedFilm & {
  friend_rank: number;
};

export type TasteMatchDetail = {
  friend: ArenaFriendRef;
  match_percent?: number;
  shared: TasteMatchSharedFilm[];
  biggest_disagreement?: {
    title: string;
    your_rank: number;
    their_rank: number;
  };
};

export type TasteMatchCard = {
  id: string;
  kind: "percent" | "shared-top" | "overlap-count" | "pattern";
  headline: string;
  subline?: string;
  friend?: ArenaFriendRef;
  match_percent?: number;
  detail: TasteMatchDetail;
};

export type RankingPromptMode = "open_rank" | "blind_rank";

export type RankWithFriendsPrompt = {
  id: string;
  title: string;
  subtitle: string;
  source: "app" | "friend" | "disagreement";
  mode: RankingPromptMode;
  films: ArenaFilmRef[];
  friend?: ArenaFriendRef;
};

export type EdgeOutCard = {
  id: string;
  headline: string;
  winning_title: string;
  losing_title: string;
  winning_film: ArenaFilmRef;
  losing_film: ArenaFilmRef;
  friend: ArenaFriendRef;
  your_rank: number;
  their_rank: number;
  list_label: string;
};

export type FeaturedRanking = {
  id: string;
  title: string;
  hook: string;
  owner: ArenaFriendRef;
  films: ArenaRankedFilm[];
  entry_count: number;
};

export type HotSeatCard = {
  id: string;
  friend: ArenaFriendRef;
  list_title: string;
  list_type: string;
  list_type_label: string;
  preview: ArenaRankedFilm[];
};

export type RankedDisagreement = {
  id: string;
  title: string;
  film: ArenaFilmRef;
  placements: { friend: ArenaFriendRef; rank_position: number }[];
};

export type TasteTrail = {
  id: string;
  anchor_film: ArenaFilmRef;
  your_rank?: number;
  appears_in: { list_title: string; owner?: ArenaFriendRef }[];
};

export type RankingsArenaFeed = {
  tasteMatches: TasteMatchCard[];
  rankWithFriends: RankWithFriendsPrompt[];
  edgesOut: EdgeOutCard[];
  featuredRanking: FeaturedRanking | null;
  hotSeat: HotSeatCard | null;
  rankedDisagreements: RankedDisagreement[];
  tasteTrails: TasteTrail[];
};

export type RawRankingRow = {
  user_id: string;
  username: string;
  avatar_url: string | null;
  list_type: string;
  tmdb_id: number;
  media_type: string;
  rank_position: number;
};

export type RawCustomListRow = {
  id: string;
  user_id: string;
  username: string;
  avatar_url: string | null;
  list_type: string;
  name: string;
  entry_count: number;
};

export type RankingPromptRow = {
  id: string;
  title: string;
  subtitle: string;
  source: "app" | "friend" | "disagreement";
  mode: RankingPromptMode;
  films: { tmdb_id: number; media_type: "movie" | "tv" }[];
  is_featured?: boolean;
  hook?: string | null;
};

export function parseRankingPromptMode(value: unknown): RankingPromptMode {
  return value === "blind_rank" ? "blind_rank" : "open_rank";
}

export const EMPTY_RANKINGS_ARENA_FEED: RankingsArenaFeed = {
  tasteMatches: [],
  rankWithFriends: [],
  edgesOut: [],
  featuredRanking: null,
  hotSeat: null,
  rankedDisagreements: [],
  tasteTrails: []
};

export type RankingsArenaLoadResult = {
  feed: RankingsArenaFeed;
  backendReady: boolean;
  published: { rows: PublishedRanking[]; ready: boolean };
};
