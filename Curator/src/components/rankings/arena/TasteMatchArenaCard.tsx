import { useMemo } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import type { TasteMatchCard } from "../../../lib/rankingsArenaTypes";
import { useTheme } from "../../../providers/ThemeProvider";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { posterBaseUrl, posterHeight, spacing, type } from "../../../theme";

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
      <Text style={styles.quote}>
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
                  <Image source={{ uri }} style={[styles.still, { width: STILL_WIDTH, height }]} />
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
          Split on {split.title}
        </Text>
      ) : null}
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      gap: spacing.sm,
      padding: spacing.md,
      width: CARD_WIDTH
    },
    pressed: {
      opacity: 0.94
    },
    names: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 16
    },
    quote: {
      ...type.quote,
      color: colors.text,
      fontSize: 15,
      lineHeight: 21
    },
    stills: {
      flexDirection: "row",
      gap: 2
    },
    stillSlot: {
      flexShrink: 0
    },
    still: {
      backgroundColor: colors.border
    },
    stillFallback: {
      alignItems: "center",
      justifyContent: "center"
    },
    stillFallbackText: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    split: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    }
  });
}
