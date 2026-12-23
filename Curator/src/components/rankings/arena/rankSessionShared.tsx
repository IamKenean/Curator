import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import { Easing } from "react-native-reanimated";
import type { ArenaFilmRef } from "../../../lib/rankingsArenaTypes";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { POSTER_RADIUS, posterBaseUrlFor, posterHeight, spacing, type } from "../../../theme";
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
  const uri = film.poster_path ? `${posterBaseUrlFor(width)}${film.poster_path}` : undefined;

  return (
    <View style={[styles.posterFrame, elevated && styles.posterFrameElevated, { width, height }]}>
      {uri ? (
        <Image source={{ uri }} style={[styles.posterImage, { width, height }]} transition={220} />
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
      {practiceMode ? <Text style={styles.practiceBadgeText}>Practice mode</Text> : null}
      <View style={styles.resultsBadge}>
        <Ionicons name="checkmark-circle-outline" size={28} color={styles.resultsAccent.color} />
      </View>
      <Text style={styles.resultsTitle}>{title}</Text>
      <Text style={styles.resultsCopy}>{copy}</Text>

      <View style={styles.resultsList}>
        {slots.map((film, index) =>
          film ? (
            <View key={filmKey(film)} style={styles.resultsRow}>
              <Text style={styles.resultsRank}>{index + 1}</Text>
              <RankSessionFilmPoster film={film} styles={styles} width={40} />
              <Text numberOfLines={1} style={styles.resultsFilmTitle}>
                {film.title}
              </Text>
            </View>
          ) : null
        )}
      </View>

      <Pressable onPress={onClose} style={({ pressed }) => [styles.doneButton, pressed && styles.doneButtonPressed]}>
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
      ...type.display,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase",
      color: colors.accent
    },
    eyebrowBlind: {
      color: colors.text
    },
    title: {
      ...type.display,
      color: colors.text,
      fontSize: 22,
      lineHeight: 26
    },
    subtitle: {
      ...type.quote,
      color: colors.muted,
      fontSize: 14,
      lineHeight: 19,
      marginTop: 2
    },
    closeButton: {
      alignItems: "center",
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
      height: 2,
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
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      marginTop: spacing.sm,
      textAlign: "center"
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
      borderRadius: POSTER_RADIUS,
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
      borderRadius: POSTER_RADIUS
    },
    posterFallback: {
      backgroundColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    posterFallbackText: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 24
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
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderStyle: "dashed",
      borderWidth: 1,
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
      ...type.display,
      color: colors.muted,
      fontSize: 11,
      fontVariant: ["tabular-nums"]
    },
    slotLabelFilled: {
      color: colors.accent
    },
    slotEmpty: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: StyleSheet.hairlineWidth,
      justifyContent: "center"
    },
    results: {
      alignItems: "center",
      flex: 1,
      gap: spacing.sm,
      justifyContent: "center",
      paddingBottom: spacing.xl
    },
    practiceBadgeText: {
      ...type.display,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase",
      color: colors.accent
    },
    resultsBadge: {
      marginBottom: spacing.xs
    },
    resultsAccent: {
      color: colors.accent
    },
    resultsTitle: {
      ...type.display,
      color: colors.text,
      fontSize: 26,
      lineHeight: 30,
      textAlign: "center"
    },
    resultsCopy: {
      ...type.quote,
      color: colors.muted,
      fontSize: 15,
      lineHeight: 21,
      marginBottom: spacing.lg,
      maxWidth: 280,
      textAlign: "center"
    },
    resultsList: {
      alignSelf: "stretch",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth
    },
    resultsRow: {
      alignItems: "center",
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.md,
      paddingVertical: spacing.sm
    },
    resultsRank: {
      ...type.display,
      color: colors.accent,
      fontSize: 18,
      fontVariant: ["tabular-nums"],
      textAlign: "right",
      width: 24
    },
    resultsFilmTitle: {
      ...type.uiMedium,
      color: colors.text,
      flex: 1,
      fontSize: 15
    },
    doneButton: {
      alignItems: "center",
      alignSelf: "stretch",
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      marginTop: spacing.lg,
      paddingVertical: spacing.md
    },
    doneButtonPressed: {
      opacity: 0.6
    },
    doneButtonText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 16,
      textAlign: "center"
    }
  });
}
