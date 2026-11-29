import type { MediaType, TmdbSearchResult } from "../types";

export const THEATER_STARTER_COLS = 5;
export const THEATER_STARTER_ROWS = 3;
export const THEATER_EXTENDED_COLS = 7;
export const THEATER_EXTENDED_ROWS = 4;

export type TheaterFilm = {
  tmdb_id: number;
  media_type: MediaType;
  title: string;
  year: string;
  poster_path: string | null;
};

export type TheaterOccupant = {
  id: string;
  username: string;
  avatar_url: string | null;
  isYou?: boolean;
  watching?: { film: TheaterFilm; note: string | null; rating?: number };
  canon?: { film: TheaterFilm; rating: number };
};

export type TheaterSeat = {
  id: string;
  occupantId: string | null;
};

export type TheaterHouse = {
  occupants: TheaterOccupant[];
  rows: TheaterSeat[][];
};

export function theaterFilmToTmdb(film: TheaterFilm): TmdbSearchResult {
  return {
    id: film.tmdb_id,
    title: film.title,
    year: film.year,
    media_type: film.media_type,
    poster_path: film.poster_path,
    overview: ""
  };
}

export function filmFromTmdb(tmdb: TmdbSearchResult): TheaterFilm {
  return {
    tmdb_id: tmdb.id,
    media_type: tmdb.media_type,
    title: tmdb.title,
    year: tmdb.year,
    poster_path: tmdb.poster_path
  };
}

export function emptySeatGrid(rows: number, cols: number): TheaterSeat[][] {
  return Array.from({ length: rows }, (_, rowIndex) =>
    Array.from({ length: cols }, (_, colIndex) => ({
      id: `r${rowIndex}s${colIndex}`,
      occupantId: null
    }))
  );
}

export function seatOccupants(
  rows: TheaterSeat[][],
  youId: string,
  occupantIds: string[]
): TheaterSeat[][] {
  const next = rows.map((row) => row.map((seat) => ({ ...seat })));
  const youRow = next.length - 1;
  const youCol = Math.floor((next[0]?.length ?? 1) / 2);
  if (next[youRow]?.[youCol]) {
    next[youRow][youCol].occupantId = youId;
  }

  const queue = occupantIds.filter((id) => id !== youId);
  for (const row of next) {
    for (const seat of row) {
      if (seat.occupantId != null) {
        continue;
      }
      const nextId = queue.shift();
      if (!nextId) {
        return next;
      }
      seat.occupantId = nextId;
    }
  }

  return next;
}
