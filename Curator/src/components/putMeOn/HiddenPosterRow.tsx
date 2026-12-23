import { useMemo } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { fonts, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing } from "../../theme";
import type { TmdbSearchResult } from "../../types";

type HiddenPosterRowProps = {
  posters: TmdbSearchResult[];
  extraCount?: number;
  size?: "sm" | "md";
  hidden?: boolean;
  /** Slight accent (red) outline — used for put-ons on your active request. */
  accentOutline?: boolean;
  onPressPoster?: (film: TmdbSearchResult) => void;
};

const SIZES = {
  sm: { width: 44, fontSize: 11 },
  md: { width: 62, fontSize: 12 }
} as const;

export function HiddenPosterRow({
  posters,
  extraCount = 0,
  size = "md",
  hidden = true,
  accentOutline = false,
  onPressPoster
}: HiddenPosterRowProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors, accentOutline), [accentOutline, colors]);
  const dims = SIZES[size];
  const height = posterHeight(dims.width);

  return (
    <View style={styles.row}>
      {posters.map((item) => {
        const uri = item.poster_path ? `${posterBaseUrl}${item.poster_path}` : undefined;
        const canPress = Boolean(onPressPoster) && !hidden;

        const posterContent = (
          <>
            {uri ? (
              <Image source={{ uri }} style={[styles.poster, hidden && styles.posterHidden]} transition={220} />
            ) : (
              <View style={[styles.poster, styles.posterFallback]} />
            )}
            {hidden ? <View style={[styles.veil, { borderRadius: POSTER_RADIUS }]} /> : null}
          </>
        );

        return (
          <View
            key={`${item.media_type}-${item.id}`}
            style={[styles.posterWrap, { borderRadius: POSTER_RADIUS, height, width: dims.width }]}
          >
            {canPress ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => onPressPoster?.(item)}
                style={({ pressed }) => [styles.posterPressable, pressed && styles.posterPressed]}
              >
                {posterContent}
              </Pressable>
            ) : (
              posterContent
            )}
          </View>
        );
      })}
      {extraCount > 0 ? (
        <View style={[styles.moreCard, { borderRadius: POSTER_RADIUS, height, width: dims.width }]}>
          <Text style={[styles.moreText, { fontSize: dims.fontSize }]}>+{extraCount}</Text>
        </View>
      ) : null}
    </View>
  );
}

function createStyles(colors: ColorScheme, accentOutline: boolean) {
  return StyleSheet.create({
    row: {
      flexDirection: "row",
      gap: spacing.xs + 2
    },
    posterWrap: {
      borderColor: accentOutline ? colors.accent : "transparent",
      borderWidth: accentOutline ? 1.5 : 0,
      overflow: "hidden"
    },
    posterPressable: {
      height: "100%",
      width: "100%"
    },
    posterPressed: {
      opacity: 0.85
    },
    poster: {
      height: "100%",
      width: "100%"
    },
    posterHidden: {
      opacity: 0.55
    },
    posterFallback: {
      backgroundColor: colors.border
    },
    veil: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.42)"
    },
    moreCard: {
      alignItems: "center",
      backgroundColor: colors.background,
      borderColor: accentOutline ? colors.accent : colors.border,
      borderWidth: accentOutline ? 1.5 : 1,
      justifyContent: "center"
    },
    moreText: {
      color: colors.muted,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    }
  });
}
