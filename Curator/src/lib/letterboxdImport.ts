import { searchTmdb } from "./tmdb";
import { upsertTitleRating } from "./titleRatings";
import type { TmdbSearchResult } from "../types";

type LetterboxdRatingRow = {
  name: string;
  year: string;
  rating: number;
};

export type LetterboxdImportSummary = {
  parsed: number;
  imported: number;
  skipped: number;
  unmatched: LetterboxdRatingRow[];
};

function parseCsvLine(line: string) {
  const values: string[] = [];
  let current = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === "\"" && quoted && next === "\"") {
      current += "\"";
      index += 1;
      continue;
    }

    if (char === "\"") {
      quoted = !quoted;
      continue;
    }

    if (char === "," && !quoted) {
      values.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  values.push(current);
  return values.map((value) => value.trim());
}

function parseLetterboxdRatings(csv: string): LetterboxdRatingRow[] {
  const lines = csv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const [headerLine, ...rows] = lines;

  if (!headerLine) {
    return [];
  }

  const headers = parseCsvLine(headerLine).map((header) => header.toLowerCase());
  const nameIndex = headers.indexOf("name");
  const yearIndex = headers.indexOf("year");
  const ratingIndex = headers.indexOf("rating");

  if (nameIndex === -1 || ratingIndex === -1) {
    throw new Error("Paste the contents of Letterboxd ratings.csv, including the header row.");
  }

  return rows
    .map((line) => {
      const values = parseCsvLine(line);
      const rating = Number(values[ratingIndex]);
      return {
        name: values[nameIndex] ?? "",
        year: yearIndex >= 0 ? values[yearIndex] ?? "" : "",
        rating
      };
    })
    .filter((row) => row.name && row.rating >= 0.5 && row.rating <= 5);
}

function scoreCandidate(candidate: TmdbSearchResult, row: LetterboxdRatingRow) {
  const titleMatch = candidate.title.toLowerCase() === row.name.toLowerCase() ? 2 : 0;
  const yearMatch = row.year && candidate.year === row.year ? 2 : 0;
  const movieBonus = candidate.media_type === "movie" ? 1 : 0;
  return titleMatch + yearMatch + movieBonus;
}

async function matchFilm(row: LetterboxdRatingRow): Promise<TmdbSearchResult | null> {
  const results = await searchTmdb(`${row.name} ${row.year}`.trim());
  const candidates = results.filter((item) => item.media_type === "movie");
  if (candidates.length === 0) {
    return null;
  }

  return candidates.sort((a, b) => scoreCandidate(b, row) - scoreCandidate(a, row))[0];
}

export async function importLetterboxdRatings(userId: string, csv: string): Promise<LetterboxdImportSummary> {
  const rows = parseLetterboxdRatings(csv);
  const summary: LetterboxdImportSummary = {
    parsed: rows.length,
    imported: 0,
    skipped: 0,
    unmatched: []
  };

  for (const row of rows) {
    const match = await matchFilm(row);
    if (!match) {
      summary.unmatched.push(row);
      summary.skipped += 1;
      continue;
    }

    await upsertTitleRating(userId, match, {
      stars: row.rating,
      source: "import"
    });
    summary.imported += 1;
  }

  return summary;
}
