import { Directory, File, Paths } from "expo-file-system";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { backdropBaseUrl } from "../theme";
import type { SplashQuote } from "./splashQuotes";

export type PreparedSplashCard = {
  quote: SplashQuote;
  backdropPath: string;
  localUri: string;
};

function cardKey(userId: string) {
  return `curator.rankingSplashCard.v1.${userId}`;
}

function stillDirectory() {
  const dir = new Directory(Paths.document, "curator-splash-stills");
  dir.create({ idempotent: true, intermediates: true });
  return dir;
}

function stillFileFor(backdropPath: string) {
  const slug = backdropPath.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
  return new File(stillDirectory(), `${slug}.jpg`);
}

export async function ensureSplashStillFile(backdropPath: string): Promise<string | null> {
  const path = backdropPath.trim();
  if (!path.startsWith("/")) {
    return null;
  }

  try {
    const file = stillFileFor(path);
    if (file.exists) {
      return file.uri;
    }

    const downloaded = await File.downloadFileAsync(`${backdropBaseUrl}${path}`, file, { idempotent: true });
    return downloaded.uri;
  } catch {
    return null;
  }
}

export async function loadPreparedSplashCard(userId: string): Promise<PreparedSplashCard | null> {
  try {
    const raw = await AsyncStorage.getItem(cardKey(userId));
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<PreparedSplashCard>;
    if (!parsed.quote?.quote || !parsed.quote?.source || typeof parsed.backdropPath !== "string") {
      return null;
    }

    const file = stillFileFor(parsed.backdropPath);

    return {
      quote: {
        quote: parsed.quote.quote,
        source: parsed.quote.source,
        translation:
          typeof parsed.quote.translation === "string" && parsed.quote.translation.trim()
            ? parsed.quote.translation.trim()
            : undefined
      },
      backdropPath: parsed.backdropPath,
      localUri: file.exists ? file.uri : `${backdropBaseUrl}${parsed.backdropPath}`
    };
  } catch {
    return null;
  }
}

export async function savePreparedSplashCard(userId: string, card: PreparedSplashCard) {
  await AsyncStorage.setItem(cardKey(userId), JSON.stringify(card));
}
