import { Asset } from "expo-asset";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type SplashQuote = {
  quote: string;
  source: string;
  translation?: string;
};

export type DialogueBeat = {
  speaker: string;
  line: string;
};

/** `((Name))` starts a beat. Two or more beats → dialogue. Otherwise a normal quote. */
export function parseDialogueBeats(text: string): DialogueBeat[] | null {
  const matches = [...text.matchAll(/\(\(([^)]+)\)\)/g)];
  if (matches.length < 2) {
    return null;
  }

  const firstIndex = matches[0]?.index ?? 0;
  if (text.slice(0, firstIndex).trim()) {
    return null;
  }

  const beats: DialogueBeat[] = [];
  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index];
    if (!match) {
      return null;
    }

    const speaker = match[1]?.trim() ?? "";
    const lineStart = (match.index ?? 0) + match[0].length;
    const lineEnd = index + 1 < matches.length ? matches[index + 1]?.index ?? text.length : text.length;
    const line = text.slice(lineStart, lineEnd).replace(/\s+/g, " ").trim();
    if (!speaker || !line) {
      return null;
    }
    beats.push({ speaker, line });
  }

  return beats;
}

export function spokenQuoteText(text: string): string {
  const beats = parseDialogueBeats(text);
  return beats ? beats.map((beat) => beat.line).join(" ") : text;
}

export const SEEN_QUOTES_STORAGE_KEY = "curator.splashQuotesSeen";

export const FINAL_SPLASH_QUOTE: SplashQuote = {
  quote: "We're all stories, in the end.\nJust make it a good one, eh?",
  source: "The Doctor"
};

export const ORIGINAL_CURATOR_QUOTE: SplashQuote = {
  quote: "You've collected enough stories to decide which one greets you.",
  source: "Curator"
};

const quotesAsset = require("../../assets/splash-quotes.csv");

function normalizeQuoteText(quote: string) {
  return quote.replace(/\s+/g, " ").trim();
}

function isFinalSplashQuote(quote: SplashQuote) {
  return (
    quote.source.trim().toLowerCase() === FINAL_SPLASH_QUOTE.source.toLowerCase() &&
    normalizeQuoteText(quote.quote).toLowerCase() === normalizeQuoteText(FINAL_SPLASH_QUOTE.quote).toLowerCase()
  );
}

/** Keep The Doctor's final line last and unique in the catalog. */
export function ensureFinalSplashQuote(quotes: SplashQuote[]): SplashQuote[] {
  const withoutFinal = quotes.filter((quote) => !isFinalSplashQuote(quote));
  return [...withoutFinal, FINAL_SPLASH_QUOTE];
}

function splitCsvFields(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      continue;
    }

    if (char === ",") {
      fields.push(current.trim());
      current = "";
      continue;
    }

    current += char;
  }

  fields.push(current.trim());
  return fields;
}

function optionalTranslation(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function parseCsvRow(line: string): SplashQuote | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) {
    return null;
  }

  const fields = splitCsvFields(trimmed);
  if (fields.length === 2) {
    const [quote, source] = fields;
    if (!quote || !source) {
      return null;
    }
    return { quote, source };
  }

  if (fields.length === 3) {
    const [quote, translation, source] = fields;
    if (!quote || !source) {
      return null;
    }
    return { quote, source, translation: optionalTranslation(translation) };
  }

  return null;
}

function splitCsvRecords(text: string): string[] {
  const records: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\r") {
      continue;
    }

    if (char === '"') {
      if (inQuotes && text[index + 1] === '"') {
        current += '""';
        index += 1;
        continue;
      }
      inQuotes = !inQuotes;
      current += char;
      continue;
    }

    if (char === "\n" && !inQuotes) {
      records.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  if (current.length > 0) {
    records.push(current);
  }

  return records;
}

export function parseSplashQuotesCsv(text: string): SplashQuote[] {
  const records = splitCsvRecords(text);
  const quotes: SplashQuote[] = [];

  for (const record of records.slice(1)) {
    const parsed = parseCsvRow(record);
    if (parsed) {
      quotes.push(parsed);
    }
  }

  return ensureFinalSplashQuote(quotes);
}

export async function loadSplashQuotes(): Promise<SplashQuote[]> {
  const asset = Asset.fromModule(quotesAsset);
  await asset.downloadAsync();

  const uri = asset.localUri ?? asset.uri;
  const response = await fetch(uri);
  const text = await response.text();
  const quotes = parseSplashQuotesCsv(text);

  if (quotes.length === 0) {
    throw new Error("No splash quotes found in assets/splash-quotes.csv");
  }

  return quotes;
}

export function pickRandomSplashQuote(quotes: SplashQuote[]): SplashQuote {
  return quotes[Math.floor(Math.random() * quotes.length)]!;
}

export function splashQuoteKey(quote: SplashQuote): string {
  return `${quote.source}::${normalizeQuoteText(quote.quote)}`;
}

export async function loadSeenSplashQuoteKeys(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(SEEN_QUOTES_STORAGE_KEY);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === "string") : [];
  } catch {
    return [];
  }
}

export async function saveSeenSplashQuoteKeys(keys: string[]): Promise<void> {
  await AsyncStorage.setItem(SEEN_QUOTES_STORAGE_KEY, JSON.stringify(keys));
}

/** Records a quote as seen (idempotent). Returns every seen key. */
export async function recordSplashQuoteSeen(quote: SplashQuote): Promise<string[]> {
  const key = splashQuoteKey(quote);
  const seen = await loadSeenSplashQuoteKeys();
  if (seen.includes(key)) {
    return seen;
  }

  const next = [...seen, key];
  await saveSeenSplashQuoteKeys(next);
  return next;
}

/** Lines in today's catalog that have been collected. Reworded lines and the house greeting don't count. */
export function countCollected(quotes: SplashQuote[], seenKeys: string[]): number {
  const seen = new Set(seenKeys);
  return quotes.filter((quote) => seen.has(splashQuoteKey(quote))).length;
}
