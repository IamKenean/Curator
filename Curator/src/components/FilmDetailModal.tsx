import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { ActivityIndicator, Dimensions, Linking, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getTmdbTitleDetail } from "../lib/tmdb";
import { getTitleRating, saveTitleRating } from "../lib/titleRatings";
import { addToWatchlist, isInWatchlist, removeFromWatchlist } from "../lib/watchlist";
import { useAuth } from "../providers/AuthProvider";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { backdropBaseUrl, POSTER_CARD_WIDTH, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../theme";
import type { MediaType, TmdbSearchResult, TmdbTitleDetail } from "../types";
import { formatStarRating } from "../lib/ratings";
import { QuickRatingModal } from "./QuickRatingModal";
import { showError, showToast } from "./Toast";

const HERO_HEIGHT = Math.round(Dimensions.get("window").height * 0.46);
const POSTER_WIDTH = POSTER_CARD_WIDTH;
const POSTER_HEIGHT = posterHeight(POSTER_WIDTH);
const POSTER_OVERHANG = 56;
const POSTER_RIGHT = spacing.xl + 10;
const TITLE_POSTER_ANCHOR = POSTER_HEIGHT * (2 / 12);
const FOOTER_HEIGHT = 56;

type FilmDetailModalProps = {
  visible: boolean;
  title: TmdbSearchResult | null;
  onClose: () => void;
};

function formatRuntime(minutes: number | null) {
  if (!minutes || minutes <= 0) {
    return null;
  }

  return `${minutes} min`;
}

function tmdbStars(voteAverage: number | null) {
  if (voteAverage == null || voteAverage <= 0) {
    return null;
  }

  return (voteAverage / 2).toFixed(1);
}

/** Five stars filled to `value` (0–5), halves included. */
function StarScale({ value, color, size = 13 }: { value: number; color: string; size?: number }) {
  return (
    <View style={styles.starScale}>
      {[0, 1, 2, 3, 4].map((index) => {
        const name = value >= index + 1 ? "star" : value >= index + 0.5 ? "star-half" : "star-outline";
        return <Ionicons key={index} name={name} size={size} color={color} />;
      })}
    </View>
  );
}

function BannerFade({ backgroundColor }: { backgroundColor: string }) {
  return (
    <LinearGradient
      colors={["transparent", backgroundColor]}
      locations={[0.15, 1]}
      pointerEvents="none"
      style={styles.fadeContainer}
    />
  );
}

export function FilmDetailModal({ visible, title, onClose }: FilmDetailModalProps) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [detail, setDetail] = useState<TmdbTitleDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [ratingOpen, setRatingOpen] = useState(false);
  const [savedRating, setSavedRating] = useState(0);
  const [onWatchlist, setOnWatchlist] = useState(false);
  const [watchlistBusy, setWatchlistBusy] = useState(false);

  useEffect(() => {
    if (!visible || !title) {
      setDetail(null);
      setSavedRating(0);
      setOnWatchlist(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    void getTmdbTitleDetail(title.id, title.media_type)
      .then((loaded) => {
        if (!cancelled) {
          setDetail(loaded);
        }
      })
      .catch((error: Error) => {
        if (!cancelled) {
          showError("Could not load title", error.message);
          onClose();
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    if (user) {
      void Promise.all([
        getTitleRating(user.id, title.id, title.media_type),
        isInWatchlist(user.id, title)
      ]).then(([rating, watchlisted]) => {
        if (!cancelled) {
          setSavedRating(rating?.rating_value ?? 0);
          setOnWatchlist(watchlisted);
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [onClose, title, user, visible]);

  const display = detail ?? title;
  const backdropUri =
    detail?.backdrop_path != null ? `${backdropBaseUrl}${detail.backdrop_path}` : null;

  async function openTrailer() {
    if (!detail?.trailer_key) {
      showToast("No trailer", "TMDB does not have a trailer for this title yet.");
      return;
    }

    const url = `https://www.youtube.com/watch?v=${detail.trailer_key}`;
    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      showError("Could not open trailer");
      return;
    }

    await Linking.openURL(url);
  }

  async function handleWatchlistPress() {
    if (!user || !display) {
      showToast("Sign in required", "Sign in to save titles to your watchlist.");
      return;
    }

    setWatchlistBusy(true);
    try {
      if (onWatchlist) {
        await removeFromWatchlist(user.id, display);
        setOnWatchlist(false);
      } else {
        await addToWatchlist(user.id, display);
        setOnWatchlist(true);
      }
    } catch (error) {
      showError("Watchlist error", (error as Error).message);
    } finally {
      setWatchlistBusy(false);
    }
  }

  async function handleQuickRating(input: { stars: number; isFavorite: boolean }) {
    if (!user || !display) {
      showToast("Sign in required", "Sign in to rate titles.");
      return;
    }

    const saved = await saveTitleRating(user.id, display, input);
    setSavedRating(saved.rating_value);
  }

  const posterUri = display?.poster_path ? `${posterBaseUrl}${display.poster_path}` : null;
  const runtimeLabel = formatRuntime(detail?.runtime_minutes ?? null);
  const ratingLabel = tmdbStars(detail?.vote_average ?? null);
  const yearLabel = display && display.year !== "Unknown" && display.year ? display.year : null;
  const directorHeading = detail?.director
    ? [yearLabel, "Directed by"].filter(Boolean).join(" · ")
    : yearLabel;

  const heroHeight = HERO_HEIGHT + insets.top;
  const posterTopInHero = heroHeight - POSTER_HEIGHT + POSTER_OVERHANG;
  const titleAnchorTop = posterTopInHero + TITLE_POSTER_ANCHOR;
  const modalVisible = visible && Boolean(title);

  return (
    <Modal
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      visible={modalVisible}
      onRequestClose={onClose}
    >
      {display ? (
      <View style={styles.root}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: FOOTER_HEIGHT + insets.bottom + spacing.xl * 2 }
          ]}
        >
          <View style={[styles.hero, { height: heroHeight }]}>
            <View style={styles.bannerClip} pointerEvents="none">
              {backdropUri ? (
                <Image contentFit="cover" source={{ uri: backdropUri }} style={styles.banner} />
              ) : posterUri ? (
                <Image contentFit="cover" source={{ uri: posterUri }} style={styles.banner} blurRadius={10} />
              ) : (
                <View style={[styles.banner, styles.bannerFallback]} />
              )}

              <View style={styles.bannerTopShade} />
              <BannerFade backgroundColor={colors.background} />
            </View>

            <Pressable
              hitSlop={12}
              onPress={onClose}
              style={[styles.iconButton, { top: insets.top + spacing.sm }]}
            >
              <Ionicons name="chevron-back" size={20} color={colors.text} />
            </Pressable>
            {posterUri ? (
              <View style={styles.posterFrame}>
                <Image source={{ uri: posterUri }} style={styles.posterThumb} />
              </View>
            ) : null}

            <View style={[styles.heroContent, { top: titleAnchorTop - 2 }]}>
              <View style={styles.titleCopy}>
                <Text style={styles.title}>{display.title}</Text>
                {directorHeading ? <Text style={styles.creditHeading}>{directorHeading}</Text> : null}
                {detail?.director ? <Text style={styles.directorName}>{detail.director}</Text> : null}
                <View style={styles.trailerRow}>
                  {detail?.trailer_key ? (
                    <Pressable hitSlop={8} onPress={() => void openTrailer()} style={styles.trailerButton}>
                      <Ionicons name="play" size={12} color={colors.accent} />
                      <Text style={styles.trailerText}>Trailer</Text>
                    </Pressable>
                  ) : null}
                  {runtimeLabel ? <Text style={styles.runtime}>{runtimeLabel}</Text> : null}
                </View>
              </View>
            </View>
          </View>

          <View style={styles.body}>
            {loading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator color={colors.accent} size="small" />
              </View>
            ) : null}

            {display.overview ? <Text style={styles.overview}>{display.overview}</Text> : null}

            {ratingLabel || savedRating > 0 ? (
              <View style={styles.ratingsBlock}>
                <Text style={styles.sectionLabel}>Ratings</Text>
                {savedRating > 0 ? (
                  <View style={styles.ratingLine}>
                    <Text style={styles.ratingSource}>You</Text>
                    <StarScale value={savedRating} color={colors.star} />
                    <Text style={styles.ratingValue}>{formatStarRating(savedRating)}</Text>
                  </View>
                ) : null}
                {ratingLabel ? (
                  <View style={styles.ratingLine}>
                    <Text style={styles.ratingSource}>TMDB</Text>
                    <StarScale value={Number(ratingLabel)} color={colors.muted} />
                    <Text style={styles.ratingValue}>{ratingLabel}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </ScrollView>

        <View style={[styles.footerBar, { paddingBottom: insets.bottom + spacing.sm }]}>
          <Pressable
            accessibilityRole="button"
            disabled={watchlistBusy}
            onPress={() => void handleWatchlistPress()}
            style={({ pressed }) => [styles.footerAction, pressed && styles.footerActionPressed]}
          >
            <Ionicons
              name={onWatchlist ? "checkmark" : "add"}
              size={16}
              color={onWatchlist ? colors.success : colors.muted}
            />
            <Text style={[styles.secondaryActionText, onWatchlist && styles.secondaryActionTextActive]}>
              {onWatchlist ? "On your watchlist" : "Watchlist"}
            </Text>
          </Pressable>
          <View style={styles.footerDivider} />
          <Pressable
            accessibilityRole="button"
            onPress={() => setRatingOpen(true)}
            style={({ pressed }) => [styles.footerAction, pressed && styles.footerActionPressed]}
          >
            <Ionicons name={savedRating ? "star" : "star-outline"} size={16} color={colors.accent} />
            <Text style={styles.primaryActionText}>{savedRating ? "Update rating" : "Rate"}</Text>
          </Pressable>
        </View>

        <QuickRatingModal
          initialStars={savedRating}
          tmdb={display}
          visible={ratingOpen}
          onClose={() => setRatingOpen(false)}
          onSubmit={handleQuickRating}
        />
      </View>
      ) : (
        <View style={[styles.root, styles.loadingRoot]}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  starScale: {
    flexDirection: "row",
    gap: 2
  },
  fadeContainer: {
    bottom: -spacing.lg,
    height: HERO_HEIGHT * 0.88,
    left: 0,
    position: "absolute",
    right: 0
  }
});

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    root: {
      backgroundColor: colors.background,
      flex: 1
    },
    loadingRoot: {
      alignItems: "center",
      justifyContent: "center"
    },
    scrollContent: {
      flexGrow: 1
    },
    hero: {
      position: "relative"
    },
    bannerClip: {
      ...StyleSheet.absoluteFill,
      overflow: "hidden"
    },
    banner: {
      ...StyleSheet.absoluteFill
    },
    bannerFallback: {
      backgroundColor: colors.card
    },
    bannerTopShade: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.18)"
    },
    iconButton: {
      alignItems: "center",
      backgroundColor: "rgba(0,0,0,0.45)",
      borderRadius: 999,
      height: 32,
      justifyContent: "center",
      left: spacing.lg,
      position: "absolute",
      width: 32,
      zIndex: 2
    },
    heroContent: {
      left: 0,
      paddingHorizontal: spacing.lg,
      position: "absolute",
      right: POSTER_WIDTH + POSTER_RIGHT + spacing.md,
      zIndex: 1
    },
    titleCopy: {
      gap: 4,
      minWidth: 0
    },
    title: {
      ...type.display,
      color: colors.text,
      fontSize: 24,
      letterSpacing: 0.3,
      lineHeight: 28
    },
    creditHeading: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      marginTop: spacing.sm,
      textTransform: "uppercase"
    },
    directorName: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 17,
      lineHeight: 21
    },
    posterFrame: {
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: 1,
      bottom: -POSTER_OVERHANG,
      overflow: "hidden",
      position: "absolute",
      right: POSTER_RIGHT,
      zIndex: 2
    },
    posterThumb: {
      backgroundColor: colors.card,
      height: POSTER_HEIGHT,
      width: POSTER_WIDTH
    },
    trailerRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md,
      marginTop: spacing.sm
    },
    body: {
      gap: spacing.lg,
      paddingHorizontal: spacing.lg,
      paddingTop: POSTER_OVERHANG + spacing.xl + spacing.md
    },
    trailerButton: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.xs
    },
    trailerText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 14
    },
    runtime: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    },
    loadingRow: {
      alignItems: "flex-start",
      paddingVertical: spacing.xs
    },
    overview: {
      ...type.ui,
      color: colors.text,
      fontSize: 15,
      lineHeight: 23
    },
    ratingsBlock: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      gap: spacing.sm,
      paddingTop: spacing.lg
    },
    sectionLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    ratingValue: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15,
      fontVariant: ["tabular-nums"]
    },
    ratingSource: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      width: 44
    },
    ratingLine: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm
    },
    footerBar: {
      alignItems: "center",
      backgroundColor: colors.background,
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      bottom: 0,
      flexDirection: "row",
      left: 0,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.xs,
      position: "absolute",
      right: 0
    },
    secondaryActionText: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 15
    },
    secondaryActionTextActive: {
      color: colors.text
    },
    primaryActionText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 15
    },
    // Same quiet commit bar as Send: hairline rule, text actions, no boxes.
    footerAction: {
      alignItems: "center",
      flex: 1,
      flexDirection: "row",
      gap: spacing.sm,
      justifyContent: "center",
      minHeight: 48
    },
    footerActionPressed: {
      opacity: 0.6
    },
    footerDivider: {
      alignSelf: "stretch",
      backgroundColor: colors.border,
      marginVertical: spacing.sm,
      width: StyleSheet.hairlineWidth
    }
  });
}

export function filmTargetFromItem(item: {
  tmdb_id: number;
  media_type: MediaType;
  tmdb?: TmdbSearchResult;
}): TmdbSearchResult {
  if (item.tmdb) {
    return item.tmdb;
  }

  return {
    id: item.tmdb_id,
    media_type: item.media_type,
    title: "Loading",
    year: "",
    poster_path: null
  };
}
