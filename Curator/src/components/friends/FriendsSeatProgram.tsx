import { useMemo } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import { theaterFilmToTmdb, type TheaterFilm, type TheaterOccupant } from "../../lib/friendsTheaterMock";
import { formatStarRating } from "../../lib/ratings";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import { POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../../theme";
import type { TmdbSearchResult } from "../../types";

const POSTER_WIDTH = 72;
const HIGH_TRUST_PERCENT = 75;

type FriendsSeatProgramProps = {
  occupant: TheaterOccupant;
  trustPercent?: number | null;
  onOpenFilm: (film: TmdbSearchResult) => void;
  onOpenProfile: (userId: string) => void;
};

function filmForOccupant(occupant: TheaterOccupant): TheaterFilm | null {
  return occupant.watching?.film ?? occupant.canon?.film ?? null;
}

function actionLine(occupant: TheaterOccupant) {
  if (occupant.watching) {
    const stars = occupant.watching.rating;
    if (stars != null && stars > 0) {
      return occupant.isYou
        ? `You rated this ${formatStarRating(stars)}★`
        : `rated this ${formatStarRating(stars)}★`;
    }
    return occupant.isYou ? "You rated this" : "rated this";
  }
  if (occupant.canon) {
    const stars = occupant.canon.rating;
    const canon = stars > 0 ? `on their top 10 · ${formatStarRating(stars)}★` : "on their top 10";
    return occupant.isYou ? "From your top 10" : canon;
  }
  return occupant.isYou ? "No film on the screen" : "no film on the screen";
}

export function FriendsSeatProgram({
  occupant,
  trustPercent,
  onOpenFilm,
  onOpenProfile
}: FriendsSeatProgramProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const film = filmForOccupant(occupant);
  const posterUri = film?.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;
  const note = occupant.watching?.note?.trim() ?? null;
  const highTrust = !occupant.isYou && trustPercent != null && trustPercent >= HIGH_TRUST_PERCENT;

  return (
    <View style={styles.wrap}>
      <View style={styles.copy}>
        <Pressable onPress={() => onOpenProfile(occupant.id)}>
          <Text style={styles.name}>@{occupant.username}</Text>
        </Pressable>
        <Text style={styles.action}>{actionLine(occupant)}</Text>
        {highTrust ? <Text style={styles.trust}>High trust</Text> : null}
        {note ? (
          <Text numberOfLines={4} style={styles.note}>
            “{note}”
          </Text>
        ) : null}
      </View>

      <Pressable
        disabled={!film}
        onPress={() => film && onOpenFilm(theaterFilmToTmdb(film))}
        style={styles.posterHit}
      >
        {posterUri ? (
          <Image source={{ uri: posterUri }} style={styles.poster} transition={220} />
        ) : (
          <View style={[styles.poster, styles.posterEmpty]} />
        )}
      </Pressable>
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    wrap: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: spacing.md
    },
    copy: {
      flex: 1,
      gap: 8,
      minWidth: 0,
      paddingTop: spacing.xs
    },
    name: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15
    },
    action: {
      ...type.ui,
      color: colors.text,
      fontSize: 14,
      lineHeight: 19
    },
    trust: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    note: {
      ...type.quote,
      color: colors.text,
      fontSize: 16,
      lineHeight: 22,
      marginTop: spacing.xs
    },
    posterHit: {
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth
    },
    poster: {
      borderRadius: POSTER_RADIUS,
      height: posterHeight(POSTER_WIDTH),
      width: POSTER_WIDTH
    },
    posterEmpty: {
      backgroundColor: colors.border,
      opacity: 0.35
    }
  });
}
