import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo, useRef, useState } from "react";
import { Image } from "expo-image";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import {
  buildFriendsTheaterHouse,
  fallbackTheaterHouse,
  loadTheaterPreshow,
  type TheaterPreshow
} from "../../lib/friendsTheater";
import {
  theaterFilmToTmdb,
  type TheaterHouse,
  type TheaterOccupant,
  type TheaterSeat
} from "../../lib/friendsTheaterMock";
import { getTmdbBackdropStill } from "../../lib/tmdb";
import { getTitleStill, setTitleStill } from "../../lib/titleStills";
import { isLightSurface, mix } from "../../lib/colorUtils";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import { backdropBaseUrl, posterBaseUrl, spacing, type } from "../../theme";
import type { FriendActivityFeedItem, TmdbSearchResult, UserProfile } from "../../types";
import { UserAvatar } from "../UserAvatar";
import { BackdropStillSheet } from "../BackdropStillSheet";
import { showError } from "../Toast";

const ROW_SCALE = [0.86, 0.9, 0.95, 1];
// 7 seats a row fit a 375pt screen; with SEAT_HIT_SLOP a back-row seat is a ~46x42pt target.
const SEAT_WIDTH = 38;
const SEAT_HEIGHT = 30;
const SEAT_HIT_SLOP = { top: 6, bottom: 6, left: 4, right: 4 };
const SCREEN_INSET = 32;
const SCREEN_HEIGHT = 168;
const SCREEN_CROSSFADE_MS = 280;
const PRESHOW_HOLD_MS = 4200;
const PRESHOW_FADE_MS = 420;
const PRESHOW_ZOOM_TO = 1.08;

const PRESHOW_CAPTION = "Coming attractions";

type FriendsTheaterProps = {
  you: Pick<UserProfile, "id" | "username" | "avatar_url">;
  friends: UserProfile[];
  activity: FriendActivityFeedItem[];
  onOpenFilm: (film: TmdbSearchResult) => void;
  onOpenProfile?: (userId: string) => void;
  onSelectOccupant?: (occupant: TheaterOccupant) => void;
};

type ScreenState =
  | { mode: "watching"; occupant: TheaterOccupant }
  | { mode: "canon"; occupant: TheaterOccupant }
  | { mode: "empty"; occupant: TheaterOccupant };

function screenStateFor(occupant: TheaterOccupant): ScreenState {
  if (occupant.watching) {
    return { mode: "watching", occupant };
  }
  if (occupant.canon) {
    return { mode: "canon", occupant };
  }
  return { mode: "empty", occupant };
}

function filmOnScreen(state: ScreenState) {
  if (state.mode === "watching") {
    return state.occupant.watching?.film ?? null;
  }
  if (state.mode === "canon") {
    return state.occupant.canon?.film ?? null;
  }
  return null;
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
    right: 0
  }
});

export function FriendsTheater({
  you,
  friends,
  activity,
  onOpenFilm,
  onOpenProfile,
  onSelectOccupant
}: FriendsTheaterProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lightRoom = isLightSurface(colors.background);
  const [house, setHouse] = useState<TheaterHouse>(() => fallbackTheaterHouse(you));
  const occupantsById = useMemo(() => {
    return new Map(house.occupants.map((occupant) => [occupant.id, occupant]));
  }, [house.occupants]);

  const defaultSelected = house.occupants.find((occupant) => occupant.watching)?.id ?? you.id;
  const [selectedId, setSelectedId] = useState(defaultSelected);
  const [backdropPath, setBackdropPath] = useState<string | null>(null);
  const [chosenStill, setChosenStill] = useState<string | null>(null);
  const [stillPickerOpen, setStillPickerOpen] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  const reelFade = useRef(new Animated.Value(1)).current;
  const kenBurns = useRef(new Animated.Value(1)).current;
  const posterMemory = useRef(new Map<string, string>());
  const [preshow, setPreshow] = useState<TheaterPreshow>({ films: [] });
  const [reelIndex, setReelIndex] = useState(0);
  const friendKey = friends.map((friend) => friend.id).join(",");
  const activityKey = activity.map((item) => `${item.user_id}:${item.tmdb_id}:${item.rated_at}`).join("|");

  const selected = occupantsById.get(selectedId) ?? house.occupants[0]!;
  const state = screenStateFor(selected);
  const occupantFilm = filmOnScreen(state);
  const reelFilm = preshow.films.length > 0 ? preshow.films[reelIndex % preshow.films.length]! : null;
  const isPreshow = state.mode === "empty" && Boolean(reelFilm);
  const film = occupantFilm ?? (isPreshow ? reelFilm : null);
  const filmKey = film ? `${film.media_type}-${film.tmdb_id}` : null;
  if (film?.poster_path && filmKey) {
    posterMemory.current.set(filmKey, film.poster_path);
  }
  const posterPath = film?.poster_path ?? (filmKey ? posterMemory.current.get(filmKey) : undefined);
  const posterUri = posterPath ? `${posterBaseUrl}${posterPath}` : undefined;
  const backdropUri = !backdropFailed && backdropPath ? `${backdropBaseUrl}${backdropPath}` : null;
  const screenUri = backdropUri ?? posterUri;

  useEffect(() => {
    let cancelled = false;
    void buildFriendsTheaterHouse({ you, friends, activity }).then((next) => {
      if (cancelled) {
        return;
      }
      setHouse(next);
      setSelectedId((current) =>
        next.occupants.some((occupant) => occupant.id === current)
          ? current
          : next.occupants.find((occupant) => occupant.watching)?.id ?? you.id
      );
    });
    return () => {
      cancelled = true;
    };
  }, [activity, activityKey, friendKey, friends, you.id, you.username, you.avatar_url]);

  useEffect(() => {
    let cancelled = false;
    void loadTheaterPreshow(you.id, friends).then((next) => {
      if (!cancelled) {
        setPreshow(next);
        setReelIndex(0);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [friendKey, friends, you.id]);

  useEffect(() => {
    if (preshow.films.length < 2) {
      reelFade.setValue(1);
      kenBurns.setValue(1);
      return;
    }

    let zoom: Animated.CompositeAnimation | null = null;
    if (isPreshow) {
      kenBurns.setValue(1);
      zoom = Animated.timing(kenBurns, {
        toValue: PRESHOW_ZOOM_TO,
        duration: PRESHOW_HOLD_MS,
        useNativeDriver: true
      });
      zoom.start();
    } else {
      reelFade.setValue(1);
      kenBurns.setValue(1);
    }

    const hold = setTimeout(() => {
      if (!isPreshow) {
        setReelIndex((current) => (current + 1) % preshow.films.length);
        return;
      }

      Animated.timing(reelFade, {
        toValue: 0,
        duration: PRESHOW_FADE_MS,
        useNativeDriver: true
      }).start(({ finished }) => {
        if (!finished) {
          return;
        }
        setReelIndex((current) => (current + 1) % preshow.films.length);
        kenBurns.setValue(1);
        Animated.timing(reelFade, {
          toValue: 1,
          duration: PRESHOW_FADE_MS,
          useNativeDriver: true
        }).start();
      });
    }, PRESHOW_HOLD_MS);

    return () => {
      clearTimeout(hold);
      zoom?.stop();
    };
  }, [isPreshow, kenBurns, preshow.films.length, reelFade, reelIndex]);

  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, {
      toValue: 1,
      duration: SCREEN_CROSSFADE_MS,
      useNativeDriver: true
    }).start();
  }, [fade, selectedId]);

  useEffect(() => {
    if (!film) {
      setBackdropPath(null);
      setChosenStill(null);
      setBackdropFailed(false);
      return;
    }

    setBackdropPath(null);
    setChosenStill(null);
    setBackdropFailed(false);
    let cancelled = false;
    void (async () => {
      if (!isPreshow) {
        const owned = await getTitleStill(selected.id, film.tmdb_id, film.media_type);
        if (cancelled) {
          return;
        }
        if (owned) {
          setChosenStill(owned);
          setBackdropPath(owned);
          return;
        }
      }
      try {
        const fallback = await getTmdbBackdropStill(film.tmdb_id, film.media_type);
        if (!cancelled) {
          setBackdropPath(fallback);
        }
      } catch {
        if (!cancelled) {
          setBackdropPath(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [film?.media_type, film?.tmdb_id, isPreshow, selected.id]);

  function occupantForSeat(seat: TheaterSeat) {
    return seat.occupantId ? occupantsById.get(seat.occupantId) ?? null : null;
  }

  const caption =
    state.mode === "watching"
      ? selected.isYou
        ? "You're watching"
        : "Watching"
      : state.mode === "canon"
        ? selected.isYou
          ? "From your top 10"
          : "From their top 10"
        : isPreshow
          ? PRESHOW_CAPTION
          : "No picture up";
  const canEditStill = Boolean(occupantFilm && selected.isYou);

  async function handleChooseStill(path: string) {
    if (!film) {
      return;
    }
    setChosenStill(path);
    setBackdropPath(path);
    setBackdropFailed(false);
    setStillPickerOpen(false);
    try {
      await setTitleStill(selected.id, film.tmdb_id, film.media_type, path);
    } catch (error) {
      showError("Could not save still", (error as Error).message);
    }
  }

  return (
    <>
    <View style={styles.house}>
      <View style={styles.proscenium}>
        <View style={styles.screenBlock}>
          <Animated.View style={{ opacity: fade }}>
            <Pressable
              accessibilityRole={film ? "button" : undefined}
              delayLongPress={420}
              disabled={!film}
              onPress={() => film && onOpenFilm(theaterFilmToTmdb(film))}
              onLongPress={canEditStill ? () => setStillPickerOpen(true) : undefined}
              style={styles.titleCard}
            >
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.bannerClip,
                  isPreshow ? { opacity: reelFade, transform: [{ scale: kenBurns }] } : null
                ]}
              >
                {screenUri ? (
                  <Image
                    blurRadius={backdropUri ? 0 : 12}
                    key={screenUri}
                    onError={() => {
                      if (backdropUri) {
                        setBackdropFailed(true);
                      }
                    }}
                    contentFit="cover"
                    source={{ uri: screenUri }}
                    style={styles.banner}
                  />
                ) : (
                  <View style={[styles.banner, styles.bannerFallback]} />
                )}
                <View style={styles.bannerShade} />
                {lightRoom ? null : (
                  <ScreenFade backgroundColor={mix(colors.card, colors.background, 0.35)} height={SCREEN_HEIGHT} />
                )}
              </Animated.View>
              {film ? (
                <View style={[styles.titleCardCopy, lightRoom && styles.captionPlate]}>
                  <Text numberOfLines={2} style={styles.filmTitle}>
                    {film.title}
                  </Text>
                  {film.year ? <Text style={styles.filmYear}>{film.year}</Text> : null}
                </View>
              ) : (
                <Text style={[styles.emptyCard, lightRoom && styles.captionPlate]}>House lights</Text>
              )}
            </Pressable>
          </Animated.View>
        </View>

        {lightRoom ? null : (
          <LinearGradient
            colors={["rgba(242,238,230,0.07)", "transparent"]}
            pointerEvents="none"
            style={styles.falloff}
          />
        )}
      </View>

      <Animated.View style={[styles.bill, { opacity: fade }]}>
        <Pressable
          accessibilityRole="link"
          hitSlop={8}
          onPress={() => onOpenProfile?.(selected.id)}
        >
          <Text style={styles.billName}>@{selected.username}</Text>
        </Pressable>
        <Text style={styles.billCaption}>{caption}</Text>
      </Animated.View>

      <View style={styles.auditorium}>
        {house.rows.map((row, rowIndex) => (
          <View key={`row-${rowIndex}`} style={styles.row}>
            {row.map((seat) => {
              const occupant = occupantForSeat(seat);
              const scale = ROW_SCALE[rowIndex] ?? 1;
              const isSelected = occupant?.id === selectedId;
              const wash = !lightRoom && rowIndex === 0;

              return (
                <TheaterSeatView
                  key={seat.id}
                  occupant={occupant}
                  selected={isSelected}
                  wash={wash}
                  scale={scale}
                  preshowPosterUri={
                    occupant && !occupant.watching && !occupant.canon && reelFilm?.poster_path
                      ? `${posterBaseUrl}${reelFilm.poster_path}`
                      : undefined
                  }
                  colors={colors}
                  styles={styles}
                  onPress={
                    occupant
                      ? () => {
                          setSelectedId(occupant.id);
                          onSelectOccupant?.(occupant);
                        }
                      : undefined
                  }
                />
              );
            })}
          </View>
        ))}
      </View>
    </View>

    {film ? (
      <BackdropStillSheet
        visible={stillPickerOpen}
        title={film.title}
        tmdbId={film.tmdb_id}
        mediaType={film.media_type}
        selectedPath={chosenStill ?? backdropPath}
        onClose={() => setStillPickerOpen(false)}
        onSelect={(path) => void handleChooseStill(path)}
      />
    ) : null}
    </>
  );
}

function TheaterSeatView({
  occupant,
  selected,
  wash,
  scale,
  preshowPosterUri,
  colors,
  styles,
  onPress
}: {
  occupant: TheaterOccupant | null;
  selected: boolean;
  wash: boolean;
  scale: number;
  preshowPosterUri?: string;
  colors: ColorScheme;
  styles: ReturnType<typeof createStyles>;
  onPress?: () => void;
}) {
  const empty = occupant == null;
  const litByPreshow = Boolean(preshowPosterUri);
  const dim = occupant != null && !occupant.watching && !selected && !litByPreshow;
  const width = SEAT_WIDTH * scale;
  const height = SEAT_HEIGHT * scale;
  const avatarSize = Math.max(14, Math.round(18 * scale));
  const baseFill = empty
    ? mix(colors.card, colors.background, 0.4)
    : selected
      ? mix(colors.accent, colors.background, 0.82)
      : mix(colors.card, colors.background, 0.15);
  const fill = wash ? mix("#f2eee6", baseFill, 0.88) : baseFill;

  return (
    <Pressable
      accessibilityRole={empty ? undefined : "button"}
      accessibilityLabel={
        empty ? undefined : `${occupant?.isYou ? "You" : `@${occupant?.username}`}${selected ? ", selected" : ""}`
      }
      disabled={empty}
      hitSlop={SEAT_HIT_SLOP}
      onPress={onPress}
      style={[
        styles.seat,
        {
          width,
          height,
          opacity: empty ? 0.28 : dim ? 0.62 : 1,
          borderColor: selected
            ? colors.accent
            : occupant?.isYou
              ? mix(colors.accent, colors.background, 0.55)
              : colors.border,
          borderWidth: selected ? 2 : occupant ? 1 : StyleSheet.hairlineWidth,
          backgroundColor: fill,
          overflow: "hidden"
        }
      ]}
    >
      {preshowPosterUri ? (
        <Image pointerEvents="none" source={{ uri: preshowPosterUri }} style={styles.seatPreshow} />
      ) : null}
      {occupant ? (
        <UserAvatar
          user={{
            id: occupant.id,
            username: occupant.username,
            avatar_url: occupant.avatar_url,
            created_at: ""
          }}
          size={avatarSize}
        />
      ) : null}
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    house: {
      gap: spacing.md
    },
    proscenium: {
      position: "relative"
    },
    screenBlock: {
      alignSelf: "center",
      minHeight: SCREEN_HEIGHT,
      paddingHorizontal: SCREEN_INSET,
      width: "100%"
    },
    titleCard: {
      backgroundColor: mix(colors.card, colors.background, 0.35),
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      height: SCREEN_HEIGHT,
      justifyContent: "flex-end",
      overflow: "hidden"
    },
    bannerClip: {
      ...StyleSheet.absoluteFill,
      overflow: "hidden"
    },
    banner: {
      ...StyleSheet.absoluteFill
    },
    bannerFallback: {
      backgroundColor: colors.border
    },
    bannerShade: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.2)"
    },
    titleCardCopy: {
      gap: 2,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      zIndex: 1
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
    emptyCard: {
      ...type.ui,
      color: "rgba(255,255,255,0.72)",
      padding: spacing.md,
      zIndex: 1
    },
    falloff: {
      height: 64,
      left: 0,
      position: "absolute",
      right: 0,
      top: SCREEN_HEIGHT - 12
    },
    bill: {
      alignItems: "center",
      gap: 4,
      paddingHorizontal: spacing.xs
    },
    billName: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 14
    },
    billCaption: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    auditorium: {
      alignItems: "center",
      gap: 12,
      paddingBottom: spacing.sm,
      paddingTop: spacing.xs
    },
    row: {
      alignItems: "flex-end",
      flexDirection: "row",
      gap: 8,
      justifyContent: "center"
    },
    seat: {
      alignItems: "center",
      justifyContent: "center"
    },
    seatPreshow: {
      ...StyleSheet.absoluteFill,
      opacity: 0.55
    }
  });
}
