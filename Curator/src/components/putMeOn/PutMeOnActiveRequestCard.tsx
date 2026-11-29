import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import type { ActivePutMeOnRequest } from "../../lib/putMeOnRequests";
import { MAX_PUT_ME_ON_RESPONSES } from "../../lib/putMeOnRequests";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { spacing } from "../../theme";
import { BackdropMosaic } from "./BackdropMosaic";
import { HiddenPosterRow } from "./HiddenPosterRow";
import { PutMeOnExampleFilms } from "./PutMeOnExampleFilms";
import { PutMeOnGenreTags } from "./PutMeOnGenreTags";

import type { TmdbSearchResult } from "../../types";

type PutMeOnActiveRequestCardProps = {
  request: ActivePutMeOnRequest;
  mosaicPool?: string[];
  mosaicSeed?: number;
  onLongPress?: () => void;
  onOpenFilm?: (film: TmdbSearchResult) => void;
};

export function PutMeOnActiveRequestCard({
  request,
  mosaicPool = [],
  mosaicSeed = 0,
  onLongPress,
  onOpenFilm
}: PutMeOnActiveRequestCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Pressable onLongPress={onLongPress} delayLongPress={450} style={styles.card}>
      <BackdropMosaic pool={mosaicPool} salt={request.id} seed={mosaicSeed} />
      <View style={styles.cardBody}>
        <Text style={styles.eyebrow}>Your active request</Text>
        <View style={styles.body}>
          <View style={styles.copy}>
            <Text style={styles.label}>You're looking for:</Text>
            <Text style={styles.prompt}>"{request.prompt}"</Text>
            <PutMeOnGenreTags genres={request.genres} />
            <Text style={styles.meta}>
              {request.audienceLabel} · {request.responseCount}{" "}
              {request.responseCount === 1 ? "person" : "people"} put you on · {request.filmCount}/
              {MAX_PUT_ME_ON_RESPONSES} films
              {request.isFull ? " · Closed" : ` · ${request.daysLeft} days left`}
            </Text>
            {onLongPress ? <Text style={styles.holdHint}>Hold to delete</Text> : null}
          </View>
          {request.hiddenPosters.length > 0 || request.extraCount > 0 ? (
            <HiddenPosterRow
              extraCount={request.extraCount}
              hidden={false}
              posters={request.hiddenPosters}
              size="sm"
              onPressPoster={onOpenFilm}
            />
          ) : (
            <View style={styles.emptyPosters}>
              <Text style={styles.emptyPostersText}>Waiting for recs</Text>
            </View>
          )}
        </View>
        <PutMeOnExampleFilms films={request.exampleFilms} onOpenFilm={onOpenFilm} />
      </View>
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 14,
      borderWidth: 1,
      overflow: "hidden"
    },
    cardBody: {
      gap: spacing.sm,
      padding: spacing.md
    },
    eyebrow: {
      color: colors.accent,
      fontSize: 10,
      fontWeight: "800",
      letterSpacing: 1,
      textTransform: "uppercase"
    },
    body: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: spacing.md,
      justifyContent: "space-between"
    },
    copy: {
      flex: 1,
      gap: spacing.xs,
      minWidth: 0
    },
    label: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: "600"
    },
    prompt: {
      color: colors.text,
      fontSize: 17,
      fontStyle: "italic",
      fontWeight: "700",
      lineHeight: 22
    },
    meta: {
      color: colors.muted,
      fontSize: 11,
      fontWeight: "600",
      marginTop: spacing.xs
    },
    holdHint: {
      color: colors.muted,
      fontSize: 10,
      fontStyle: "italic",
      marginTop: spacing.xs
    },
    emptyPosters: {
      alignItems: "center",
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderRadius: 8,
      borderStyle: "dashed",
      borderWidth: 1,
      height: 64,
      justifyContent: "center",
      width: 44
    },
    emptyPostersText: {
      color: colors.muted,
      fontSize: 8,
      fontWeight: "700",
      textAlign: "center",
      textTransform: "uppercase"
    }
  });
}
