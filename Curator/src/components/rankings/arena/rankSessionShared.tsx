import { Ionicons } from "@expo/vector-icons";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import { Easing } from "react-native-reanimated";
import type { ArenaFilmRef } from "../../../lib/rankingsArenaTypes";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { fonts, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing } from "../../../theme";
import type { LayoutRectangle } from "react-native";

export const RANK_SLOT_COUNT = 5;
export const RANK_RESET_TIMING = { duration: 180, easing: Easing.out(Easing.cubic) };
export const RANK_LIFT_SCALE = 1.02;

export type RankSessionRanking = { film: ArenaFilmRef; rank_position: number };

export type SlotBounds = LayoutRectangle & { pageX: number; pageY: number };

export function filmKey(film: Pick<ArenaFilmRef, "tmdb_id" | "media_type">) {
  return `${film.media_type}-${film.tmdb_id}`;
}

export function findSlotIndex(
  absX: number,
  _absY: number,
  row: SlotBounds | null,
  occupied: boolean[]
): number | null {
  if (!row) {
    return null;
  }

  const slotWidth = row.width / RANK_SLOT_COUNT;
  const clampedX = Math.min(row.pageX + row.width - 1, Math.max(row.pageX, absX));
  const index = Math.min(RANK_SLOT_COUNT - 1, Math.max(0, Math.floor((clampedX - row.pageX) / slotWidth)));

  if (!occupied[index]) {
    return index;
  }

  for (let distance = 1; distance < RANK_SLOT_COUNT; distance += 1) {
    const left = index - distance;
    const right = index + distance;
    if (left >= 0 && !occupied[left]) {
      return left;
    }
    if (right < RANK_SLOT_COUNT && !occupied[right]) {
      return right;
    }
  }

  return null;
}

export function RankSessionFilmPoster({
  film,
  width,
  styles,
  elevated
}: {
  film: ArenaFilmRef;
  width: number;
  styles: ReturnType<typeof createRankSessionStyles>;
  elevated?: boolean;
}) {
  const height = posterHeight(width);
  const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;

  return (
    <View style={[styles.posterFrame, elevated && styles.posterFrameElevated, { width, height }]}>
      {uri ? (
        <Image source={{ uri }} style={[styles.posterImage, { width, height }]} />
      ) : (
        <View style={[styles.posterImage, styles.posterFallback, { width, height }]}>
          <Text style={styles.posterFallbackText}>{film.title.slice(0, 1)}</Text>
        </View>
      )}
    </View>
  );
}

export function RankSessionResults({
  slots,
  styles,
  title,
  copy,
  onClose,
  practiceMode = false
}: {
  slots: (ArenaFilmRef | null)[];
  styles: ReturnType<typeof createRankSessionStyles>;
  title: string;
  copy: string;
  onClose: () => void;
  practiceMode?: boolean;
}) {
  return (
    <View style={styles.results}>
      {practiceMode ? (
        <View style={styles.practiceBadge}>
          <Text style={styles.practiceBadgeText}>Practice mode</Text>
        </View>
      ) : null}
      <View style={styles.resultsBadge}>
        <Ionicons name="checkmark-circle" size={28} color={styles.resultsAccent.color} />
      </View>
      <Text style={styles.resultsTitle}>{title}</Text>
      <Text style={styles.resultsCopy}>{copy}</Text>

      <View style={styles.resultsList}>
        {slots.map((film, index) =>
          film ? (
            <View key={filmKey(film)} style={styles.resultsRow}>
              <Text style={styles.resultsRank}>#{index + 1}</Text>
              <RankSessionFilmPoster film={film} styles={styles} width={40} />
              <Text numberOfLines={1} style={styles.resultsFilmTitle}>
                {film.title}
              </Text>
            </View>
          ) : null
        )}
      </View>

      <Pressable onPress={onClose} style={styles.doneButton}>
        <Text style={styles.doneButtonText}>Done</Text>
      </Pressable>
    </View>
  );
}

export function createRankSessionStyles(colors: ColorScheme) {
  return StyleSheet.create({
    screen: {
      backgroundColor: colors.background,
      flex: 1,
      paddingHorizontal: spacing.lg
    },
    root: {
      flex: 1
    },
    header: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: spacing.md,
      justifyContent: "space-between"
    },
    headerCopy: {
      flex: 1,
      gap: 2
    },
    eyebrow: {
      color: colors.accent,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    eyebrowBlind: {
      color: colors.text
    },
    title: {
      color: colors.text,
      fontSize: 22,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 26
    },
    subtitle: {
      color: colors.muted,
      fontSize: 13,
      marginTop: 2
    },
    closeButton: {
      alignItems: "center",
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 999,
      borderWidth: 1,
      height: 36,
      justifyContent: "center",
      width: 36
    },
    progressRow: {
      flexDirection: "row",
      gap: spacing.xs,
      justifyContent: "center",
      marginTop: spacing.lg
    },
    progressDot: {
      backgroundColor: colors.border,
      borderRadius: 999,
      height: 8,
      width: 28
    },
    progressDotDone: {
      backgroundColor: colors.accent,
      opacity: 0.45
    },
    progressDotActive: {
      backgroundColor: colors.accent,
      opacity: 1,
      width: 36
    },
    stage: {
      alignItems: "center",
      flex: 1,
      justifyContent: "center",
      paddingBottom: spacing.xl
    },
    stageHint: {
      color: colors.muted,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      marginTop: spacing.sm,
      textAlign: "center",
    },
    heroWrap: {
      alignItems: "center",
      position: "relative"
    },
    dragBadge: {
      alignItems: "center",
      backgroundColor: colors.accent,
      borderRadius: 999,
      bottom: -10,
      height: 28,
      justifyContent: "center",
      position: "absolute",
      right: -10,
      width: 28
    },
    posterFrame: {
      borderRadius: POSTER_RADIUS + 2,
      overflow: "hidden"
    },
    posterFrameElevated: {
      elevation: 8,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.28,
      shadowRadius: 12
    },
    posterImage: {
      backgroundColor: colors.border,
      borderRadius: POSTER_RADIUS
    },
    posterFallback: {
      alignItems: "center",
      justifyContent: "center"
    },
    posterFallbackText: {
      color: colors.muted,
      fontSize: 24,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    poolRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
      justifyContent: "center",
      maxWidth: 320
    },
    poolItem: {
      opacity: 1,
      position: "relative"
    },
    poolItemGhost: {
      opacity: 0.18
    },
    slotRow: {
      flexDirection: "row",
      gap: spacing.xs,
      justifyContent: "space-between"
    },
    slot: {
      alignItems: "center",
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 12,
      borderStyle: "dashed",
      borderWidth: 1.5,
      gap: spacing.xs,
      paddingBottom: spacing.sm,
      paddingTop: spacing.xs
    },
    slotHighlighted: {
      backgroundColor: colors.background,
      borderColor: colors.accent,
      borderStyle: "solid"
    },
    slotFilled: {
      borderStyle: "solid",
      opacity: 1
    },
    slotLabel: {
      color: colors.muted,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    slotLabelFilled: {
      color: colors.accent
    },
    slotEmpty: {
      alignItems: "center",
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: 1,
      justifyContent: "center"
    },
    results: {
      alignItems: "center",
      flex: 1,
      gap: spacing.sm,
      justifyContent: "center",
      paddingBottom: spacing.xl
    },
    practiceBadge: {
      backgroundColor: `${colors.accent}22`,
      borderColor: colors.accent,
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4
    },
    practiceBadgeText: {
      color: colors.accent,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    resultsBadge: {
      marginBottom: spacing.xs
    },
    resultsAccent: {
      color: colors.accent
    },
    resultsTitle: {
      color: colors.text,
      fontSize: 26,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    resultsCopy: {
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20,
      marginBottom: spacing.lg,
      maxWidth: 280,
      textAlign: "center"
    },
    resultsList: {
      alignSelf: "stretch",
      gap: spacing.sm
    },
    resultsRow: {
      alignItems: "center",
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 12,
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    resultsRank: {
      color: colors.accent,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      width: 28
    },
    resultsFilmTitle: {
      color: colors.text,
      flex: 1,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    doneButton: {
      alignSelf: "stretch",
      backgroundColor: colors.accent,
      borderRadius: 999,
      marginTop: spacing.lg,
      paddingVertical: spacing.md
    },
    doneButtonText: {
      color: "#fff",
      fontSize: 15,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      textAlign: "center"
    }
  });
}
