import { useMemo } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import type { TasteMatchCard } from "../../../lib/rankingsArenaTypes";
import { useTheme } from "../../../providers/ThemeProvider";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../../../theme";

const CARD_WIDTH = 248;
const STILL_WIDTH = 48;

type TasteMatchArenaCardProps = {
  match: TasteMatchCard;
  onPress: () => void;
};

export const TASTE_MATCH_CARD_WIDTH = CARD_WIDTH;

export function TasteMatchArenaCard({ match, onPress }: TasteMatchArenaCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const shared = match.detail.shared.slice(0, 4);
  const friendName = match.friend?.username ?? "friend";
  const split = match.detail.biggest_disagreement;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <Text numberOfLines={1} style={styles.names}>
        You & @{friendName}
      </Text>
      <Text style={styles.count}>
        {shared.length === 1
          ? "One film on both lists"
          : `${shared.length} films on both lists`}
      </Text>

      {shared.length > 0 ? (
        <View style={styles.stills}>
          {shared.map((film) => {
            const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;
            const height = posterHeight(STILL_WIDTH);

            return (
              <View key={`${film.media_type}-${film.tmdb_id}`} style={styles.stillSlot}>
                {uri ? (
                  <Image source={{ uri }} style={[styles.still, { width: STILL_WIDTH, height }]} transition={220} />
                ) : (
                  <View style={[styles.still, styles.stillFallback, { width: STILL_WIDTH, height }]}>
                    <Text style={styles.stillFallbackText}>{film.title.slice(0, 1)}</Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      ) : null}

      {split ? (
        <Text numberOfLines={1} style={styles.split}>
          Split on “{split.title}”
        </Text>
      ) : null}
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      gap: spacing.sm,
      width: CARD_WIDTH
    },
    pressed: {
      opacity: 0.7
    },
    names: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 16
    },
    count: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    },
    stills: {
      flexDirection: "row",
      gap: 2
    },
    stillSlot: {
      flexShrink: 0
    },
    still: {
      borderRadius: POSTER_RADIUS
    },
    stillFallback: {
      backgroundColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    stillFallbackText: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    split: {
      ...type.quote,
      color: colors.muted,
      fontSize: 14
    }
  });
}
