import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import type { ActivePutMeOnRequest } from "../../lib/putMeOnRequests";
import { hasSeenHoldToDeleteTip, markHoldToDeleteTipSeen, MAX_PUT_ME_ON_RESPONSES } from "../../lib/putMeOnRequests";
import { progressiveFillUris, resolveProgressiveFillUris } from "../../lib/putMeOnMosaics";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { fonts, posterBaseUrl, spacing, type } from "../../theme";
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
  const [showHoldTip, setShowHoldTip] = useState(false);
  const emptyUris = request.exampleFilms
    .map((film) => (film.poster_path ? `${posterBaseUrl}${film.poster_path}` : null))
    .filter((uri): uri is string => Boolean(uri));

  useEffect(() => {
    if (!onLongPress) {
      return;
    }
    let cancelled = false;
    void hasSeenHoldToDeleteTip().then((seen) => {
      if (!cancelled) {
        setShowHoldTip(!seen);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [onLongPress]);

  function handleLongPress() {
    setShowHoldTip(false);
    void markHoldToDeleteTipSeen();
    onLongPress?.();
  }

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
    <Pressable onLongPress={onLongPress ? handleLongPress : undefined} delayLongPress={450} style={styles.card}>
      <View>
      <BackdropMosaic
        emptyUris={emptyUris}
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
      {showHoldTip ? (
        <View pointerEvents="none" style={styles.holdTip}>
          <Text style={styles.holdTipText}>*Hold to delete</Text>
        </View>
      ) : null}
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.eyebrow}>Your active request</Text>
        <View style={styles.copy}>
          <Text style={styles.label}>You're looking for:</Text>
          <Text style={styles.prompt}>“{request.prompt}”</Text>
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
            {request.isFull ? " · Closed" : ` · ${request.daysLeft}d left`}
          </Text>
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
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      paddingBottom: spacing.md
    },
    cardBody: {
      gap: spacing.sm,
      paddingTop: spacing.md
    },
    eyebrow: {
      ...type.display,
      color: colors.accent,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: "uppercase"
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
      ...type.quote,
      color: colors.text,
      fontSize: 19,
      lineHeight: 27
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
    holdTip: {
      backgroundColor: "rgba(0,0,0,0.72)",
      left: spacing.sm,
      paddingHorizontal: 8,
      paddingVertical: 4,
      position: "absolute",
      top: spacing.sm
    },
    holdTipText: {
      ...type.display,
      color: "#fff",
      fontSize: 8,
      letterSpacing: 0.7,
      textTransform: "uppercase"
    }
  });
}
