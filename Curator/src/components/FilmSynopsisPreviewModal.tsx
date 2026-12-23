import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { getTmdbTitleDetail } from "../lib/tmdb";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { fonts, backdropBaseUrl, posterBaseUrl, POSTER_RADIUS, posterHeight, spacing } from "../theme";
import type { TmdbSearchResult, TmdbTitleDetail } from "../types";

type FilmSynopsisPreviewModalProps = {
  title: TmdbSearchResult | null;
  visible: boolean;
  onClose: () => void;
  onSend: () => void;
};

export function FilmSynopsisPreviewModal({
  title,
  visible,
  onClose,
  onSend
}: FilmSynopsisPreviewModalProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [detail, setDetail] = useState<TmdbTitleDetail | null>(null);

  useEffect(() => {
    if (!visible || !title) {
      setDetail(null);
      return;
    }

    let cancelled = false;
    void getTmdbTitleDetail(title.id, title.media_type)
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
  }, [title?.id, title?.media_type, visible]);

  const display = detail ?? title;
  const overview = display?.overview?.trim();
  const posterUri = display?.poster_path ? `${posterBaseUrl}${display.poster_path}` : undefined;
  const backdropUri = detail?.backdrop_path ? `${backdropBaseUrl}${detail.backdrop_path}` : null;
  const posterWidth = 78;

  return (
    <Modal animationType="fade" transparent visible={visible && Boolean(title)} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.card}>
          <View style={styles.hero}>
            {backdropUri ? (
              <Image contentFit="cover" source={{ uri: backdropUri }} style={styles.heroBackdrop} transition={220} />
            ) : posterUri ? (
              <Image
                blurRadius={12}
                contentFit="cover"
                source={{ uri: posterUri }}
                style={styles.heroBackdrop}
                transition={220}
              />
            ) : (
              <View style={[styles.heroBackdrop, styles.heroFallback]} />
            )}
            <View style={styles.heroShade} />
            {posterUri ? (
              <Image
                source={{ uri: posterUri }}
                style={[styles.poster, { height: posterHeight(posterWidth), width: posterWidth }]}
                transition={220}
              />
            ) : (
              <View
                style={[
                  styles.poster,
                  styles.posterFallback,
                  { height: posterHeight(posterWidth), width: posterWidth }
                ]}
              >
                <Text style={styles.posterFallbackText}>No Poster</Text>
              </View>
            )}
            <View style={styles.titleBlock}>
              <Text numberOfLines={2} style={styles.title}>
                {display?.title}
              </Text>
              <Text style={styles.year}>
                {[display?.year !== "Unknown" ? display?.year : null, display?.media_type?.toUpperCase()]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
          </View>
          <Text style={overview ? styles.overview : styles.overviewMuted}>
            {overview || "No summary available yet."}
          </Text>
          <View style={styles.actions}>
            <Pressable hitSlop={8} onPress={onSend} style={styles.detailsButton}>
              <Text style={styles.detailsText}>Send</Text>
            </Pressable>
            <Pressable hitSlop={8} onPress={onClose} style={styles.closeButton}>
              <Text style={styles.closeText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: "center",
      paddingHorizontal: spacing.xl
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.72)"
    },
    card: {
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderRadius: 22,
      borderWidth: 1,
      gap: spacing.md,
      overflow: "hidden",
      paddingBottom: spacing.lg
    },
    hero: {
      minHeight: 150,
      padding: spacing.md,
      position: "relative"
    },
    heroBackdrop: {
      ...StyleSheet.absoluteFill
    },
    heroFallback: {
      backgroundColor: colors.card
    },
    heroShade: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.42)"
    },
    poster: {
      borderColor: "rgba(255,255,255,0.18)",
      borderRadius: POSTER_RADIUS,
      borderWidth: 1,
      zIndex: 1
    },
    posterFallback: {
      backgroundColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    posterFallbackText: {
      color: colors.muted,
      fontSize: 9,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    titleBlock: {
      bottom: spacing.md,
      left: spacing.md + 90,
      position: "absolute",
      right: spacing.md,
      zIndex: 1
    },
    title: {
      color: colors.text,
      fontSize: 20,
      fontWeight: "900",
      lineHeight: 24,
      textShadowColor: "rgba(0,0,0,0.65)",
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 4
    },
    year: {
      color: colors.muted,
      fontSize: 13,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      marginTop: 4
    },
    overview: {
      color: colors.text,
      fontSize: 14,
      lineHeight: 21,
      paddingHorizontal: spacing.lg
    },
    overviewMuted: {
      color: colors.muted,
      fontSize: 14,
      lineHeight: 21,
      paddingHorizontal: spacing.lg
    },
    actions: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: spacing.xs,
      paddingHorizontal: spacing.lg
    },
    detailsButton: {
      paddingVertical: spacing.xs
    },
    detailsText: {
      color: colors.accent,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    closeButton: {
      paddingVertical: spacing.xs
    },
    closeText: {
      color: colors.muted,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    }
  });
}
