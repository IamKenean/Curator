import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { FilmSwapStackPoster } from "./FilmSwapStackPoster";
import { UserAvatar } from "./UserAvatar";
import {
  getFilmSwapAlert,
  needsInboxSelection,
  needsMyExtraPicks,
  needsMyFilmSwapResponse,
  newExtraPicks,
  type FilmSwap
} from "../lib/filmSwaps";
import { formatStarRating } from "../lib/ratings";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { posterHeight, spacing, type } from "../theme";
import type { TmdbSearchResult } from "../types";

type FilmSwapInboxCardProps = {
  /** Null while the user is waiting in the pool, or out of it when `joinable`. */
  swap: FilmSwap | null;
  joinable?: boolean;
  myPicks: TmdbSearchResult[];
  width: number;
  onPress: () => void;
};

function stackFilms(swap: FilmSwap | null, myPicks: TmdbSearchResult[]) {
  if (swap) {
    const partner = [...swap.partnerPicks, ...swap.partnerExtraPicks].slice(0, 3);
    if (partner.length > 0) {
      return partner;
    }
  }
  return myPicks.slice(0, 3);
}

function swapStatus(swap: FilmSwap) {
  if (needsInboxSelection(swap)) {
    return "Pick films";
  }
  if (needsMyFilmSwapResponse(swap)) {
    return "Respond";
  }
  if (needsMyExtraPicks(swap)) {
    return "Wants 2 more";
  }
  if (newExtraPicks(swap).length > 0) {
    return "New picks";
  }
  if (swap.status !== "complete") {
    return "In inbox";
  }
  const response = swap.partnerResponse;
  if (response?.action === "rated" && response.stars != null) {
    return `${formatStarRating(response.stars)} ★`;
  }
  return "Saved yours";
}

export function FilmSwapInboxCard({ swap, joinable = false, myPicks, width, onPress }: FilmSwapInboxCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const height = posterHeight(width);
  const films = stackFilms(swap, myPicks);
  const alert = swap ? getFilmSwapAlert(swap) : null;
  const label = swap
    ? alert
      ? `${alert.title}. ${alert.line}`
      : `Film swap with @${swap.partner.username}, waiting on them`
    : joinable
      ? "Join a film swap"
      : "Film swap, finding you a match. Tap to change your films";
  const caption = swap ? `@${swap.partner.username} · ${swapStatus(swap)}` : joinable ? "Join a swap" : "Finding a match · Change films";

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.card, { width }]}>
      <View>
        <FilmSwapStackPoster films={films} width={width} height={height} faded={!swap} />
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{joinable && !swap ? "Join swap" : "Film swap"}</Text>
        </View>
      </View>
      <View style={styles.senderRow}>
        {swap ? (
          <UserAvatar user={swap.partner} size={14} />
        ) : (
          <Ionicons name={joinable ? "add-circle-outline" : "swap-horizontal"} size={14} color={colors.accent} />
        )}
        <Text numberOfLines={1} style={styles.username}>
          {caption}
        </Text>
      </View>
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      gap: spacing.xs
    },
    badge: {
      backgroundColor: "rgba(0,0,0,0.78)",
      left: spacing.xs,
      paddingHorizontal: 8,
      paddingVertical: 4,
      position: "absolute",
      top: spacing.xs
    },
    badgeText: {
      ...type.display,
      color: "#fff",
      fontSize: 9,
      letterSpacing: 1.1,
      textTransform: "uppercase"
    },
    senderRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.xs
    },
    username: {
      ...type.ui,
      color: colors.muted,
      flex: 1,
      fontSize: 12
    }
  });
}
