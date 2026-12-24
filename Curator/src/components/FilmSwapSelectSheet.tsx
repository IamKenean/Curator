import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./AppText";
import { CommitButton } from "./CommitButton";
import { TextAction } from "./TextAction";
import { MovieSearchModal } from "./MovieSearchModal";
import { QuickRatingModal } from "./QuickRatingModal";
import { ReportButton } from "./ReportButton";
import { UserAvatar } from "./UserAvatar";
import { isLightSurface } from "../lib/colorUtils";
import {
  addFilmSwapExtraPicks,
  canSkipFilmSwap,
  FILM_SWAP_EXTRA_PICKS,
  filmKey,
  formatFilmSwapCountdown,
  needsMyExtraPicks,
  needsMyFilmSwapResponse,
  respondToFilmSwap,
  selectFilmSwapInbox,
  skipFilmSwap,
  type FilmSwap,
  type FilmSwapResponse
} from "../lib/filmSwaps";
import { getTmdbBackdropStill, getTmdbTitle } from "../lib/tmdb";
import { upsertTitleRating } from "../lib/titleRatings";
import { addToWatchlist } from "../lib/watchlist";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { backdropBaseUrl, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../theme";
import type { TmdbSearchResult } from "../types";
import { showError, showToast } from "./Toast";

const SCREEN_HEIGHT = 176;
const POSTER_WIDTH = 52;

type FilmSwapSelectSheetProps = {
  visible: boolean;
  swap: FilmSwap | null;
  userId: string;
  onClose: () => void;
  onChanged: () => void;
  onBlocked: () => void;
};

function toResponse(
  item: TmdbSearchResult,
  action: FilmSwapResponse["action"],
  stars: number | null,
  seenAll: boolean
): FilmSwapResponse {
  return {
    tmdb_id: item.id,
    media_type: item.media_type,
    title: item.title,
    poster_path: item.poster_path,
    action,
    stars,
    seen_all: seenAll
  };
}

export function FilmSwapSelectSheet({ visible, swap, userId, onClose, onChanged, onBlocked }: FilmSwapSelectSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lightRoom = isLightSurface(colors.background);

  const [selected, setSelected] = useState<TmdbSearchResult[]>([]);
  const [focused, setFocused] = useState<TmdbSearchResult | null>(null);
  const [hydrated, setHydrated] = useState<Record<string, TmdbSearchResult>>({});
  const [backdropPath, setBackdropPath] = useState<string | null>(null);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [seenAll, setSeenAll] = useState(false);
  const [respondMode, setRespondMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ratingTarget, setRatingTarget] = useState<TmdbSearchResult | null>(null);
  /** The film the user tapped to respond with; the footer asks rate or save. */
  const [respondTarget, setRespondTarget] = useState<TmdbSearchResult | null>(null);
  const [extraSearchOpen, setExtraSearchOpen] = useState(false);
  // Keyed by swap so a half-finished draft survives closing the sheet, but not a new swap.
  const [extraDraftState, setExtraDraftState] = useState<{ swapId: string | null; picks: TmdbSearchResult[] }>({
    swapId: null,
    picks: []
  });
  const extraDraft = extraDraftState.swapId === swap?.id ? extraDraftState.picks : [];
  const setExtraDraft = (picks: TmdbSearchResult[]) => setExtraDraftState({ swapId: swap?.id ?? null, picks });

  useEffect(() => {
    if (!visible || !swap) {
      return;
    }
    setSelected([]);
    setSeenAll(false);
    // Already picked their films: open straight on the response step.
    setRespondMode(needsMyFilmSwapResponse(swap) && swap.mySelectedPicks.length > 0);
    setRespondTarget(null);
    setFocused(swap.partnerPicks[0] ?? swap.partnerExtraPicks[0] ?? null);
    setHydrated({});
  }, [visible, swap?.id]);

  useEffect(() => {
    if (!visible || !swap) {
      return;
    }

    const films = [...swap.partnerPicks, ...swap.partnerExtraPicks];
    let cancelled = false;

    void Promise.all(
      films.map(async (film) => {
        try {
          return await getTmdbTitle(film.id, film.media_type);
        } catch {
          return film;
        }
      })
    ).then((details) => {
      if (cancelled) {
        return;
      }
      const next: Record<string, TmdbSearchResult> = {};
      for (const detail of details) {
        next[filmKey(detail)] = detail;
      }
      setHydrated(next);
    });

    return () => {
      cancelled = true;
    };
  }, [visible, swap?.id]);

  const hero = focused ?? selected[0] ?? swap?.partnerPicks[0] ?? null;

  useEffect(() => {
    if (!hero) {
      setBackdropPath(null);
      setBackdropFailed(false);
      return;
    }

    setBackdropPath(null);
    setBackdropFailed(false);
    let cancelled = false;
    void getTmdbBackdropStill(hero.id, hero.media_type)
      .then((path) => {
        if (!cancelled) {
          setBackdropPath(path);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBackdropPath(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [hero?.id, hero?.media_type]);

  if (!swap) {
    return null;
  }

  const activeSwap = swap;
  const already = new Set(activeSwap.mySelectedPicks.map(filmKey));
  const partnerFilms = [...activeSwap.partnerPicks, ...activeSwap.partnerExtraPicks];
  const selectable = partnerFilms.filter((film) => !already.has(filmKey(film)));
  const handle = `@${activeSwap.partner.username}`;
  const needsResponse = needsMyFilmSwapResponse(activeSwap);
  const needsExtra = needsMyExtraPicks(activeSwap);

  const heroDetail = hero ? hydrated[filmKey(hero)] ?? hero : null;
  const posterUri = heroDetail?.poster_path ? `${posterBaseUrl}${heroDetail.poster_path}` : undefined;
  const backdropUri = !backdropFailed && backdropPath ? `${backdropBaseUrl}${backdropPath}` : null;
  const stillUri = backdropUri ?? posterUri;

  function enrich(item: TmdbSearchResult) {
    return hydrated[filmKey(item)] ?? item;
  }

  function toggle(item: TmdbSearchResult) {
    setFocused(item);
    if (respondMode) {
      chooseRespond(item);
      return;
    }
    if (already.has(filmKey(item))) {
      return;
    }
    const key = filmKey(item);
    setSelected((current) =>
      current.some((pick) => filmKey(pick) === key)
        ? current.filter((pick) => filmKey(pick) !== key)
        : [...current, item]
    );
  }

  async function addToInbox() {
    if (selected.length === 0) {
      showToast("Pick at least one", "Select which of their films you want in your inbox.");
      return;
    }

    setBusy(true);
    try {
      await selectFilmSwapInbox(activeSwap.id, selected);
      onChanged();
      if (!needsResponse && !needsExtra) {
        onClose();
      } else {
        setSelected([]);
        setRespondMode(needsResponse);
      }
    } catch (error) {
      showError("Could not add to inbox", (error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitResponse(response: FilmSwapResponse) {
    setBusy(true);
    try {
      await respondToFilmSwap(activeSwap.id, response);
      onChanged();
      setRespondMode(false);
      setRespondTarget(null);
      showToast("Swap sent", `${handle} will see what you did with ${response.title}.`);
    } catch (error) {
      showError("Could not send your swap", (error as Error).message);
    } finally {
      setBusy(false);
      setRatingTarget(null);
    }
  }

  function chooseRespond(item: TmdbSearchResult) {
    setRespondTarget(item);
  }

  async function saveAsResponse(item: TmdbSearchResult) {
    setBusy(true);
    try {
      await addToWatchlist(userId, item);
    } catch (error) {
      setBusy(false);
      showError("Could not save to watch", (error as Error).message);
      return;
    }
    await submitResponse(toResponse(item, "saved", null, seenAll));
  }

  async function handleSkip() {
    setBusy(true);
    try {
      await skipFilmSwap(activeSwap.id);
      showToast("Finding someone new", "Your films stay the same.");
      onChanged();
      onClose();
    } catch (error) {
      showError("Could not skip", (error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRate(stars: number, isFavorite: boolean) {
    if (!ratingTarget) {
      return;
    }
    await upsertTitleRating(userId, ratingTarget, { stars, isFavorite }).catch(() => undefined);
    await submitResponse(toResponse(ratingTarget, "rated", stars, seenAll));
  }

  async function handleExtraPick(item: TmdbSearchResult) {
    const next = [...extraDraft.filter((pick) => filmKey(pick) !== filmKey(item)), item];
    setExtraSearchOpen(false);
    if (next.length < FILM_SWAP_EXTRA_PICKS) {
      setExtraDraft(next);
      return;
    }
    await sendExtraPicks(next);
  }

  async function sendExtraPicks(picks: TmdbSearchResult[]) {
    setBusy(true);
    try {
      await addFilmSwapExtraPicks(activeSwap.id, picks);
      setExtraDraft([]);
      onChanged();
    } catch (error) {
      showError("Could not add picks", (error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.scrim} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <View style={styles.header}>
            <Text style={styles.kicker}>Film swap</Text>
            <View style={styles.pill}>
              <Ionicons name="time-outline" size={11} color={colors.muted} />
              <Text style={styles.pillText}>{formatFilmSwapCountdown(activeSwap.expiresAt)}</Text>
            </View>
            <Pressable hitSlop={8} onPress={onClose}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>

          <View style={styles.screen}>
            {stillUri ? (
              <Image
                blurRadius={backdropUri ? 0 : 12}
                onError={() => {
                  if (backdropUri) {
                    setBackdropFailed(true);
                  }
                }}
                contentFit="cover"
                source={{ uri: stillUri }}
                style={styles.still}
                transition={220}
              />
            ) : (
              <View style={[styles.still, styles.stillFallback]} />
            )}
            <View style={styles.screenShade} />
            {heroDetail ? (
              <View style={[styles.screenCopy, lightRoom && styles.captionPlate]}>
                <Text style={styles.screenMeta}>
                  {[heroDetail.year && heroDetail.year !== "Unknown" ? heroDetail.year : null, respondMode ? "Respond" : "Their pick"]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                <Text numberOfLines={2} style={styles.screenTitle}>
                  {heroDetail.title}
                </Text>
                {heroDetail.overview ? (
                  <Text numberOfLines={2} style={styles.screenOverview}>
                    {heroDetail.overview}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>

          <View style={styles.program}>
            <UserAvatar user={activeSwap.partner} size={28} />
            <View style={styles.programCopy}>
              <Text numberOfLines={1} style={styles.programName}>
                {handle}
              </Text>
              <Text numberOfLines={1} style={styles.programList}>
                {respondMode
                  ? "Rate one you've seen, or save one to watch"
                  : "Pick what you want in your inbox this week"}
              </Text>
            </View>
            <ReportButton
              userId={activeSwap.partner.id}
              username={activeSwap.partner.username}
              contentType="swap"
              contentId={activeSwap.id}
              excerpt={partnerFilms.map((film) => film.title).join(", ")}
              noun="swap"
              onBlocked={onBlocked}
            />
          </View>

          <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
            <Text style={styles.blockLabel}>{respondMode ? "Respond with" : "Their hand"}</Text>
            {partnerFilms.map((raw, index) => {
              const item = enrich(raw);
              const key = filmKey(item);
              const inInbox = already.has(key);
              const isSelected = selected.some((pick) => filmKey(pick) === key);
              const isFocused = focused ? filmKey(focused) === key : false;
              const height = posterHeight(POSTER_WIDTH);
              const uri = item.poster_path ? `${posterBaseUrl}${item.poster_path}` : undefined;

              return (
                <Pressable
                  key={key}
                  disabled={(!respondMode && inInbox) || busy}
                  onPress={() => toggle(raw)}
                  style={({ pressed }) => [
                    styles.row,
                    (isSelected || isFocused) && styles.rowOn,
                    inInbox && !respondMode && styles.rowInInbox,
                    pressed && styles.pressed
                  ]}
                >
                  <Text style={styles.rank}>{String(index + 1).padStart(2, "0")}</Text>
                  {uri ? (
                    <Image source={{ uri }} style={[styles.poster, { width: POSTER_WIDTH, height }]} transition={220} />
                  ) : (
                    <View style={[styles.poster, styles.posterFallback, { width: POSTER_WIDTH, height }]} />
                  )}
                  <View style={styles.rowCopy}>
                    <Text numberOfLines={2} style={styles.filmTitle}>
                      {item.title}
                    </Text>
                    <Text numberOfLines={1} style={styles.filmMeta}>
                      {[
                        item.year && item.year !== "Unknown" ? item.year : null,
                        inInbox ? "In inbox" : isSelected ? "Selected" : item.media_type === "tv" ? "Series" : "Film"
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                    {item.overview ? (
                      <Text numberOfLines={2} style={styles.filmOverview}>
                        {item.overview}
                      </Text>
                    ) : null}
                  </View>
                  <View style={[styles.mark, (isSelected || inInbox || respondMode) && styles.markOn]}>
                    <Ionicons
                      name={inInbox ? "checkmark-done" : isSelected ? "checkmark" : respondMode ? "swap-horizontal" : "add"}
                      size={14}
                      color={isSelected || inInbox || respondMode ? colors.background : colors.muted}
                    />
                  </View>
                </Pressable>
              );
            })}

            {needsResponse ? (
              <View style={styles.tools}>
                <Text style={styles.toolsNote}>
                  {respondMode
                    ? "Tap the film you're responding with. Rating it from your inbox counts too."
                    : "Then respond: rate one you've seen, or save one to watch."}
                </Text>
                <TextAction
                  label={respondMode ? "Back to picking films" : "Respond to the swap"}
                  icon={respondMode ? "arrow-back" : "arrow-forward"}
                  muted={respondMode}
                  onPress={() => {
                    setRespondMode((value) => !value);
                    setRespondTarget(null);
                  }}
                />
              </View>
            ) : null}

            {canSkipFilmSwap(activeSwap) ? (
              <View style={styles.tools}>
                <Text style={styles.toolsNote}>{handle} hasn&apos;t opened the swap yet.</Text>
                <TextAction label="Find someone else" icon="swap-horizontal" muted onPress={() => void handleSkip()} />
              </View>
            ) : null}

            {needsExtra ? (
              <Pressable
                disabled={busy}
                onPress={() => setExtraSearchOpen(true)}
                style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
              >
                <Text style={styles.secondaryBtnText}>
                  {extraDraft.length > 0
                    ? `Add pick ${extraDraft.length + 1}/${FILM_SWAP_EXTRA_PICKS}`
                    : `Add ${FILM_SWAP_EXTRA_PICKS} more for them`}
                </Text>
              </Pressable>
            ) : null}
            {needsExtra && extraDraft.length > 0 ? (
              <TextAction
                label={`Send just ${extraDraft[0].title}`}
                icon="send-outline"
                muted
                onPress={() => void sendExtraPicks(extraDraft)}
              />
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            {busy ? (
              <ActivityIndicator color={colors.text} />
            ) : respondTarget ? (
              <View style={styles.respondChoice}>
                <Text numberOfLines={1} style={styles.respondTitle}>
                  Respond with {enrich(respondTarget).title}
                </Text>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: seenAll }}
                  onPress={() => setSeenAll((value) => !value)}
                  style={styles.check}
                >
                  <Ionicons
                    name={seenAll ? "checkbox" : "square-outline"}
                    size={16}
                    color={seenAll ? colors.text : colors.muted}
                  />
                  <Text style={styles.checkText}>I&apos;ve seen all their picks. Ask for 2 more.</Text>
                </Pressable>
                <CommitButton label="Seen it, rate it" ready onPress={() => setRatingTarget(respondTarget)} />
                <TextAction
                  label="Save to watch instead"
                  icon="bookmark-outline"
                  onPress={() => void saveAsResponse(respondTarget)}
                />
                <TextAction label="Pick another" icon="arrow-back" muted onPress={() => setRespondTarget(null)} />
              </View>
            ) : respondMode ? (
              <Pressable onPress={onClose} style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}>
                <Text style={styles.primaryBtnText}>Done</Text>
              </Pressable>
            ) : (
              <Pressable
                disabled={selected.length === 0 || selectable.length === 0}
                onPress={() => void addToInbox()}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  (selected.length === 0 || selectable.length === 0) && styles.primaryBtnDisabled,
                  pressed && styles.pressed
                ]}
              >
                <Text style={styles.primaryBtnText}>
                  {selected.length === 0 ? "Select films for inbox" : `Add ${selected.length} to inbox`}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>

      <QuickRatingModal
        visible={ratingTarget != null}
        tmdb={ratingTarget}
        onClose={() => setRatingTarget(null)}
        onSubmit={({ stars, isFavorite }) => handleRate(stars, isFavorite)}
      />
      <MovieSearchModal
        visible={extraSearchOpen}
        onClose={() => setExtraSearchOpen(false)}
        subtitle={`Pick something ${handle} probably hasn't seen.`}
        onSelect={(item) => void handleExtraPick(item)}
      />
    </Modal>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: "flex-end"
    },
    scrim: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.62)"
    },
    sheet: {
      backgroundColor: colors.background,
      maxHeight: "92%"
    },
    header: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      flex: 1,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    pill: {
      alignItems: "center",
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: 4,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2
    },
    pillText: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 10,
    },
    close: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13
    },
    screen: {
      height: SCREEN_HEIGHT,
      justifyContent: "flex-end",
      overflow: "hidden"
    },
    still: {
      ...StyleSheet.absoluteFill
    },
    stillFallback: {
      backgroundColor: colors.border
    },
    screenShade: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.34)"
    },
    screenCopy: {
      gap: 4,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md
    },
    captionPlate: {
      backgroundColor: "#000"
    },
    screenMeta: {
      ...type.ui,
      color: "rgba(255,255,255,0.72)",
      fontSize: 10,
    },
    screenTitle: {
      ...type.display,
      color: "#fff",
      fontSize: 22,
      lineHeight: 26
    },
    screenOverview: {
      ...type.ui,
      color: "rgba(255,255,255,0.78)",
      fontSize: 12,
      lineHeight: 16,
      marginTop: 2
    },
    program: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md
    },
    programCopy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    programName: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 16
    },
    programList: {
      ...type.quote,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    list: {
      gap: spacing.xs,
      paddingBottom: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md
    },
    blockLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
      marginBottom: spacing.xs,
      textTransform: "uppercase"
    },
    row: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      paddingVertical: spacing.sm
    },
    rowOn: {
      backgroundColor: colors.card,
      marginHorizontal: -spacing.sm,
      paddingHorizontal: spacing.sm
    },
    rowInInbox: {
      opacity: 0.5
    },
    rank: {
      ...type.display,
      color: colors.muted,
      fontSize: 12,
      letterSpacing: 0.6,
      width: 28
    },
    poster: {
      borderRadius: POSTER_RADIUS
    },
    posterFallback: {
      backgroundColor: colors.border
    },
    rowCopy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    filmTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15,
      lineHeight: 19
    },
    filmMeta: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12,
      lineHeight: 16
    },
    filmOverview: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11,
      lineHeight: 15,
      marginTop: 2,
      opacity: 0.9
    },
    mark: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: 14,
      borderWidth: 1,
      height: 28,
      justifyContent: "center",
      width: 28
    },
    markOn: {
      backgroundColor: colors.text,
      borderColor: colors.text
    },
    tools: {
      gap: spacing.xs,
      paddingTop: spacing.md
    },
    toolsNote: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12,
      lineHeight: 17
    },
    respondChoice: {
      gap: spacing.xs
    },
    respondTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 14
    },
    check: {
      alignItems: "center",
      flexDirection: "row",
      gap: 6,
      minHeight: 36
    },
    checkText: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 12
    },
    secondaryBtn: {
      alignItems: "center",
      marginTop: spacing.sm,
      minHeight: 44,
      paddingVertical: spacing.sm
    },
    secondaryBtnText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 14
    },
    footer: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      minHeight: 52,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm
    },
    primaryBtn: {
      alignItems: "center",
      justifyContent: "center",
      minHeight: 48,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    primaryBtnDisabled: {
      opacity: 0.4
    },
    primaryBtnText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 15
    },
    pressed: {
      opacity: 0.86
    }
  });
}
