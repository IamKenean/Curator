import { useMemo } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { Text } from "./AppText";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { POSTER_CARD_WIDTH, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../theme";
import type { TmdbSearchResult } from "../types";

type PosterCardProps = {
  item: TmdbSearchResult;
  selected?: boolean;
  compact?: boolean;
  onPress?: () => void;
};

export function PosterCard({ item, selected, compact = false, onPress }: PosterCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const posterUri = item.poster_path ? `${posterBaseUrl}${item.poster_path}` : undefined;

  return (
    <TouchableOpacity
      accessibilityRole={onPress ? "button" : undefined}
      activeOpacity={0.85}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.card, compact && styles.cardCompact, selected && styles.selected]}
    >
      {posterUri ? (
        <Image source={{ uri: posterUri }} style={[styles.poster, compact && styles.posterCompact]} transition={220} />
      ) : (
        <View style={[styles.poster, compact && styles.posterCompact, styles.posterFallback]}>
          <Ionicons name="film-outline" size={compact ? 14 : 18} color={colors.muted} />
        </View>
      )}
      <View style={styles.meta}>
        <Text numberOfLines={compact ? 1 : 2} style={[styles.title, compact && styles.titleCompact]}>
          {item.title}
        </Text>
        <Text style={[styles.sub, compact && styles.subCompact]}>
          {[item.year && item.year !== "Unknown" ? item.year : null, item.media_type === "tv" ? "Series" : "Film"]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

/** An open row: poster and title on the page, no box. Selection is an accent rule on the left. */
function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      borderLeftColor: "transparent",
      borderLeftWidth: 2,
      flexDirection: "row",
      gap: spacing.md,
      paddingVertical: spacing.xs
    },
    cardCompact: {
      gap: spacing.sm,
      paddingVertical: 2
    },
    selected: {
      borderLeftColor: colors.accent,
      paddingLeft: spacing.sm
    },
    poster: {
      borderRadius: POSTER_RADIUS,
      height: posterHeight(POSTER_CARD_WIDTH),
      width: POSTER_CARD_WIDTH
    },
    posterCompact: {
      height: posterHeight(48),
      width: 48
    },
    posterFallback: {
      backgroundColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    meta: {
      flex: 1,
      gap: spacing.xs,
      justifyContent: "center"
    },
    title: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 17,
      lineHeight: 22
    },
    titleCompact: {
      fontSize: 14,
      lineHeight: 18
    },
    sub: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    },
    subCompact: {
      fontSize: 11
    }
  });
}
