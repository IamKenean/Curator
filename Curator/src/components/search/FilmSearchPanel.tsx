import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Text } from "../AppText";
import { FadingQuote } from "../FadingQuote";
import { HouseLights } from "../HouseLights";
import { Reveal } from "../Reveal";
import { TextAction } from "../TextAction";
import { UserAvatar } from "../UserAvatar";
import { formatStarRating } from "../../lib/ratings";
import { loadSplashQuotes, type SplashQuote } from "../../lib/splashQuotes";
import { parseQuoteSource } from "../../lib/splashRankingStartup";
import {
  describeTitleStatsLine,
  getMostTop10,
  getNowShowing,
  getTitleStatsLines,
  titleStatsLineFor,
  type LobbyFilm,
  type TitleStatsLine
} from "../../lib/titleStats";
import { useSavedState } from "../../lib/savedState";
import { searchTmdb } from "../../lib/tmdb";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import { POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../../theme";
import type { FriendActivityFeedItem, TmdbSearchResult } from "../../types";
import { showToast } from "../Toast";

const STRIP_POSTER = 92;
const ROW_POSTER = 46;

type FilmSearchPanelProps = {
  /** Lobby data loads the first time the panel is shown. */
  active: boolean;
  friendsLately: FriendActivityFeedItem[];
  onOpenFilm: (title: TmdbSearchResult) => void;
};

function yearOf(item: TmdbSearchResult) {
  return item.year && item.year !== "Unknown" ? item.year : null;
}

function isFilmLine(quote: SplashQuote) {
  return quote.source.trim().toLowerCase() !== "curator";
}

export function FilmSearchPanel({ active, friendsLately, onOpenFilm }: FilmSearchPanelProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TmdbSearchResult[]>([]);
  const [lines, setLines] = useState<Map<string, TitleStatsLine>>(new Map());
  const [searching, setSearching] = useState(false);
  const [nowShowing, saveNowShowing] = useSavedState<LobbyFilm[]>("nowShowing", []);
  const [mostTop10, saveMostTop10] = useSavedState<LobbyFilm[]>("mostTop10", []);
  const [lobbyLoaded, setLobbyLoaded] = useState(false);
  const [quotes, setQuotes] = useState<SplashQuote[]>([]);
  const [guess, setGuess] = useState<SplashQuote | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [opening, setOpening] = useState(false);
  const trimmed = query.trim();

  // Lobby: once, the first time Search is opened.
  useEffect(() => {
    if (!active || lobbyLoaded) {
      return;
    }
    let cancelled = false;
    // Each strip shows as soon as it's ready.
    void Promise.allSettled([
      getNowShowing().then(saveNowShowing),
      getMostTop10().then(saveMostTop10),
      loadSplashQuotes().then((loadedQuotes) => {
        const filmLines = loadedQuotes.filter(isFilmLine);
        if (!cancelled) {
          setQuotes(filmLines);
          setGuess(filmLines[Math.floor(Math.random() * filmLines.length)] ?? null);
        }
      })
    ]).then(() => {
      if (!cancelled) {
        setLobbyLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [active, lobbyLoaded, saveMostTop10, saveNowShowing]);

  // Search as you type, after a short pause.
  useEffect(() => {
    if (trimmed.length < 2) {
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setSearching(true);
      void searchTmdb(trimmed)
        .then(async (found) => {
          if (cancelled) {
            return;
          }
          setResults(found);
          const stats = await getTitleStatsLines(found);
          if (!cancelled) {
            setLines(stats);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setResults([]);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setSearching(false);
          }
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmed]);

  function nextGuess() {
    const pool = quotes.filter((quote) => quote !== guess);
    setGuess(pool[Math.floor(Math.random() * pool.length)] ?? guess);
    setRevealed(false);
  }

  async function openGuessFilm(quote: SplashQuote) {
    const source = parseQuoteSource(quote.source);
    setOpening(true);
    try {
      const found = await searchTmdb(source.title);
      const match =
        found.find((item) => item.title.toLowerCase() === source.title.toLowerCase() && (!source.year || yearOf(item) === source.year)) ??
        found.find((item) => item.title.toLowerCase() === source.title.toLowerCase()) ??
        found[0];
      if (match) {
        onOpenFilm(match);
      } else {
        showToast("Couldn't find it", `${source.title} isn't on TMDB.`);
      }
    } finally {
      setOpening(false);
    }
  }

  function renderStrip(label: string, films: LobbyFilm[], caption: (count: number) => string) {
    if (films.length === 0) {
      return null;
    }
    return (
      <Reveal style={styles.section}>
        <Text style={styles.kicker}>{label}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {films.map((film) => (
            <Pressable
              key={`${film.media_type}-${film.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${film.title}. ${caption(film.count)}`}
              onPress={() => onOpenFilm(film)}
              style={({ pressed }) => [styles.stripItem, pressed && styles.pressed]}
            >
              {film.poster_path ? (
                <Image source={{ uri: `${posterBaseUrl}${film.poster_path}` }} style={styles.stripPoster} transition={220} />
              ) : (
                <View style={[styles.stripPoster, styles.posterFallback]} />
              )}
              <Text numberOfLines={1} style={styles.stripTitle}>
                {film.title}
              </Text>
              <Text numberOfLines={1} style={styles.stripCaption}>
                {caption(film.count)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </Reveal>
    );
  }

  const showingResults = trimmed.length >= 2;

  return (
    <View style={styles.root}>
      <View style={styles.field}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          accessibilityLabel="Search films and series"
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          onChangeText={setQuery}
          placeholder="Search films and series"
          placeholderTextColor={colors.subtle}
          returnKeyType="search"
          selectionColor={colors.accent}
          style={styles.input}
          value={query}
        />
        {searching ? <ActivityIndicator color={colors.muted} size="small" /> : null}
      </View>

      {showingResults ? (
        <View style={styles.results}>
          {results.length === 0 && !searching ? <Text style={styles.empty}>No matches.</Text> : null}
          {results.map((item) => {
            const statsLine = describeTitleStatsLine(titleStatsLineFor(lines, item));
            return (
              <Pressable
                key={`${item.media_type}-${item.id}`}
                accessibilityRole="button"
                onPress={() => onOpenFilm(item)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                {item.poster_path ? (
                  <Image source={{ uri: `${posterBaseUrl}${item.poster_path}` }} style={styles.rowPoster} transition={220} />
                ) : (
                  <View style={[styles.rowPoster, styles.posterFallback]} />
                )}
                <View style={styles.rowCopy}>
                  <Text numberOfLines={2} style={styles.rowTitle}>
                    {item.title}
                  </Text>
                  <Text numberOfLines={1} style={styles.rowMeta}>
                    {[yearOf(item), item.media_type === "tv" ? "Series" : "Film"].filter(Boolean).join(" · ")}
                  </Text>
                  {statsLine ? (
                    <Text numberOfLines={1} style={styles.rowStats}>
                      {statsLine}
                    </Text>
                  ) : null}
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.subtle} />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View>
          {!lobbyLoaded && nowShowing.length === 0 && mostTop10.length === 0 ? <HouseLights /> : null}

          {renderStrip("Now showing on Curator", nowShowing, (count) => `Put on ${count} this week`)}
          {renderStrip("Most top 10'd", mostTop10, (count) => `In ${count} top 10${count === 1 ? "" : "s"}`)}

          {guess ? (
            <View style={styles.section}>
              <Text style={styles.kicker}>A line to guess</Text>
              <View style={styles.guessCard}>
                <FadingQuote
                  quote={guess}
                  quoteStyle={styles.guessQuote}
                  translationStyle={styles.guessTranslation}
                  speakerStyle={styles.guessSpeaker}
                  markColor={colors.border}
                  markActiveColor={colors.text}
                  numberOfLines={5}
                />
                {revealed ? (
                  <View style={styles.guessAnswer}>
                    <Text style={styles.guessSource}>{guess.source}</Text>
                    {opening ? (
                      <ActivityIndicator color={colors.muted} size="small" />
                    ) : (
                      <TextAction label="Open the film" onPress={() => void openGuessFilm(guess)} />
                    )}
                  </View>
                ) : (
                  <TextAction label="Reveal the film" icon="eye-outline" onPress={() => setRevealed(true)} />
                )}
                <TextAction label="Another line" icon="shuffle" muted onPress={nextGuess} />
              </View>
            </View>
          ) : null}

          {friendsLately.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.kicker}>Your friends lately</Text>
              {friendsLately
                .filter(
                  (item, index, all) =>
                    all.findIndex(
                      (other) =>
                        other.user_id === item.user_id &&
                        other.tmdb_id === item.tmdb_id &&
                        other.media_type === item.media_type
                    ) === index
                )
                .slice(0, 6)
                .map((item) =>
                item.tmdb ? (
                  <Pressable
                    key={`${item.user_id}-${item.media_type}-${item.tmdb_id}`}
                    accessibilityRole="button"
                    onPress={() => item.tmdb && onOpenFilm(item.tmdb)}
                    style={({ pressed }) => [styles.friendRow, pressed && styles.pressed]}
                  >
                    <UserAvatar
                      user={{ id: item.user_id, username: item.username, avatar_url: item.avatar_url } as never}
                      size={28}
                    />
                    <View style={styles.rowCopy}>
                      <Text numberOfLines={1} style={styles.rowTitle}>
                        {item.tmdb.title}
                      </Text>
                      <Text numberOfLines={1} style={styles.rowMeta}>
                        @{item.username} · {formatStarRating(item.rating_value)} ★
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.subtle} />
                  </Pressable>
                ) : null
              )}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  const stripHeight = posterHeight(STRIP_POSTER);
  const rowHeight = posterHeight(ROW_POSTER);
  return StyleSheet.create({
    root: {
      gap: spacing.md,
      paddingBottom: spacing.xl
    },
    field: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      minHeight: 48
    },
    input: {
      ...type.ui,
      color: colors.text,
      flex: 1,
      fontSize: 17,
      paddingVertical: spacing.sm
    },
    section: {
      gap: spacing.sm,
      paddingTop: spacing.md
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: "uppercase"
    },
    strip: {
      gap: spacing.sm,
      paddingRight: spacing.md
    },
    stripItem: {
      gap: 2,
      width: STRIP_POSTER
    },
    stripPoster: {
      borderRadius: POSTER_RADIUS,
      height: stripHeight,
      width: STRIP_POSTER
    },
    stripTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 12,
      marginTop: 4
    },
    stripCaption: {
      ...type.ui,
      color: colors.accent,
      fontSize: 11
    },
    posterFallback: {
      backgroundColor: colors.border
    },
    results: {
      gap: 0
    },
    empty: {
      ...type.ui,
      color: colors.muted,
      fontSize: 14,
      paddingVertical: spacing.lg
    },
    row: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      paddingVertical: spacing.sm
    },
    rowPoster: {
      borderRadius: POSTER_RADIUS,
      height: rowHeight,
      width: ROW_POSTER
    },
    rowCopy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    rowTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15
    },
    rowMeta: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    rowStats: {
      ...type.ui,
      color: colors.accent,
      fontSize: 12
    },
    guessCard: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      gap: spacing.xs,
      paddingVertical: spacing.md
    },
    guessQuote: {
      ...type.quote,
      color: colors.text,
      fontSize: 18,
      lineHeight: 26
    },
    guessTranslation: {
      ...type.quote,
      color: colors.muted,
      fontSize: 16,
      lineHeight: 23
    },
    guessSpeaker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.2,
      marginBottom: 4,
      textTransform: "uppercase"
    },
    guessAnswer: {
      gap: 2,
      paddingTop: spacing.xs
    },
    guessSource: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15
    },
    friendRow: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      paddingVertical: spacing.sm
    },
    pressed: {
      opacity: 0.8
    }
  });
}
