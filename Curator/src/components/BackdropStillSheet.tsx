import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { HouseLights } from "./HouseLights";
import { listTmdbBackdrops } from "../lib/tmdb";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { backdropBaseUrl, spacing, type } from "../theme";
import type { MediaType } from "../types";

type BackdropStillSheetProps = {
  visible: boolean;
  title: string;
  tmdbId: number;
  mediaType: MediaType;
  selectedPath: string | null;
  onClose: () => void;
  onSelect: (path: string) => void;
  /** Optional actions under the frames, for places where the still can be swapped or cleared. */
  onPickAnotherFilm?: () => void;
  onRemove?: () => void;
  /** Shows a "Hide poster" check at the top, for cards that lay a poster over the still. */
  posterHidden?: boolean;
  onPosterHiddenChange?: (hidden: boolean) => void;
};

export function BackdropStillSheet({
  visible,
  title,
  tmdbId,
  mediaType,
  selectedPath,
  onClose,
  onSelect,
  onPickAnotherFilm,
  onRemove,
  posterHidden = false,
  onPosterHiddenChange
}: BackdropStillSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [paths, setPaths] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    void listTmdbBackdrops(tmdbId, mediaType)
      .then((next) => {
        if (!cancelled) {
          setPaths(next);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [mediaType, tmdbId, visible]);

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.scrim} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.kicker}>Still</Text>
              <Text numberOfLines={2} style={styles.title}>
                {title}
              </Text>
            </View>
            <Pressable hitSlop={8} onPress={onClose}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>
          {onPosterHiddenChange ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: posterHidden }}
              hitSlop={6}
              onPress={() => onPosterHiddenChange(!posterHidden)}
              style={styles.check}
            >
              <Ionicons
                name={posterHidden ? "checkbox" : "square-outline"}
                size={20}
                color={posterHidden ? colors.accent : colors.muted}
              />
              <Text style={styles.actionText}>Hide poster</Text>
            </Pressable>
          ) : null}
          <Text style={styles.hint}>Tap a frame to use it on this card.</Text>

          {loading ? (
            <HouseLights />
          ) : paths.length === 0 ? (
            <Text style={styles.empty}>No other stills for this title.</Text>
          ) : (
            <ScrollView contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
              {paths.map((path) => {
                const selected = path === selectedPath;
                return (
                  <Pressable
                    key={path}
                    onPress={() => onSelect(path)}
                    style={[styles.cell, selected && styles.cellSelected]}
                  >
                    <Image
                      contentFit="cover"
                      source={{ uri: `${backdropBaseUrl}${path}` }}
                      style={styles.still}
                      transition={220}
                    />
                    {selected ? <Text style={styles.using}>Using</Text> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {onPickAnotherFilm || onRemove ? (
            <View style={styles.actions}>
              {onPickAnotherFilm ? (
                <Pressable accessibilityRole="button" hitSlop={6} onPress={onPickAnotherFilm}>
                  <Text style={styles.actionText}>Pick another film</Text>
                </Pressable>
              ) : null}
              {onRemove ? (
                <Pressable accessibilityRole="button" hitSlop={6} onPress={onRemove}>
                  <Text style={[styles.actionText, styles.removeText]}>Remove still</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: "flex-end"
    },
    scrim: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.62)"
    },
    sheet: {
      backgroundColor: colors.background,
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      gap: spacing.md,
      maxHeight: "78%",
      paddingBottom: spacing.xl,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md
    },
    header: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: spacing.md,
      justifyContent: "space-between"
    },
    headerCopy: {
      flex: 1,
      gap: 4,
      minWidth: 0
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    title: {
      ...type.display,
      color: colors.text,
      fontSize: 22,
      lineHeight: 26
    },
    close: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13
    },
    hint: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    actions: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      justifyContent: "space-between",
      paddingTop: spacing.md
    },
    actionText: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 14
    },
    removeText: {
      color: colors.accent
    },
    check: {
      alignItems: "center",
      alignSelf: "flex-start",
      flexDirection: "row",
      gap: spacing.sm,
      minHeight: 32
    },
    empty: {
      ...type.ui,
      color: colors.muted,
      fontSize: 14,
      paddingVertical: spacing.lg
    },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
      paddingBottom: spacing.md
    },
    cell: {
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      overflow: "hidden",
      width: "48.4%"
    },
    cellSelected: {
      borderColor: colors.text,
      borderWidth: 2
    },
    still: {
      aspectRatio: 16 / 9,
      backgroundColor: colors.border,
      width: "100%"
    },
    using: {
      ...type.display,
      backgroundColor: "#000",
      bottom: 0,
      color: "#fff",
      fontSize: 10,
      letterSpacing: 1.4,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      position: "absolute",
      right: 0,
      textTransform: "uppercase"
    }
  });
}
