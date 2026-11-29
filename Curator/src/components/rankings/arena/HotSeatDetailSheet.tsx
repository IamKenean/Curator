import { useEffect, useMemo, useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import type { ArenaFilmRef, HotSeatCard } from "../../../lib/rankingsArenaTypes";
import { isLightSurface } from "../../../lib/colorUtils";
import { getTmdbBackdropStill } from "../../../lib/tmdb";
import { useTheme } from "../../../providers/ThemeProvider";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { backdropBaseUrl, posterBaseUrl, posterHeight, spacing, type } from "../../../theme";
import { UserAvatar } from "../../UserAvatar";

const SCREEN_HEIGHT = 168;
const POSTER_WIDTH = 44;

type HotSeatDetailSheetProps = {
  counterRanking?: (ArenaFilmRef & { rank_position: number })[];
  hotSeat: HotSeatCard | null;
  stance?: "agree" | "disagree";
  visible: boolean;
  onClose: () => void;
  onCounter: (hotSeat: HotSeatCard) => void;
  onFilmAdd: (hotSeat: HotSeatCard, film: ArenaFilmRef & { rank_position: number }) => void;
  onOpenProfile: (userId: string) => void;
  onOpenFilm: (film: ArenaFilmRef) => void;
  onStanceChange: (hotSeat: HotSeatCard, stance: "agree" | "disagree") => void;
};

export function HotSeatDetailSheet({
  counterRanking,
  hotSeat,
  stance,
  visible,
  onClose,
  onCounter,
  onFilmAdd,
  onOpenProfile,
  onOpenFilm,
  onStanceChange
}: HotSeatDetailSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lightRoom = isLightSurface(colors.background);
  const hero = hotSeat?.preview[0] ?? null;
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

  if (!hotSeat) {
    return null;
  }

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.kicker}>Now showing</Text>
            <Pressable hitSlop={8} onPress={onClose}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>

          <Pressable
            disabled={!hero}
            onPress={() => hero && onOpenFilm(hero)}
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
                resizeMode="cover"
                source={{ uri: stillUri }}
                style={styles.still}
              />
            ) : (
              <View style={[styles.still, styles.stillFallback]} />
            )}
            <View style={styles.screenShade} />
            {hero ? (
              <View style={[styles.screenCopy, lightRoom && styles.captionPlate]}>
                <Text style={styles.screenRank}>No. {hero.rank_position}</Text>
                <Text numberOfLines={2} style={styles.screenTitle}>
                  {hero.title}
                </Text>
              </View>
            ) : null}
          </Pressable>

          <Pressable onPress={() => onOpenProfile(hotSeat.friend.user_id)} style={styles.program}>
            <UserAvatar
              user={{
                id: hotSeat.friend.user_id,
                username: hotSeat.friend.username,
                avatar_url: hotSeat.friend.avatar_url,
                created_at: ""
              }}
              size={28}
            />
            <View style={styles.programCopy}>
              <Text numberOfLines={1} style={styles.programName}>
                @{hotSeat.friend.username}
              </Text>
              <Text numberOfLines={1} style={styles.programList}>
                {hotSeat.list_title}
              </Text>
            </View>
          </Pressable>

          <Text style={styles.note}>Their list is on the screen.</Text>

          <View style={styles.stanceRow}>
            <Pressable
              onPress={() => onStanceChange(hotSeat, "agree")}
              style={styles.stance}
            >
              <Text style={[styles.stanceText, stance === "agree" && styles.stanceTextOn]}>
                With them
              </Text>
            </Pressable>
            <Text style={styles.stanceRule}>·</Text>
            <Pressable
              onPress={() => onStanceChange(hotSeat, "disagree")}
              style={styles.stance}
            >
              <Text style={[styles.stanceText, stance === "disagree" && styles.stanceTextOn]}>
                I’d recut this
              </Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
            <Text style={styles.blockLabel}>The bill</Text>
            {hotSeat.preview.map((film) => {
              const height = posterHeight(POSTER_WIDTH);
              const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;

              return (
                <Pressable
                  key={`${film.media_type}-${film.tmdb_id}`}
                  onPress={() => onOpenFilm(film)}
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                >
                  <Text style={styles.rank}>No. {film.rank_position}</Text>
                  {uri ? (
                    <Image source={{ uri }} style={[styles.poster, { width: POSTER_WIDTH, height }]} />
                  ) : (
                    <View style={[styles.poster, styles.posterFallback, { width: POSTER_WIDTH, height }]} />
                  )}
                  <View style={styles.rowCopy}>
                    <Text numberOfLines={2} style={styles.filmTitle}>
                      {film.title}
                    </Text>
                    {film.year ? <Text style={styles.filmYear}>{film.year}</Text> : null}
                  </View>
                  <Pressable
                    hitSlop={8}
                    onPress={(event) => {
                      event.stopPropagation();
                      onFilmAdd(hotSeat, film);
                    }}
                  >
                    <Text style={styles.addPick}>Add</Text>
                  </Pressable>
                </Pressable>
              );
            })}

            {counterRanking && counterRanking.length > 0 ? (
              <View style={styles.counterBlock}>
                <Text style={styles.blockLabel}>Your answer</Text>
                {counterRanking.map((film) => (
                  <Pressable
                    key={`counter-${film.media_type}-${film.tmdb_id}`}
                    onPress={() => onOpenFilm(film)}
                    style={styles.counterRow}
                  >
                    <Text style={styles.rank}>No. {film.rank_position}</Text>
                    <Text numberOfLines={1} style={styles.counterTitle}>
                      {film.title}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable onPress={() => onCounter(hotSeat)}>
              <Text style={styles.footerPrimary}>Answer from my list</Text>
            </Pressable>
            <Pressable onPress={() => onOpenProfile(hotSeat.friend.user_id)}>
              <Text style={styles.footerSecondary}>@{hotSeat.friend.username}</Text>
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
      justifyContent: "flex-end"
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.62)"
    },
    sheet: {
      backgroundColor: colors.background,
      maxHeight: "88%"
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
      gap: 2,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md
    },
    captionPlate: {
      backgroundColor: "#000"
    },
    screenRank: {
      ...type.ui,
      color: "rgba(255,255,255,0.72)",
      fontSize: 10,
      letterSpacing: 1.2,
      textTransform: "uppercase"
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
    programName: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 16
    },
    programList: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    note: {
      ...type.quote,
      color: colors.text,
      fontSize: 16,
      lineHeight: 22,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md
    },
    stanceRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm
    },
    stance: {
      paddingVertical: 4
    },
    stanceText: {
      ...type.ui,
      color: colors.muted,
      fontSize: 14
    },
    stanceTextOn: {
      ...type.uiMedium,
      color: colors.text
    },
    stanceRule: {
      ...type.ui,
      color: colors.muted,
      fontSize: 14
    },
    list: {
      paddingBottom: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md
    },
    blockLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
      marginBottom: spacing.sm,
      textTransform: "uppercase"
    },
    row: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      paddingVertical: spacing.sm
    },
    rowPressed: {
      opacity: 0.9
    },
    rank: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11,
      width: 40
    },
    poster: {
      backgroundColor: colors.border
    },
    posterFallback: {},
    rowCopy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    filmTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15,
      lineHeight: 19
    },
    filmYear: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11
    },
    addPick: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 12
    },
    counterBlock: {
      gap: spacing.xs,
      marginTop: spacing.lg
    },
    counterRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm,
      paddingVertical: 4
    },
    counterTitle: {
      ...type.ui,
      color: colors.text,
      flex: 1,
      fontSize: 14
    },
    footer: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md
    },
    footerPrimary: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15
    },
    footerSecondary: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    }
  });
}
