import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { memo, useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { Alert, Dimensions, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import { isLightSurface } from "../../lib/colorUtils";
import { getTmdbTitleDetail } from "../../lib/tmdb";
import { hasSeenRankingBackdropTip, markRankingBackdropTipSeen } from "../../lib/rankingBackdropTip";
import {
  getTitleStillSettings,
  peekTitleStillSettings,
  setTitlePosterHidden,
  setTitleStill,
  type TitleStill
} from "../../lib/titleStills";
import { rememberRankingSplashStill, rememberRankingSplashTitles } from "../../lib/rankingSplashIndex";
import { ensureSplashStillFile } from "../../lib/rankingSplashCard";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import { fonts, backdropBaseUrl, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../../theme";
import type { TmdbTitleDetail, UserRanking } from "../../types";
import { BackdropStillSheet } from "../BackdropStillSheet";
import { RankNumber } from "../RankNumber";
import { showError } from "../Toast";

const SCREEN_WIDTH = Dimensions.get("window").width;
export const RANKING_CARD_WIDTH = SCREEN_WIDTH - spacing.sm * 4;
// Uniform height for every rank — variable #1 height is what blew open drag gaps
// (draggable-flatlist measures cells once; height changes invalidate offsets).
const CARD_MIN_HEIGHT = Math.round(RANKING_CARD_WIDTH * 0.94);
const BACKDROP_HEIGHT = Math.round((RANKING_CARD_WIDTH * 9) / 16);
const POSTER_WIDTH = 80;
const POSTER_HEIGHT = posterHeight(POSTER_WIDTH);
const POSTER_OVERHANG = 36;

type Top10RankingRowProps = {
  item: UserRanking;
  /** Visual rank from list index (not stale rank_position during drag). */
  rankPosition: number;
  drag?: () => void;
  isActive?: boolean;
  onRemove?: () => void;
};

function HeroFade({ backgroundColor, height }: { backgroundColor: string; height: number }) {
  return (
    <LinearGradient
      colors={["transparent", backgroundColor]}
      locations={[0, 1]}
      pointerEvents="none"
      style={[fadeStyles.fade, { height: height * 0.35 }]}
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

function Top10RankingRowComponent({ item, rankPosition, drag, isActive, onRemove }: Top10RankingRowProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lightRoom = isLightSurface(colors.background);
  const [detail, setDetail] = useState<TmdbTitleDetail | null>(null);
  const [chosenStill, setChosenStill] = useState<string | null>(null);
  const [posterHidden, setPosterHidden] = useState(false);
  const [stillPickerOpen, setStillPickerOpen] = useState(false);
  const [showBackdropTip, setShowBackdropTip] = useState(false);
  const isFirst = rankPosition === 1;
  const canEditStill = Boolean(onRemove || drag);

  useEffect(() => {
    let cancelled = false;
    void getTmdbTitleDetail(item.tmdb_id, item.media_type)
      .then((loaded) => {
        if (!cancelled) {
          setDetail(loaded);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDetail(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [item.media_type, item.tmdb_id]);

  useEffect(() => {
    let cancelled = false;
    const apply = (still: TitleStill) => {
      if (!cancelled) {
        setChosenStill(still.path);
        setPosterHidden(still.hidePoster);
      }
    };
    // This device's copy first, so the card doesn't show the wrong still while the server answers.
    void peekTitleStillSettings(item.user_id, item.tmdb_id, item.media_type)
      .then(apply)
      .then(() => getTitleStillSettings(item.user_id, item.tmdb_id, item.media_type))
      .then(apply);
    return () => {
      cancelled = true;
    };
  }, [item.media_type, item.tmdb_id, item.user_id]);

  useEffect(() => {
    if (!isFirst || !canEditStill) {
      setShowBackdropTip(false);
      return;
    }

    let cancelled = false;
    void hasSeenRankingBackdropTip().then((seen) => {
      if (!cancelled) {
        setShowBackdropTip(!seen);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [canEditStill, isFirst]);

  useEffect(() => {
    const path = chosenStill ?? detail?.backdrop_path;
    const title = detail ?? item.tmdb;
    if (title?.title) {
      void rememberRankingSplashTitles(item.user_id, [
        {
          id: item.tmdb_id,
          media_type: item.media_type,
          title: title.title,
          year: title.year
        }
      ]);
    }
    if (!path) {
      return;
    }

    void rememberRankingSplashStill(item.user_id, item.tmdb_id, item.media_type, path);
    void ensureSplashStillFile(path);
  }, [chosenStill, detail, item.media_type, item.tmdb, item.tmdb_id, item.user_id]);

  const display = detail ?? item.tmdb;
  const posterUri = display?.poster_path ? `${posterBaseUrl}${display.poster_path}` : undefined;
  const backdropPath = chosenStill ?? detail?.backdrop_path ?? null;
  const backdropUri = backdropPath ? `${backdropBaseUrl}${backdropPath}` : null;
  const yearLabel = display?.year && display.year !== "Unknown" ? display.year : null;

  function confirmRemove() {
    Alert.alert("Remove from Top 10?", "The film stays rated — it just leaves your canon.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: onRemove }
    ]);
  }

  async function handleChooseStill(path: string) {
    setChosenStill(path);
    setStillPickerOpen(false);
    try {
      await setTitleStill(item.user_id, item.tmdb_id, item.media_type, path);
    } catch (error) {
      showError("Could not save still", (error as Error).message);
    }
  }

  async function handlePosterHidden(hidden: boolean) {
    setPosterHidden(hidden);
    try {
      await setTitlePosterHidden(item.user_id, item.tmdb_id, item.media_type, hidden);
    } catch (error) {
      showError("Could not save", (error as Error).message);
    }
  }

  function openStillPicker() {
    setStillPickerOpen(true);
    if (showBackdropTip) {
      setShowBackdropTip(false);
      void markRankingBackdropTipSeen();
    }
  }

  return (
    <View
      style={[
        styles.card,
        { minHeight: CARD_MIN_HEIGHT },
        isFirst && styles.cardFirst,
        isActive && styles.cardActive
      ]}
    >
      <View style={styles.rankHeader}>
        {drag ? (
          <Pressable
            accessibilityLabel={`Reorder ${display?.title ?? "title"}`}
            accessibilityRole="button"
            hitSlop={8}
            onPressIn={drag}
            style={styles.dragHandle}
          >
            <Ionicons name="reorder-three" size={22} color={colors.muted} />
          </Pressable>
        ) : null}
        <View style={styles.rankTitleGroup}>
          <RankNumber rank={rankPosition} />
          <View style={styles.titleGroup}>
            <Text numberOfLines={2} style={[styles.headerTitle, isFirst && styles.headerTitleFirst]}>
              {display?.title ?? "Unknown title"}
            </Text>
            {yearLabel ? <Text style={styles.headerYear}>{yearLabel}</Text> : null}
          </View>
        </View>
        {onRemove ? (
          <Pressable hitSlop={10} onPress={confirmRemove} style={styles.removeButton}>
            <Ionicons name="close" size={14} color={colors.text} />
          </Pressable>
        ) : null}
      </View>

      <Pressable
        delayLongPress={420}
        disabled={!canEditStill}
        onLongPress={openStillPicker}
        style={[styles.hero, { height: BACKDROP_HEIGHT }]}
      >
        <View style={styles.bannerClip} pointerEvents="none">
          {backdropUri ? (
            <Image contentFit="cover" source={{ uri: backdropUri }} style={styles.banner} transition={260} />
          ) : posterUri ? (
            <Image contentFit="cover" source={{ uri: posterUri }} style={styles.banner} blurRadius={12} transition={220} />
          ) : (
            <View style={[styles.banner, styles.bannerFallback]} />
          )}
          <View style={styles.bannerShade} />
          {lightRoom ? null : <HeroFade backgroundColor={colors.card} height={BACKDROP_HEIGHT} />}
        </View>

        {showBackdropTip ? (
          <View pointerEvents="none" style={styles.backdropTip}>
            <Text style={styles.backdropTipText}>*Hold to change the still or hide the poster</Text>
          </View>
        ) : null}

        {posterUri && !posterHidden ? (
          <View
            pointerEvents="none"
            style={[styles.posterFrame, { width: POSTER_WIDTH, height: POSTER_HEIGHT, bottom: -POSTER_OVERHANG }]}
          >
            <Image source={{ uri: posterUri }} style={styles.posterImage} transition={220} />
          </View>
        ) : null}
      </Pressable>

      <View style={[styles.body, { paddingTop: posterHidden ? spacing.sm : POSTER_OVERHANG + spacing.sm }]}>
        {detail?.tagline ? (
          <Text numberOfLines={1} style={styles.tagline}>
            {detail.tagline.toUpperCase()}
          </Text>
        ) : null}
        {display?.overview ? (
          <Text numberOfLines={3} style={styles.overview}>
            {display.overview}
          </Text>
        ) : (
          <Text style={styles.overviewMuted}>No summary available yet.</Text>
        )}
      </View>

      <BackdropStillSheet
        visible={stillPickerOpen}
        title={display?.title ?? "Untitled"}
        tmdbId={item.tmdb_id}
        mediaType={item.media_type}
        selectedPath={chosenStill ?? detail?.backdrop_path ?? null}
        onClose={() => setStillPickerOpen(false)}
        onSelect={(path) => void handleChooseStill(path)}
        posterHidden={posterHidden}
        onPosterHiddenChange={posterUri ? (hidden) => void handlePosterHidden(hidden) : undefined}
      />
    </View>
  );
}

export const Top10RankingRow = memo(Top10RankingRowComponent);

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      alignSelf: "center",
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: 1,
      // Clip poster overhang inside the measured cell — overflow:visible was inventing drag holes.
      overflow: "hidden",
      width: RANKING_CARD_WIDTH
    },
    cardFirst: {
      borderColor: colors.accent,
      borderWidth: 1.5
    },
    cardActive: {
      elevation: 6,
      opacity: 0.98,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.18,
      shadowRadius: 8
    },
    rankHeader: {
      alignItems: "center",
      backgroundColor: colors.background,
      borderTopLeftRadius: 9,
      borderTopRightRadius: 9,
      flexDirection: "row",
      gap: spacing.sm,
      justifyContent: "space-between",
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2
    },
    dragHandle: {
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 2
    },
    rankTitleGroup: {
      alignItems: "center",
      flex: 1,
      flexDirection: "row",
      gap: spacing.sm,
      minWidth: 0
    },
    titleGroup: {
      flex: 1,
      gap: 1,
      minWidth: 0
    },
    headerTitle: {
      color: colors.text,
      fontSize: 15,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 18
    },
    headerTitleFirst: {
      fontSize: 17,
      lineHeight: 20
    },
    headerYear: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    hero: {
      overflow: "visible",
      position: "relative"
    },
    backdropTip: {
      backgroundColor: "rgba(0,0,0,0.72)",
      left: spacing.sm,
      paddingHorizontal: 8,
      paddingVertical: 4,
      position: "absolute",
      top: spacing.sm,
      zIndex: 3
    },
    backdropTipText: {
      ...type.display,
      color: "#fff",
      fontSize: 8,
      letterSpacing: 0.7,
      textTransform: "uppercase"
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
    removeButton: {
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.xs
    },
    posterFrame: {
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: 1,
      overflow: "hidden",
      position: "absolute",
      right: spacing.md,
      zIndex: 2
    },
    posterImage: {
      height: "100%",
      width: "100%"
    },
    body: {
      gap: spacing.xs,
      paddingBottom: spacing.md,
      paddingHorizontal: spacing.md
    },
    tagline: {
      color: colors.muted,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      letterSpacing: 0.6
    },
    overview: {
      color: colors.text,
      fontSize: 12,
      lineHeight: 17
    },
    overviewMuted: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 17
    }
  });
}

/** One open slot standing in for every empty spot left in the Top 10. */
export function Top10EmptySlotCard({
  nextRank,
  openCount,
  readOnly = false,
  onAdd
}: {
  nextRank: number;
  openCount: number;
  readOnly?: boolean;
  onAdd?: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createEmptyStyles(colors), [colors]);
  const canAdd = !readOnly && Boolean(onAdd);

  return (
    <Pressable
      accessibilityRole={canAdd ? "button" : undefined}
      disabled={!canAdd}
      onPress={onAdd}
      style={({ pressed }) => [styles.card, { height: CARD_MIN_HEIGHT * 0.42 }, pressed && styles.pressed]}
    >
      {canAdd ? (
        <View style={styles.addRow}>
          <Ionicons name="add" size={16} color={colors.accent} />
          <Text style={styles.addText}>Add your #{nextRank}</Text>
        </View>
      ) : (
        <Text style={styles.text}>Open slot</Text>
      )}
      <Text style={styles.text}>
        {openCount} of 10 {openCount === 1 ? "spot" : "spots"} open
      </Text>
    </Pressable>
  );
}

function createEmptyStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      alignItems: "center",
      alignSelf: "center",
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderStyle: "dashed",
      borderWidth: 1,
      gap: 4,
      justifyContent: "center",
      width: RANKING_CARD_WIDTH
    },
    pressed: {
      opacity: 0.7
    },
    addRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: 4
    },
    addText: {
      color: colors.accent,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    text: {
      color: colors.muted,
      fontSize: 13,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    }
  });
}
