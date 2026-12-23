import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import type { ArenaFilmRef, HotSeatCard } from "../../../lib/rankingsArenaTypes";
import { isLightSurface } from "../../../lib/colorUtils";
import { getTmdbBackdropStill } from "../../../lib/tmdb";
import { useTheme } from "../../../providers/ThemeProvider";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { POSTER_RADIUS, backdropBaseUrl, posterBaseUrl, posterHeight, spacing, type } from "../../../theme";
import { UserAvatar } from "../../UserAvatar";

const SCREEN_HEIGHT = 148;
const STRIP_POSTER_WIDTH = 52;

type HotSeatArenaCardProps = {
  hotSeat: HotSeatCard;
  onPress: () => void;
  onOpenProfile: () => void;
  onOpenFilm: (film: ArenaFilmRef) => void;
};

function ProgramPoster({
  film,
  width,
  styles,
  onPress
}: {
  film: ArenaFilmRef & { rank_position: number };
  width: number;
  styles: ReturnType<typeof createStyles>;
  onPress: () => void;
}) {
  const height = posterHeight(width);
  const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`No. ${film.rank_position}, ${film.title}`}
      onPress={onPress}
      style={styles.stripItem}
    >
      {uri ? (
        <Image source={{ uri }} style={[styles.stripPoster, { width, height }]} transition={220} />
      ) : (
        <View style={[styles.stripPoster, styles.stripFallback, { width, height }]}>
          <Text style={styles.stripFallbackText}>{film.title.slice(0, 1)}</Text>
        </View>
      )}
      <Text style={styles.stripRank}>No. {film.rank_position}</Text>
    </Pressable>
  );
}

export function HotSeatArenaCard({ hotSeat, onPress, onOpenProfile, onOpenFilm }: HotSeatArenaCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lightRoom = isLightSurface(colors.background);
  const [hero, ...rest] = hotSeat.preview;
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

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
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
            <Text style={styles.screenRank}>No. {hero.rank_position}</Text>
            <Text numberOfLines={2} style={styles.screenTitle}>
              {hero.title}
            </Text>
          </View>
        ) : null}
      </Pressable>

      <Pressable onPress={onOpenProfile} style={styles.program}>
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

      {rest.length > 0 ? (
        <View style={styles.stripBlock}>
          <Text style={styles.stripLabel}>On the bill</Text>
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.stripContent}
          >
            {rest.map((film) => (
              <ProgramPoster
                key={`${film.media_type}-${film.tmdb_id}`}
                film={film}
                onPress={() => onOpenFilm(film)}
                styles={styles}
                width={STRIP_POSTER_WIDTH}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      gap: 0
    },
    pressed: {
      opacity: 0.85
    },
    screen: {
      borderRadius: POSTER_RADIUS,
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
      backgroundColor: "rgba(0,0,0,0.28)"
    },
    screenCopy: {
      gap: 2,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    captionPlate: {
      backgroundColor: "#000"
    },
    screenRank: {
      ...type.display,
      color: "rgba(255,255,255,0.72)",
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    screenTitle: {
      ...type.display,
      color: "#fff",
      fontSize: 18,
      lineHeight: 22
    },
    program: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      paddingVertical: spacing.md
    },
    programCopy: {
      flex: 1,
      gap: 1,
      minWidth: 0
    },
    programName: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15
    },
    programList: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    },
    stripBlock: {
      gap: spacing.sm,
      paddingTop: spacing.md
    },
    stripLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    stripContent: {
      gap: spacing.sm
    },
    stripItem: {
      gap: 4,
      width: STRIP_POSTER_WIDTH
    },
    stripPoster: {
      borderRadius: POSTER_RADIUS
    },
    stripFallback: {
      backgroundColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    stripFallbackText: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    stripRank: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11,
      fontVariant: ["tabular-nums"]
    }
  });
}
