import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Image } from "expo-image";
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent
} from "react-native";
import { Text } from "./AppText";
import { SearchField } from "./SearchField";
import { StarRatingPicker } from "./StarRatingPicker";
import { UserAvatar } from "./UserAvatar";
import { isLightSurface, mix } from "../lib/colorUtils";
import { rankingTitleMatchesQuote } from "../lib/splashRankingStartup";
import { loadSplashQuotes, type SplashQuote } from "../lib/splashQuotes";
import { SplashQuoteBody } from "./SplashQuoteBody";
import { getTmdbTitleDetail, listTmdbBackdrops, searchTmdb } from "../lib/tmdb";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { backdropBaseUrl, posterBaseUrl, posterLargeBaseUrl, spacing, type } from "../theme";
import type { TmdbSearchResult, TmdbTitleDetail, UserProfile } from "../types";

const SCREEN_HEIGHT = 220;
const REEL_HOLD_MS = 4200;
const REEL_PAUSE_MS = 8000;
const MAX_BACKDROPS = 10;
const SEAT_WIDTH = 48;
const SEAT_HEIGHT = 38;
const RECENT_POSTER_WIDTH = 36;
const RESULT_POSTER_WIDTH = 28;
const FRIEND_SEARCH_AFTER = 6;

type SendHouseProps = {
  friends: UserProfile[];
  selectedFriend: UserProfile | null;
  onSelectFriend: (friend: UserProfile | null) => void;
  selectedTitle: TmdbSearchResult | null;
  onSelectTitle: (title: TmdbSearchResult | null) => void;
  recentTitles: TmdbSearchResult[];
  estimatedRating: number;
  senderRating: number;
  onEstimatedRatingChange: (value: number) => void;
  onSenderRatingChange: (value: number) => void;
  estimateStarEmpty: string;
};

function formatBillDate(iso: string | null) {
  if (!iso) {
    return null;
  }
  const [year, month, day] = iso.split("-");
  if (!year || !month || !day) {
    return null;
  }
  return `${month}/${day}/${year} (US)`;
}

function formatBillRuntime(minutes: number | null) {
  if (!minutes || minutes <= 0) {
    return null;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours <= 0) {
    return `${rest}m`;
  }
  if (rest <= 0) {
    return `${hours}h`;
  }
  return `${hours}h ${rest}m`;
}

function formatBillGenres(genres: string[]) {
  if (genres.length === 0) {
    return null;
  }
  if (genres.length === 1) {
    return genres[0] ?? null;
  }
  if (genres.length === 2) {
    return `${genres[0]} and ${genres[1]}`;
  }
  return `${genres[0]}, ${genres[1]}, and ${genres[2]}`;
}

function pickPlaybillQuote(quotes: SplashQuote[], title: TmdbSearchResult): SplashQuote | null {
  const matches = quotes.filter((quote) =>
    rankingTitleMatchesQuote({ title: title.title, year: title.year }, quote)
  );
  if (matches.length === 0) {
    return null;
  }

  return matches.reduce((shortest, quote) =>
    quote.quote.length < shortest.quote.length ? quote : shortest
  );
}

function ScreenFade({ backgroundColor, height }: { backgroundColor: string; height: number }) {
  return (
    <LinearGradient
      colors={["transparent", backgroundColor]}
      locations={[0.2, 1]}
      pointerEvents="none"
      style={[fadeStyles.fade, { height: height * 0.9 }]}
    />
  );
}

const fadeStyles = StyleSheet.create({
  fade: {
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
    zIndex: 1
  }
});

export function SendHouse({
  friends,
  selectedFriend,
  onSelectFriend,
  selectedTitle,
  onSelectTitle,
  recentTitles,
  estimatedRating,
  senderRating,
  onEstimatedRatingChange,
  onSenderRatingChange,
  estimateStarEmpty
}: SendHouseProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lightRoom = isLightSurface(colors.background);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TmdbSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [friendQuery, setFriendQuery] = useState("");
  const [detail, setDetail] = useState<TmdbTitleDetail | null>(null);
  const [quoteCatalog, setQuoteCatalog] = useState<SplashQuote[]>([]);
  const [backdropPaths, setBackdropPaths] = useState<string[]>([]);
  const [screenWidth, setScreenWidth] = useState(0);
  const [reelIndex, setReelIndex] = useState(0);
  const reelRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const pauseAutoUntil = useRef(0);

  useEffect(() => {
    if (selectedTitle) {
      setQuery("");
      setResults([]);
      setSearchError(null);
    }
  }, [selectedTitle]);

  useEffect(() => {
    let cancelled = false;
    void loadSplashQuotes()
      .then((quotes) => {
        if (!cancelled) {
          setQuoteCatalog(quotes);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQuoteCatalog([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (selectedTitle) {
      return;
    }

    let active = true;
    const handle = setTimeout(() => {
      setSearchError(null);
      if (query.trim().length < 2) {
        setResults([]);
        setSearching(false);
        return;
      }

      setSearching(true);
      searchTmdb(query)
        .then((items) => {
          if (active) {
            setResults(items);
          }
        })
        .catch((error: Error) => {
          if (active) {
            setSearchError(error.message);
          }
        })
        .finally(() => {
          if (active) {
            setSearching(false);
          }
        });
    }, 350);

    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [query, selectedTitle]);

  useEffect(() => {
    if (!selectedTitle) {
      setDetail(null);
      setBackdropPaths([]);
      setReelIndex(0);
      return;
    }

    let cancelled = false;
    setDetail(null);
    setBackdropPaths([]);
    setReelIndex(0);
    reelRef.current?.scrollTo({ x: 0, animated: false });

    void Promise.all([
      getTmdbTitleDetail(selectedTitle.id, selectedTitle.media_type),
      listTmdbBackdrops(selectedTitle.id, selectedTitle.media_type)
    ])
      .then(([loaded, paths]) => {
        if (cancelled) {
          return;
        }
        setDetail(loaded);
        const merged: string[] = [];
        for (const path of [loaded.backdrop_path, ...paths]) {
          if (path && !merged.includes(path)) {
            merged.push(path);
          }
          if (merged.length >= MAX_BACKDROPS) {
            break;
          }
        }
        setBackdropPaths(merged);
      })
      .catch(() => {
        if (!cancelled) {
          setDetail(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedTitle]);

  const posterUri = selectedTitle?.poster_path ? `${posterLargeBaseUrl}${selectedTitle.poster_path}` : undefined;
  const backdropUris = backdropPaths.map((path) => `${backdropBaseUrl}${path}`);
  const screenUris = backdropUris.length > 0 ? backdropUris : posterUri ? [posterUri] : [];
  const usingPosterFallback = backdropUris.length === 0 && Boolean(posterUri);
  useEffect(() => {
    if (screenUris.length < 2 || screenWidth <= 0) {
      return;
    }

    const hold = setInterval(() => {
      if (Date.now() < pauseAutoUntil.current) {
        return;
      }

      setReelIndex((current) => {
        const next = (current + 1) % screenUris.length;
        reelRef.current?.scrollTo({ x: next * screenWidth, animated: true });
        return next;
      });
    }, REEL_HOLD_MS);

    return () => clearInterval(hold);
  }, [screenUris.length, screenWidth, selectedTitle?.id]);

  function pauseReel() {
    pauseAutoUntil.current = Date.now() + REEL_PAUSE_MS;
  }

  function handleReelPage(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (screenWidth <= 0) {
      return;
    }
    setReelIndex(Math.round(event.nativeEvent.contentOffset.x / screenWidth));
  }

  const overview = (detail?.overview ?? selectedTitle?.overview)?.trim();
  const filmUp = selectedTitle != null;
  const showingResults = !filmUp && (query.trim().length >= 2 || searching || Boolean(searchError));

  const billLines = useMemo(() => {
    if (!selectedTitle || !detail) {
      return [];
    }

    return [
      detail.certification,
      formatBillDate(detail.releaseDate),
      formatBillGenres(detail.genres),
      formatBillRuntime(detail.runtime_minutes)
    ].filter((line): line is string => Boolean(line));
  }, [detail, selectedTitle]);

  const playbillQuote = useMemo(() => {
    if (!selectedTitle || quoteCatalog.length === 0) {
      return null;
    }
    return pickPlaybillQuote(quoteCatalog, selectedTitle);
  }, [quoteCatalog, selectedTitle]);
  const starringLine = formatBillGenres(detail?.starring ?? []);

  const uniqueFriends = useMemo(() => {
    const unique: UserProfile[] = [];
    const seen = new Set<string>();
    for (const friend of friends) {
      if (!friend?.id || seen.has(friend.id)) {
        continue;
      }
      seen.add(friend.id);
      unique.push(friend);
    }
    return unique;
  }, [friends]);

  const seatedFriends = useMemo(() => {
    const trimmed = friendQuery.trim().toLowerCase();
    if (!trimmed) {
      return uniqueFriends;
    }
    return uniqueFriends.filter((friend) => friend.username.toLowerCase().includes(trimmed));
  }, [friendQuery, uniqueFriends]);

  const showFriendSearch = uniqueFriends.length > FRIEND_SEARCH_AFTER;

  function pickTitle(item: TmdbSearchResult) {
    Keyboard.dismiss();
    onSelectTitle(item);
  }

  function renderSeat(friend: UserProfile) {
    const selected = selectedFriend?.id === friend.id;

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`@${friend.username}`}
        accessibilityState={{ selected }}
        // A second tap on the chosen seat clears it.
        onPress={() => onSelectFriend(selected ? null : friend)}
        style={styles.seatColumn}
      >
        <View
          style={[
            styles.seat,
            {
              backgroundColor: selected
                ? mix(colors.accent, colors.background, 0.82)
                : mix(colors.card, colors.background, 0.15),
              borderColor: selected ? colors.accent : colors.border,
              borderWidth: selected ? 2 : 1
            }
          ]}
        >
          <UserAvatar profile={friend} size={22} />
        </View>
        <Text numberOfLines={1} style={[styles.seatName, selected && styles.seatNameSelected]}>
          {friend.username}
        </Text>
      </Pressable>
    );
  }

  const programStars = filmUp ? (
    <View style={styles.starsRow}>
      <View style={styles.starBlock}>
        <Text style={styles.starEyebrow}>
          {selectedFriend ? `For @${selectedFriend.username}` : "For them"}
        </Text>
        <StarRatingPicker
          value={estimatedRating}
          onChange={onEstimatedRatingChange}
          showFavorite={false}
          showClear={false}
          sendStyle
          emptyLabel="How will they take it?"
          starEmptyColor={estimateStarEmpty}
        />
      </View>
      <View style={styles.starBlock}>
        <Text style={styles.starEyebrow}>Yours</Text>
        <StarRatingPicker
          value={senderRating}
          onChange={onSenderRatingChange}
          showFavorite={false}
          showClear={false}
          sendStyle
          emptyLabel="Your rating"
          starEmptyColor={colors.muted}
        />
      </View>
    </View>
  ) : null;

  return (
    <View style={[styles.house, (showingResults || filmUp) && styles.houseFill]}>
      <View
        onLayout={(event) => setScreenWidth(event.nativeEvent.layout.width)}
        style={styles.screen}
      >
        {filmUp && selectedTitle ? (
          <>
            {screenUris.length > 0 && screenWidth > 0 ? (
              <ScrollView
                ref={reelRef}
                horizontal
                nestedScrollEnabled
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onScrollBeginDrag={pauseReel}
                onMomentumScrollEnd={handleReelPage}
                style={styles.reel}
              >
                {screenUris.map((uri, stillIndex) => (
                  <Image
                    key={`still-${stillIndex}`}
                    blurRadius={usingPosterFallback ? 12 : 0}
                    contentFit="cover"
                    source={{ uri }}
                    style={{ height: SCREEN_HEIGHT, width: screenWidth }}
                    transition={220}
                  />
                ))}
              </ScrollView>
            ) : (
              <View style={[styles.banner, styles.bannerFallback]} />
            )}
            <View pointerEvents="none" style={styles.bannerShade} />
            {lightRoom ? null : (
              <ScreenFade backgroundColor={mix(colors.card, colors.background, 0.35)} height={SCREEN_HEIGHT} />
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Change ${selectedTitle.title}`}
              onPress={() => onSelectTitle(null)}
              style={[styles.screenCopy, lightRoom && styles.captionPlate]}
            >
              <Text numberOfLines={2} style={styles.filmTitle}>
                {selectedTitle.title}
              </Text>
              <Text style={styles.filmYear}>Tap to change</Text>
            </Pressable>
          </>
        ) : (
          <>
            <View pointerEvents="none" style={[styles.banner, styles.bannerFallback]} />
            <View style={styles.emptyScreen}>
              <Text style={[styles.emptyScreenLine, lightRoom && { color: colors.text }]}>Put a picture up</Text>
              <SearchField
                compact
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="Movie or TV title"
                value={query}
                onChangeText={setQuery}
              />
            </View>
          </>
        )}
      </View>

      {filmUp ? (
        <View style={styles.program}>
          {detail?.tagline ? (
            <Text numberOfLines={2} style={styles.tagline}>
              {detail.tagline}
            </Text>
          ) : null}
          <Text numberOfLines={4} style={overview ? styles.synopsis : styles.synopsisMuted}>
            {overview || "No summary available yet."}
          </Text>
          {programStars}
        </View>
      ) : null}

      {showingResults ? (
        <View style={styles.results}>
          {searching ? <ActivityIndicator color={colors.accent} /> : null}
          {searchError ? <Text style={styles.searchError}>{searchError}</Text> : null}
          {!searching && query.trim().length >= 2 && results.length === 0 && !searchError ? (
            <Text style={styles.mutedLine}>No titles found.</Text>
          ) : null}
          <ScrollView
            keyboardShouldPersistTaps="always"
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            style={styles.resultsList}
            contentContainerStyle={styles.resultsContent}
          >
            {results.map((item) => {
              const uri = item.poster_path ? `${posterBaseUrl}${item.poster_path}` : undefined;
              return (
                <Pressable
                  key={`${item.media_type}-${item.id}`}
                  onPress={() => pickTitle(item)}
                  style={styles.resultRow}
                >
                  {uri ? (
                    <Image source={{ uri }} style={styles.resultPoster} transition={220} />
                  ) : (
                    <View style={[styles.resultPoster, styles.resultPosterFallback]} />
                  )}
                  <View style={styles.resultCopy}>
                    <Text numberOfLines={1} style={styles.resultTitle}>
                      {item.title}
                    </Text>
                    <Text style={styles.resultMeta}>
                      {item.year} · {item.media_type.toUpperCase()}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : (
        <>
          <View style={styles.auditorium}>
            {!filmUp && recentTitles.length > 0 ? (
              <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.recentRow}
              >
                {recentTitles.map((item) => {
                  const uri = item.poster_path ? `${posterBaseUrl}${item.poster_path}` : undefined;
                  return (
                    <Pressable key={`${item.media_type}-${item.id}`} onPress={() => pickTitle(item)}>
                      {uri ? (
                        <Image source={{ uri }} style={styles.recentPoster} transition={220} />
                      ) : (
                        <View style={[styles.recentPoster, styles.recentPosterFallback]} />
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {filmUp ? (
              uniqueFriends.length === 0 ? (
                <Text style={styles.mutedLine}>Find someone before you send.</Text>
              ) : (
                <>
                  {billLines.length > 0 ? (
                    <Text style={styles.programNoteLine}>{billLines.join(" · ")}</Text>
                  ) : null}
                  {showFriendSearch ? (
                    <SearchField
                      compact
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder="Find a friend"
                      value={friendQuery}
                      onChangeText={setFriendQuery}
                    />
                  ) : null}
                  {seatedFriends.length === 0 ? (
                    <Text style={styles.mutedLine}>No people match that search.</Text>
                  ) : (
                    <ScrollView
                      horizontal
                      nestedScrollEnabled
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.seatRow}
                    >
                      {seatedFriends.map((friend, seatIndex) => (
                        <View key={`seat-${friend.id}-${seatIndex}`}>{renderSeat(friend)}</View>
                      ))}
                    </ScrollView>
                  )}
                </>
              )
            ) : null}
          </View>

          {filmUp ? (
            <View style={styles.playbillFill}>
              {playbillQuote ? (
                <View style={styles.fillQuoteBlock}>
                  <SplashQuoteBody
                    compact
                    quote={playbillQuote}
                    quoteStyle={styles.fillQuote}
                    speakerStyle={styles.fillSpeaker}
                    translationStyle={styles.fillTranslation}
                  />
                </View>
              ) : (
                <>
                  {detail?.director ? (
                    <View style={styles.fillCredit}>
                      <Text style={styles.fillKicker}>Directed by</Text>
                      <Text numberOfLines={1} style={styles.fillName}>
                        {detail.director}
                      </Text>
                    </View>
                  ) : null}
                  {starringLine ? (
                    <View style={styles.fillCredit}>
                      <Text style={styles.fillKicker}>Starring</Text>
                      <Text numberOfLines={2} style={styles.fillName}>
                        {starringLine}
                      </Text>
                    </View>
                  ) : null}
                </>
              )}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    house: {
      gap: spacing.lg
    },
    houseFill: {
      flex: 1,
      minHeight: 0
    },
    screen: {
      backgroundColor: mix(colors.card, colors.background, 0.35),
      height: SCREEN_HEIGHT,
      justifyContent: "flex-end",
      marginHorizontal: -spacing.sm,
      overflow: "hidden"
    },
    reel: {
      ...StyleSheet.absoluteFill
    },
    bannerClip: {
      ...StyleSheet.absoluteFill,
      overflow: "hidden"
    },
    banner: {
      ...StyleSheet.absoluteFill
    },
    bannerFallback: {
      backgroundColor: mix(colors.card, colors.background, 0.55)
    },
    bannerShade: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.2)",
      zIndex: 1
    },
    screenCopy: {
      gap: 2,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      zIndex: 2
    },
    captionPlate: {
      backgroundColor: "#000"
    },
    filmTitle: {
      ...type.display,
      color: "#fff",
      fontSize: 13,
      letterSpacing: 0.6
    },
    filmYear: {
      ...type.ui,
      color: "rgba(255,255,255,0.72)",
      fontSize: 12
    },
    emptyScreen: {
      gap: spacing.sm,
      padding: spacing.sm,
      zIndex: 1
    },
    emptyScreenLine: {
      ...type.ui,
      color: "rgba(255,255,255,0.72)",
      paddingHorizontal: spacing.xs
    },
    program: {
      gap: spacing.md
    },
    playbillFill: {
      flex: 1,
      gap: spacing.md,
      justifyContent: "center",
      minHeight: 0,
      paddingHorizontal: spacing.xs
    },
    fillQuoteBlock: {
      gap: spacing.xs
    },
    fillSpeaker: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 0.4,
      textAlign: "center"
    },
    fillQuote: {
      ...type.quote,
      color: colors.text,
      fontSize: 15,
      lineHeight: 21,
      textAlign: "center"
    },
    fillTranslation: {
      ...type.quote,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18,
      textAlign: "center"
    },
    fillCredit: {
      alignItems: "center",
      gap: 2
    },
    fillKicker: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 10,
      textAlign: "center",
    },
    fillName: {
      ...type.ui,
      color: colors.text,
      fontSize: 13,
      textAlign: "center"
    },
    tagline: {
      ...type.quote,
      color: colors.muted,
      fontSize: 11,
      lineHeight: 15
    },
    synopsis: {
      ...type.ui,
      color: colors.text,
      fontSize: 11,
      lineHeight: 15
    },
    synopsisMuted: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11,
      lineHeight: 15
    },
    starsRow: {
      flexDirection: "row",
      gap: spacing.md
    },
    starBlock: {
      alignItems: "center",
      flex: 1,
      gap: 2
    },
    starEyebrow: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 10,
      textAlign: "center",
    },
    results: {
      flex: 1,
      gap: spacing.xs,
      minHeight: 0
    },
    resultsList: {
      flex: 1,
      minHeight: 0
    },
    resultsContent: {
      gap: spacing.xs,
      paddingBottom: spacing.sm
    },
    resultRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm
    },
    resultPoster: {
      height: Math.round(RESULT_POSTER_WIDTH * 1.45),
      width: RESULT_POSTER_WIDTH
    },
    resultPosterFallback: {
      backgroundColor: colors.border,
      opacity: 0.5
    },
    resultCopy: {
      flex: 1,
      minWidth: 0
    },
    resultTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13
    },
    resultMeta: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11
    },
    searchError: {
      ...type.ui,
      color: colors.accent,
      fontSize: 13
    },
    auditorium: {
      gap: spacing.md
    },
    recentRow: {
      gap: spacing.xs,
      paddingBottom: spacing.xs
    },
    recentPoster: {
      height: Math.round(RECENT_POSTER_WIDTH * 1.45),
      width: RECENT_POSTER_WIDTH
    },
    recentPosterFallback: {
      backgroundColor: colors.border,
      opacity: 0.5
    },
    seatRow: {
      alignItems: "flex-end",
      flexDirection: "row",
      flexGrow: 1,
      gap: 8,
      justifyContent: "center",
      paddingVertical: spacing.xs
    },
    seatColumn: {
      alignItems: "center",
      gap: 4,
      width: SEAT_WIDTH + 12
    },
    seatName: {
      ...type.ui,
      color: colors.muted,
      fontSize: 10,
      maxWidth: SEAT_WIDTH + 12
    },
    seatNameSelected: {
      color: colors.text
    },
    seat: {
      alignItems: "center",
      height: SEAT_HEIGHT,
      justifyContent: "center",
      overflow: "hidden",
      width: SEAT_WIDTH
    },
    programNoteLine: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 11,
      lineHeight: 15,
      textAlign: "center"
    },
    mutedLine: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      textAlign: "center"
    }
  });
}
