import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import type { ActivePutMeOnRequest } from "../../lib/putMeOnRequests";
import { MAX_PUT_ME_ON_RESPONSES } from "../../lib/putMeOnRequests";
import { progressiveFillUris, resolveProgressiveFillUris } from "../../lib/putMeOnMosaics";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { fonts, spacing } from "../../theme";
import { BackdropMosaic } from "./BackdropMosaic";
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
  const films = request.hiddenPosters.slice(0, MAX_PUT_ME_ON_RESPONSES);
  const filmKey = films.map((film) => `${film.media_type}-${film.id}`).join("|");
  const [fillUris, setFillUris] = useState<string[]>(() => progressiveFillUris(films));
  const putOnHighlight = request.filmCount > 0 || films.length > 0;

  useEffect(() => {
    let cancelled = false;
    const nextFilms = request.hiddenPosters.slice(0, MAX_PUT_ME_ON_RESPONSES);

    // Paint whatever we already have, then always resolve by tmdb id (backdrops).
    setFillUris(progressiveFillUris(nextFilms));

    if (nextFilms.length === 0) {
      setFillUris([]);
      return;
    }

    void resolveProgressiveFillUris(nextFilms)
      .then((uris) => {
        if (!cancelled && uris.length > 0) {
          setFillUris(uris);
        }
      })
      .catch(() => {
        // Keep whatever instant posters we already painted.
      });

    return () => {
      cancelled = true;
    };
  }, [filmKey, request.hiddenPosters, request.id]);

  return (
    <Pressable onLongPress={onLongPress} delayLongPress={450} style={styles.card}>
      <BackdropMosaic
        fillExpectedCount={films.length}
        fillUris={fillUris}
        pool={mosaicPool}
        salt={request.id}
        seed={mosaicSeed}
        onPressSlot={
          onOpenFilm
            ? (index) => {
                const film = request.hiddenPosters[index];
                if (film) {
                  onOpenFilm(film);
                }
              }
            : undefined
        }
      />
      <View style={styles.cardBody}>
        <Text style={styles.eyebrow}>Your active request</Text>
        <View style={styles.copy}>
          <Text style={styles.label}>You're looking for:</Text>
          <Text style={styles.prompt}>"{request.prompt}"</Text>
          <PutMeOnGenreTags genres={request.genres} />
          <Text style={styles.meta}>
            {request.audienceLabel} ·{" "}
            <Text style={putOnHighlight ? styles.metaAccent : undefined}>
              {request.responseCount} {request.responseCount === 1 ? "person" : "people"} put you on
            </Text>
            {" · "}
            <Text style={putOnHighlight ? styles.metaAccent : undefined}>
              {Math.max(request.filmCount, films.length)}/{MAX_PUT_ME_ON_RESPONSES} films
            </Text>
            {request.isFull ? " · Closed" : ` · ${request.daysLeft} days left`}
          </Text>
          {films.length === 0 ? (
            <Text style={styles.fillHint}>The mosaic fills as people put you on.</Text>
          ) : null}
          {onLongPress ? <Text style={styles.holdHint}>Hold to delete</Text> : null}
        </View>

        <PutMeOnExampleFilms
          films={request.exampleFilms}
          responseExtraCount={request.extraCount}
          responseFilms={films}
          onOpenFilm={onOpenFilm}
        />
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
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    copy: {
      gap: spacing.xs,
      minWidth: 0
    },
    label: {
      color: colors.muted,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    prompt: {
      color: colors.text,
      fontSize: 17,
      fontStyle: "italic",
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 22
    },
    meta: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      marginTop: spacing.xs
    },
    metaAccent: {
      color: colors.accent,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    fillHint: {
      color: colors.muted,
      fontSize: 10,
      fontStyle: "italic",
      marginTop: spacing.xs
    },
    holdHint: {
      color: colors.muted,
      fontSize: 10,
      fontStyle: "italic",
      marginTop: spacing.xs
    }
  });
}
