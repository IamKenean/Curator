import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { getTmdbBackdropStill } from "../lib/tmdb";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { backdropBaseUrl, POSTER_RADIUS, posterBaseUrl } from "../theme";
import type { TmdbSearchResult } from "../types";

type FilmSwapStackPosterProps = {
  films: TmdbSearchResult[];
  width: number;
  height: number;
  faded?: boolean;
};

/**
 * Composite "swap poster": three horizontal still bands stacked top→bottom,
 * so the inbox card never reads as a single film's poster.
 */
export function FilmSwapStackPoster({ films, width, height, faded = false }: FilmSwapStackPosterProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const slots = useMemo(() => films.slice(0, 3), [films]);
  const slotKey = slots.map((film) => `${film.media_type}:${film.id}`).join("|");
  const [stillPaths, setStillPaths] = useState<Record<string, string | null>>({});

  useEffect(() => {
    if (slots.length === 0) {
      setStillPaths({});
      return;
    }

    let cancelled = false;

    void Promise.all(
      slots.map(async (film) => {
        const key = `${film.media_type}:${film.id}`;
        try {
          const path = await getTmdbBackdropStill(film.id, film.media_type);
          return [key, path] as const;
        } catch {
          return [key, null] as const;
        }
      })
    ).then((entries) => {
      if (!cancelled) {
        setStillPaths(Object.fromEntries(entries));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [slotKey]);

  const bandHeight = height / 3;

  return (
    <View style={[styles.frame, faded && styles.faded, { width, height }]}>
      {[0, 1, 2].map((index) => {
        const film = slots[index];
        const key = film ? `${film.media_type}:${film.id}` : `empty-${index}`;
        const still = film ? stillPaths[key] : null;
        const uri = film
          ? still
            ? `${backdropBaseUrl}${still}`
            : film.poster_path
              ? `${posterBaseUrl}${film.poster_path}`
              : null
          : null;

        return (
          <View key={key} style={[styles.band, { height: bandHeight }]}>
            {uri ? (
              <Image contentFit="cover" source={{ uri }} style={styles.still} transition={220} />
            ) : (
              <View style={[styles.still, styles.empty]} />
            )}
            {index < 2 ? <View style={styles.seam} /> : null}
          </View>
        );
      })}
      <View pointerEvents="none" style={styles.shade} />
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    frame: {
      backgroundColor: colors.border,
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: 1,
      overflow: "hidden"
    },
    faded: {
      opacity: 0.55
    },
    band: {
      overflow: "hidden",
      width: "100%"
    },
    still: {
      ...StyleSheet.absoluteFill
    },
    empty: {
      backgroundColor: colors.border
    },
    seam: {
      backgroundColor: "rgba(255,255,255,0.35)",
      bottom: 0,
      height: StyleSheet.hairlineWidth,
      left: 0,
      position: "absolute",
      right: 0
    },
    shade: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.2)"
    }
  });
}
