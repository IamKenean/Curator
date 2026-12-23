import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { fonts, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing } from "../../theme";
import type { TmdbSearchResult } from "../../types";

const LIST_ROW_POSTER_WIDTH = 44;
type ListEntryRowsProps = {
  entries: TmdbSearchResult[];
  onAddPress: () => void;
  onRemove: (entry: TmdbSearchResult) => void;
};

export function ListEntryRows({ entries, onAddPress, onRemove }: ListEntryRowsProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.wrap}>
      {entries.map((entry) => {
        const uri = entry.poster_path ? `${posterBaseUrl}${entry.poster_path}` : undefined;

        return (
          <View key={`${entry.media_type}-${entry.id}`} style={styles.row}>
            {uri ? (
              <Image source={{ uri }} style={styles.poster} transition={220} />
            ) : (
              <View style={[styles.poster, styles.posterFallback]}>
                <Text style={styles.posterFallbackText}>?</Text>
              </View>
            )}
            <View style={styles.copy}>
              <Text style={styles.title} numberOfLines={1}>
                {entry.title}
              </Text>
              <Text style={styles.meta}>
                {entry.year} · {entry.media_type === "tv" ? "TV" : "Film"}
              </Text>
            </View>
            <Pressable
              accessibilityLabel="Remove entry"
              hitSlop={8}
              onPress={() => onRemove(entry)}
              style={styles.remove}
            >
              <Text style={styles.removeText}>×</Text>
            </Pressable>
          </View>
        );
      })}

      <Pressable
        accessibilityLabel="Add list entry"
        onPress={onAddPress}
        style={({ pressed }) => [styles.addRow, pressed && styles.addRowPressed]}
      >
        <View style={styles.addIconWrap}>
          <Ionicons name="add" size={18} color={colors.accent} />
        </View>
        <Text style={styles.addLabel}>Add title</Text>
      </Pressable>
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    wrap: {
      gap: spacing.sm
    },
    row: {
      alignItems: "center",
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 12,
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm
    },
    poster: {
      borderRadius: POSTER_RADIUS,
      height: posterHeight(LIST_ROW_POSTER_WIDTH),
      width: LIST_ROW_POSTER_WIDTH
    },
    posterFallback: {
      backgroundColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    posterFallbackText: {
      color: colors.muted,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    copy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    title: {
      color: colors.text,
      fontSize: 15,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    meta: {
      color: colors.muted,
      fontSize: 12
    },
    remove: {
      alignItems: "center",
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderRadius: 999,
      borderWidth: 1,
      height: 28,
      justifyContent: "center",
      width: 28
    },
    removeText: {
      color: colors.muted,
      fontSize: 18,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 20
    },
    addRow: {
      alignItems: "center",
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 12,
      borderStyle: "dashed",
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md
    },
    addRowPressed: {
      borderColor: colors.accent
    },
    addIconWrap: {
      alignItems: "center",
      backgroundColor: "rgba(230, 57, 70, 0.12)",
      borderRadius: 999,
      height: 30,
      justifyContent: "center",
      width: 30
    },
    addLabel: {
      color: colors.accent,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    }
  });
}
