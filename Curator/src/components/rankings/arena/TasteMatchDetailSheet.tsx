import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import type { ArenaFilmRef, TasteMatchCard } from "../../../lib/rankingsArenaTypes";
import { isLightSurface } from "../../../lib/colorUtils";
import { getTmdbBackdropStill } from "../../../lib/tmdb";
import { useTheme } from "../../../providers/ThemeProvider";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { backdropBaseUrl, posterBaseUrl, posterHeight, spacing, type } from "../../../theme";
import { UserAvatar } from "../../UserAvatar";

const SCREEN_HEIGHT = 160;
const POSTER_WIDTH = 48;

type TasteMatchDetailSheetProps = {
  match: TasteMatchCard | null;
  visible: boolean;
  onClose: () => void;
  onOpenFilm?: (film: ArenaFilmRef) => void;
  onOpenProfile?: (userId: string) => void;
};

function seatGap(yours: number, theirs: number) {
  const gap = Math.abs(yours - theirs);
  if (gap === 0) {
    return "Same seat";
  }
  if (gap === 1) {
    return "One seat apart";
  }
  return `${gap} seats apart`;
}

export function TasteMatchDetailSheet({
  match,
  visible,
  onClose,
  onOpenFilm,
  onOpenProfile
}: TasteMatchDetailSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lightRoom = isLightSurface(colors.background);
  const hero = match?.detail.shared[0] ?? null;
  const [backdropPath, setBackdropPath] = useState<string | null>(null);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const posterUri = hero?.poster_path ? `${posterBaseUrl}${hero.poster_path}` : undefined;
  const backdropUri = !backdropFailed && backdropPath ? `${backdropBaseUrl}${backdropPath}` : null;
  const stillUri = backdropUri ?? posterUri;

  useEffect(() => {
    if (!hero) {
      setBackdropPath(null);
      setBackdropFailed(false);
      return;
    }

    setBackdropPath(null);
    setBackdropFailed(false);
    let cancelled = false;
    void getTmdbBackdropStill(hero.tmdb_id, hero.media_type)
      .then((path) => {
        if (!cancelled) {
          setBackdropPath(path);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBackdropPath(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [hero?.media_type, hero?.tmdb_id]);

  if (!match) {
    return null;
  }

  const { detail } = match;
  const friendName = detail.friend.username;
  const sharedCount = detail.shared.length;
  const split = detail.biggest_disagreement;

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.kicker}>Same house</Text>
            <Pressable hitSlop={8} onPress={onClose}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>

          <Pressable
            disabled={!hero}
            onPress={() => hero && onOpenFilm?.(hero)}
            style={styles.screen}
          >
            {stillUri ? (
              <Image
                blurRadius={backdropUri ? 0 : 12}
                onError={() => {
                  if (backdropUri) {
                    setBackdropFailed(true);
                  }
                }}
                contentFit="cover"
                source={{ uri: stillUri }}
                style={styles.still}
                transition={220}
              />
            ) : (
              <View style={[styles.still, styles.stillFallback]} />
            )}
            <View style={styles.screenShade} />
            {hero ? (
              <View style={[styles.screenCopy, lightRoom && styles.captionPlate]}>
                <Text numberOfLines={2} style={styles.screenTitle}>
                  {hero.title}
                </Text>
              </View>
            ) : null}
          </Pressable>

          <Pressable
            onPress={() => onOpenProfile?.(detail.friend.user_id)}
            style={styles.program}
          >
            <UserAvatar
              user={{
                id: detail.friend.user_id,
                username: detail.friend.username,
                avatar_url: detail.friend.avatar_url,
                created_at: ""
              }}
              size={28}
            />
            <View style={styles.programCopy}>
              <Text numberOfLines={1} style={styles.programNames}>
                You & @{friendName}
              </Text>
              <Text style={styles.programQuote}>
                {sharedCount === 1 ? "One film on both lists" : `${sharedCount} films on both lists`}
              </Text>
            </View>
          </Pressable>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {sharedCount > 0 ? (
              <View style={styles.block}>
                <Text style={styles.blockLabel}>On both bills</Text>
                {detail.shared.map((film) => {
                  const height = posterHeight(POSTER_WIDTH);
                  const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;

                  return (
                    <Pressable
                      key={`${film.media_type}-${film.tmdb_id}`}
                      onPress={() => onOpenFilm?.(film)}
                      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                    >
                      {uri ? (
                        <Image source={{ uri }} style={{ width: POSTER_WIDTH, height }} transition={220} />
                      ) : (
                        <View style={[styles.posterFallback, { width: POSTER_WIDTH, height }]} />
                      )}
                      <View style={styles.rowCopy}>
                        <Text numberOfLines={2} style={styles.filmTitle}>
                          {film.title}
                        </Text>
                        <Text style={styles.seats}>
                          You No. {film.rank_position}  ·  @{friendName} No. {film.friend_rank}
                        </Text>
                        <Text style={styles.seatGap}>{seatGap(film.rank_position, film.friend_rank)}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {split ? (
              <View style={styles.split}>
                <Text style={styles.blockLabel}>The split</Text>
                <Text style={styles.splitQuote}>
                  You put {split.title} at No. {split.your_rank}. They put it at No. {split.their_rank}.
                </Text>
              </View>
            ) : null}
          </ScrollView>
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
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.62)"
    },
    sheet: {
      backgroundColor: colors.background,
      maxHeight: "86%",
      overflow: "hidden"
    },
    header: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    close: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13
    },
    screen: {
      height: SCREEN_HEIGHT,
      justifyContent: "flex-end",
      overflow: "hidden"
    },
    still: {
      ...StyleSheet.absoluteFill
    },
    stillFallback: {
      backgroundColor: colors.border
    },
    screenShade: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.3)"
    },
    screenCopy: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md
    },
    captionPlate: {
      backgroundColor: "#000"
    },
    screenTitle: {
      ...type.display,
      color: "#fff",
      fontSize: 22,
      lineHeight: 26
    },
    program: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md
    },
    programCopy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    programNames: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 16
    },
    programQuote: {
      ...type.quote,
      color: colors.text,
      fontSize: 15,
      lineHeight: 20
    },
    body: {
      gap: spacing.lg,
      paddingBottom: spacing.xl,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md
    },
    block: {
      gap: 0
    },
    blockLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      marginBottom: spacing.sm,
      textTransform: "uppercase"
    },
    row: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.md,
      paddingVertical: spacing.sm
    },
    rowPressed: {
      opacity: 0.92
    },
    posterFallback: {
      backgroundColor: colors.border
    },
    rowCopy: {
      flex: 1,
      gap: 4,
      minWidth: 0
    },
    filmTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15,
      lineHeight: 19
    },
    seats: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    seatGap: {
      ...type.quote,
      color: colors.text,
      fontSize: 14,
      lineHeight: 18
    },
    split: {
      gap: spacing.xs
    },
    splitQuote: {
      ...type.quote,
      color: colors.text,
      fontSize: 18,
      lineHeight: 26
    }
  });
}
