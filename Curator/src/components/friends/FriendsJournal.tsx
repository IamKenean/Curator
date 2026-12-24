import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { Dimensions, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import { ReportButton } from "../ReportButton";
import { isLightSurface } from "../../lib/colorUtils";
import type { FriendsComparatorPage } from "../../lib/friendsComparator";
import { formatStarRating } from "../../lib/ratings";
import { getTmdbTitleDetail } from "../../lib/tmdb";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import {
  POSTER_RADIUS,
  backdropBaseUrl,
  posterBaseUrl,
  posterHeight,
  spacing,
  type
} from "../../theme";
import type { TmdbSearchResult, TmdbTitleDetail } from "../../types";

const SCREEN_WIDTH = Dimensions.get("window").width;
const PAGE_WIDTH = SCREEN_WIDTH - spacing.sm * 2;
const OPENING_HERO = Math.round(PAGE_WIDTH * 0.46);
const QUOTE_BANNER = Math.round(PAGE_WIDTH * 0.34);
const LETTER_SEAL = 64;
const LETTER_SEAL_HEIGHT = posterHeight(LETTER_SEAL);
const PLATE_HEIGHT = Math.round(PAGE_WIDTH * 0.38);
const CLIP_POSTER = 72;
const STUB_POSTER = 56;
const POSTER_WIDTH = 80;
const POSTER_HEIGHT = posterHeight(POSTER_WIDTH);
const CLIP_POSTER_HEIGHT = posterHeight(CLIP_POSTER);
const STUB_POSTER_HEIGHT = posterHeight(STUB_POSTER);
const POSTER_OVERHANG = 36;

const SLOTS = ["opening", "letter", "clipping", "plate", "stub"] as const;
type JournalSlot = (typeof SLOTS)[number];

type FriendsJournalProps = {
  pages: FriendsComparatorPage[];
  onOpenFilm: (film: TmdbSearchResult) => void;
  onOpenProfile: (userId: string) => void;
};

type PageMedia = {
  page: FriendsComparatorPage;
  film: TmdbSearchResult | null;
  title: string;
  yearLabel: string | null;
  posterUri?: string;
  backdropUri: string | null;
  note: string | null;
  overview: string;
  tagline: string;
  evidence: string | null;
  lightRoom: boolean;
};

function HeroFade({ backgroundColor, height }: { backgroundColor: string; height: number }) {
  return (
    <LinearGradient
      colors={["transparent", backgroundColor]}
      locations={[0.2, 1]}
      pointerEvents="none"
      style={[fadeStyles.fade, { height: height * 0.9 }]}
    />
  );
}

const fadeStyles = StyleSheet.create({
  fade: {
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0
  }
});

function evidenceLine(page: FriendsComparatorPage) {
  if (page.kind === "put_me_on") {
    return page.trustLine ? `Put this on · ${page.trustLine}` : "Put this on";
  }

  const stars = page.rating != null ? `${formatStarRating(page.rating)}★` : null;
  if (stars && page.trustLine) {
    return `${stars} · ${page.trustLine}`;
  }
  return stars;
}

function QuoteBanner({
  media,
  styles,
  colors,
  onOpenFilm
}: {
  media: PageMedia;
  styles: ReturnType<typeof createStyles>;
  colors: ColorScheme;
  onOpenFilm: (film: TmdbSearchResult) => void;
}) {
  if (!media.note) {
    return null;
  }

  return (
    <Pressable disabled={!media.film} onPress={() => media.film && onOpenFilm(media.film)}>
      <Still media={media} height={QUOTE_BANNER} fadeTo={media.lightRoom ? null : colors.background} styles={styles} />
    </Pressable>
  );
}

function Still({
  media,
  height,
  fadeTo,
  styles
}: {
  media: PageMedia;
  height: number;
  fadeTo: string | null;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={[styles.bannerClip, { height }]}>
      {media.backdropUri ? (
        <Image contentFit="cover" source={{ uri: media.backdropUri }} style={styles.banner} transition={220} />
      ) : media.posterUri ? (
        <Image blurRadius={12} contentFit="cover" source={{ uri: media.posterUri }} style={styles.banner} transition={220} />
      ) : (
        <View style={[styles.banner, styles.bannerFallback]} />
      )}
      <View style={styles.bannerShade} />
      {fadeTo ? <HeroFade backgroundColor={fadeTo} height={height} /> : null}
    </View>
  );
}

function JournalNote({ media, quoteStyle }: { media: PageMedia; quoteStyle: object }) {
  return (
    <View style={noteStyles.row}>
      <Text style={[quoteStyle, noteStyles.quote]}>“{media.note}”</Text>
      <ReportButton
        userId={media.page.friend.id}
        username={media.page.friend.username}
        contentType="review"
        contentId={media.page.key}
        excerpt={media.note}
        noun="note"
      />
    </View>
  );
}

const noteStyles = StyleSheet.create({
  row: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.sm
  },
  quote: {
    flex: 1
  }
});

function JournalCopy({
  media,
  quoteStyle,
  overviewStyle,
  taglineStyle
}: {
  media: PageMedia;
  quoteStyle: object;
  overviewStyle: object;
  taglineStyle?: object;
}) {
  if (media.note) {
    return <JournalNote media={media} quoteStyle={quoteStyle} />;
  }

  return (
    <>
      {media.tagline && taglineStyle ? (
        <Text numberOfLines={1} style={taglineStyle}>
          {media.tagline.toUpperCase()}
        </Text>
      ) : null}
      {media.overview ? <Text style={overviewStyle}>{media.overview}</Text> : null}
    </>
  );
}

function OpeningSpread({
  media,
  styles,
  colors,
  onOpenFilm,
  onOpenProfile
}: {
  media: PageMedia;
  styles: ReturnType<typeof createStyles>;
  colors: ColorScheme;
  onOpenFilm: (film: TmdbSearchResult) => void;
  onOpenProfile: (userId: string) => void;
}) {
  return (
    <View style={styles.page}>
      <Pressable disabled={!media.film} onPress={() => media.film && onOpenFilm(media.film)} style={styles.openingHero}>
        <Still media={media} height={OPENING_HERO} fadeTo={media.lightRoom ? null : colors.background} styles={styles} />
        {media.posterUri ? (
          <View pointerEvents="none" style={styles.openingPoster}>
            <Image source={{ uri: media.posterUri }} style={styles.posterImage} transition={220} />
          </View>
        ) : null}
      </Pressable>

      <View style={styles.openingEntry}>
        <Text style={styles.title}>{media.title}</Text>
        {media.yearLabel ? <Text style={styles.year}>{media.yearLabel}</Text> : null}
        <Pressable onPress={() => onOpenProfile(media.page.friend.id)} style={styles.byline}>
          <Text style={styles.who}>@{media.page.friend.username}</Text>
          {media.evidence ? <Text style={styles.evidence}>{media.evidence}</Text> : null}
        </Pressable>
        <JournalCopy
          media={media}
          quoteStyle={styles.note}
          overviewStyle={styles.overview}
          taglineStyle={styles.tagline}
        />
      </View>
    </View>
  );
}

function LetterEntry({
  media,
  styles,
  colors,
  onOpenFilm,
  onOpenProfile
}: {
  media: PageMedia;
  styles: ReturnType<typeof createStyles>;
  colors: ColorScheme;
  onOpenFilm: (film: TmdbSearchResult) => void;
  onOpenProfile: (userId: string) => void;
}) {
  return (
    <View style={styles.letter}>
      <QuoteBanner media={media} styles={styles} colors={colors} onOpenFilm={onOpenFilm} />
      <View style={styles.letterRow}>
        <View style={styles.letterInk}>
          {media.note ? (
            <JournalNote media={media} quoteStyle={styles.letterQuote} />
          ) : media.overview ? (
            <Text numberOfLines={4} style={styles.letterBody}>
              {media.overview}
            </Text>
          ) : null}
          <Pressable onPress={() => onOpenProfile(media.page.friend.id)}>
            <Text style={styles.letterSign}>
              — @{media.page.friend.username}
              {media.evidence ? `  ·  ${media.evidence}` : ""}
            </Text>
          </Pressable>
          <Pressable disabled={!media.film} onPress={() => media.film && onOpenFilm(media.film)}>
            <Text style={styles.letterTitle}>
              {media.title}
              {media.yearLabel ? `, ${media.yearLabel}` : ""}
            </Text>
          </Pressable>
        </View>

        <Pressable disabled={!media.film} onPress={() => media.film && onOpenFilm(media.film)}>
          {media.posterUri ? (
            <Image source={{ uri: media.posterUri }} style={styles.letterSeal} transition={220} />
          ) : (
            <View style={[styles.letterSeal, styles.bannerFallback]} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

function ClippingEntry({
  media,
  styles,
  colors,
  onOpenFilm,
  onOpenProfile
}: {
  media: PageMedia;
  styles: ReturnType<typeof createStyles>;
  colors: ColorScheme;
  onOpenFilm: (film: TmdbSearchResult) => void;
  onOpenProfile: (userId: string) => void;
}) {
  return (
    <View style={styles.quoteStack}>
      <QuoteBanner media={media} styles={styles} colors={colors} onOpenFilm={onOpenFilm} />
    <View style={styles.clipping}>
      <Pressable disabled={!media.film} onPress={() => media.film && onOpenFilm(media.film)}>
        {media.posterUri ? (
          <Image source={{ uri: media.posterUri }} style={styles.clipPoster} transition={220} />
        ) : (
          <View style={[styles.clipPoster, styles.bannerFallback]} />
        )}
      </Pressable>

      <View style={styles.clipCopy}>
        <Pressable onPress={() => onOpenProfile(media.page.friend.id)}>
          <Text style={styles.clipWho}>@{media.page.friend.username}</Text>
        </Pressable>
        {media.evidence ? <Text style={styles.evidence}>{media.evidence}</Text> : null}
        <Pressable disabled={!media.film} onPress={() => media.film && onOpenFilm(media.film)}>
          <Text style={styles.clipTitle}>{media.title}</Text>
        </Pressable>
        {media.yearLabel ? <Text style={styles.year}>{media.yearLabel}</Text> : null}
        <JournalCopy media={media} quoteStyle={styles.clipNote} overviewStyle={styles.clipOverview} />
      </View>
    </View>
    </View>
  );
}

function PlateEntry({
  media,
  styles,
  colors,
  onOpenFilm,
  onOpenProfile
}: {
  media: PageMedia;
  styles: ReturnType<typeof createStyles>;
  colors: ColorScheme;
  onOpenFilm: (film: TmdbSearchResult) => void;
  onOpenProfile: (userId: string) => void;
}) {
  return (
    <View style={styles.page}>
      <Pressable disabled={!media.film} onPress={() => media.film && onOpenFilm(media.film)} style={styles.plateHero}>
        <Still media={media} height={PLATE_HEIGHT} fadeTo={media.lightRoom ? null : colors.background} styles={styles} />
        <View pointerEvents="none" style={[styles.plateCaption, media.lightRoom && styles.captionPlate]}>
          <Text numberOfLines={2} style={styles.plateTitle}>
            {media.title}
          </Text>
          {media.evidence ? <Text style={styles.plateEvidence}>{media.evidence}</Text> : null}
        </View>
      </Pressable>

      <View style={styles.plateEntry}>
        <Pressable onPress={() => onOpenProfile(media.page.friend.id)}>
          <Text style={styles.who}>@{media.page.friend.username}</Text>
        </Pressable>
        <JournalCopy media={media} quoteStyle={styles.note} overviewStyle={styles.overview} />
      </View>
    </View>
  );
}

function StubEntry({
  media,
  styles,
  colors,
  onOpenFilm,
  onOpenProfile
}: {
  media: PageMedia;
  styles: ReturnType<typeof createStyles>;
  colors: ColorScheme;
  onOpenFilm: (film: TmdbSearchResult) => void;
  onOpenProfile: (userId: string) => void;
}) {
  return (
    <View style={styles.quoteStack}>
      <QuoteBanner media={media} styles={styles} colors={colors} onOpenFilm={onOpenFilm} />
    <View style={styles.stub}>
      <Pressable disabled={!media.film} onPress={() => media.film && onOpenFilm(media.film)}>
        {media.posterUri ? (
          <Image source={{ uri: media.posterUri }} style={styles.stubPoster} transition={220} />
        ) : (
          <View style={[styles.stubPoster, styles.bannerFallback]} />
        )}
      </Pressable>

      <View style={styles.stubCopy}>
        <Text style={styles.stubLine}>
          <Text style={styles.who}>@{media.page.friend.username}</Text>
          {media.evidence ? <Text style={styles.evidence}>  {media.evidence}</Text> : null}
        </Text>
        <Pressable disabled={!media.film} onPress={() => media.film && onOpenFilm(media.film)}>
          <Text style={styles.stubTitle}>
            {media.title}
            {media.yearLabel ? ` (${media.yearLabel})` : ""}
          </Text>
        </Pressable>
        <Pressable onPress={() => onOpenProfile(media.page.friend.id)}>
          <JournalCopy media={media} quoteStyle={styles.stubNote} overviewStyle={styles.stubOverview} />
        </Pressable>
      </View>
    </View>
    </View>
  );
}

function JournalPage({
  page,
  slot,
  onOpenFilm,
  onOpenProfile
}: {
  page: FriendsComparatorPage;
  slot: JournalSlot;
  onOpenFilm: (film: TmdbSearchResult) => void;
  onOpenProfile: (userId: string) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lightRoom = isLightSurface(colors.background);
  const [detail, setDetail] = useState<TmdbTitleDetail | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getTmdbTitleDetail(page.tmdb_id, page.media_type)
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
  }, [page.media_type, page.tmdb_id]);

  const display = detail ?? page.tmdb;
  const film: TmdbSearchResult | null = display
    ? {
        id: page.tmdb_id,
        media_type: page.media_type,
        title: display.title,
        year: display.year,
        poster_path: display.poster_path,
        overview: display.overview
      }
    : (page.tmdb ?? null);

  const media: PageMedia = {
    page,
    film,
    title: display?.title ?? "Untitled",
    yearLabel: display?.year && display.year !== "Unknown" ? display.year : null,
    posterUri: display?.poster_path ? `${posterBaseUrl}${display.poster_path}` : undefined,
    backdropUri: detail?.backdrop_path ? `${backdropBaseUrl}${detail.backdrop_path}` : null,
    note: page.note?.trim() || null,
    overview: !(page.note?.trim()) ? (detail?.overview ?? display?.overview ?? "").trim() : "",
    tagline: !page.note?.trim() && detail?.tagline ? detail.tagline.trim() : "",
    evidence: evidenceLine(page),
    lightRoom
  };

  const layout = { media, styles, colors, onOpenFilm, onOpenProfile };

  if (slot === "letter") {
    return <LetterEntry {...layout} />;
  }
  if (slot === "clipping") {
    return <ClippingEntry {...layout} />;
  }
  if (slot === "plate") {
    return <PlateEntry {...layout} />;
  }
  if (slot === "stub") {
    return <StubEntry {...layout} />;
  }

  return <OpeningSpread {...layout} />;
}

export function FriendsJournal({ pages, onOpenFilm, onOpenProfile }: FriendsJournalProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (pages.length === 0) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.kicker}>Tonight</Text>
      {pages.map((page, index) => (
        <JournalPage
          key={page.key}
          page={page}
          slot={SLOTS[index] ?? "stub"}
          onOpenFilm={onOpenFilm}
          onOpenProfile={onOpenProfile}
        />
      ))}
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    wrap: {
      gap: spacing.xl + spacing.sm,
      paddingTop: spacing.sm
    },
    kicker: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12,
    },
    page: {
      gap: 0
    },
    bannerClip: {
      overflow: "hidden",
      position: "relative",
      width: "100%"
    },
    banner: {
      ...StyleSheet.absoluteFill
    },
    bannerFallback: {
      backgroundColor: colors.border
    },
    bannerShade: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.22)"
    },
    posterImage: {
      height: "100%",
      width: "100%"
    },
    title: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 18,
      lineHeight: 22
    },
    year: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    },
    byline: {
      gap: 2,
      marginTop: spacing.xs
    },
    who: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 14
    },
    evidence: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    },
    note: {
      ...type.quote,
      color: colors.text,
      fontSize: 17,
      lineHeight: 24,
      marginTop: spacing.sm
    },
    tagline: {
      ...type.ui,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 0.6,
      marginTop: spacing.sm
    },
    overview: {
      ...type.ui,
      color: colors.text,
      fontSize: 15,
      lineHeight: 22,
      marginTop: spacing.xs
    },
    openingHero: {
      height: OPENING_HERO,
      overflow: "visible",
      position: "relative"
    },
    openingPoster: {
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: 1,
      bottom: -POSTER_OVERHANG,
      height: POSTER_HEIGHT,
      overflow: "hidden",
      position: "absolute",
      right: spacing.sm,
      width: POSTER_WIDTH,
      zIndex: 2
    },
    openingEntry: {
      gap: spacing.xs,
      paddingRight: POSTER_WIDTH + spacing.md,
      paddingTop: POSTER_OVERHANG + spacing.sm
    },
    quoteStack: {
      gap: spacing.md
    },
    letter: {
      gap: spacing.md,
      paddingVertical: spacing.xs
    },
    letterRow: {
      flexDirection: "row",
      gap: spacing.md
    },
    letterInk: {
      flex: 1,
      gap: spacing.sm,
      minWidth: 0
    },
    letterQuote: {
      ...type.quote,
      color: colors.text,
      fontSize: 18,
      lineHeight: 26
    },
    letterBody: {
      ...type.ui,
      color: colors.text,
      fontSize: 15,
      lineHeight: 22
    },
    letterSign: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    },
    letterTitle: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    letterSeal: {
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: 1,
      height: LETTER_SEAL_HEIGHT,
      width: LETTER_SEAL
    },
    clipping: {
      borderLeftColor: colors.border,
      borderLeftWidth: 1,
      flexDirection: "row",
      gap: spacing.md,
      paddingLeft: spacing.md
    },
    clipPoster: {
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: 1,
      height: CLIP_POSTER_HEIGHT,
      width: CLIP_POSTER
    },
    clipCopy: {
      flex: 1,
      gap: 4,
      minWidth: 0
    },
    clipWho: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13
    },
    clipTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 16,
      marginTop: spacing.xs
    },
    clipNote: {
      ...type.quote,
      color: colors.text,
      fontSize: 15,
      lineHeight: 21,
      marginTop: spacing.xs
    },
    clipOverview: {
      ...type.ui,
      color: colors.text,
      fontSize: 13,
      lineHeight: 19,
      marginTop: spacing.xs
    },
    plateHero: {
      height: PLATE_HEIGHT,
      overflow: "hidden",
      position: "relative"
    },
    plateCaption: {
      bottom: 0,
      gap: 2,
      left: 0,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm,
      position: "absolute",
      right: 0
    },
    captionPlate: {
      backgroundColor: "rgba(255,255,255,0.72)"
    },
    plateTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 16
    },
    plateEvidence: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    plateEntry: {
      gap: spacing.xs,
      paddingTop: spacing.md
    },
    stub: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.md,
      paddingTop: spacing.md
    },
    stubPoster: {
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: 1,
      height: STUB_POSTER_HEIGHT,
      width: STUB_POSTER
    },
    stubCopy: {
      flex: 1,
      gap: 4,
      minWidth: 0
    },
    stubLine: {
      ...type.ui
    },
    stubTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15
    },
    stubNote: {
      ...type.quote,
      color: colors.text,
      fontSize: 15,
      lineHeight: 21
    },
    stubOverview: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 19
    }
  });
}
