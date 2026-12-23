import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../src/components/AppText";
import { FadingQuote } from "../src/components/FadingQuote";
import { RequestLineSheet } from "../src/components/RequestLineSheet";
import { HouseLights } from "../src/components/HouseLights";
import { Screen } from "../src/components/Screen";
import { TabTopBar, TabTopBarSide, TabTopBarSpacer } from "../src/components/TabTopBar";
import { resolveQuoteBannerUri } from "../src/lib/splashQuoteBanner";
import { requestSplashReplay } from "../src/lib/splashReplay";
import {
  loadSeenSplashQuoteKeys,
  loadSplashQuotes,
  splashQuoteKey,
  type SplashQuote
} from "../src/lib/splashQuotes";
import { useTheme } from "../src/providers/ThemeProvider";
import type { ColorScheme } from "../src/theme";
import { POSTER_RADIUS, spacing, type } from "../src/theme";

const STILL_BATCH = 6;

/** Every splash line this phone has collected, newest first. Tap one to play its splash again. */
export default function LinesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [collected, setCollected] = useState<SplashQuote[]>([]);
  const [stills, setStills] = useState<Record<string, string | null>>({});
  const [requestOpen, setRequestOpen] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void Promise.all([loadSplashQuotes(), loadSeenSplashQuoteKeys()])
        .then(([quotes, seenKeys]) => {
          if (!active) {
            return;
          }
          const byKey = new Map(quotes.map((quote) => [splashQuoteKey(quote), quote]));
          setTotal(quotes.length);
          setCollected(
            [...seenKeys]
              .reverse()
              .map((key) => byKey.get(key))
              .filter((quote): quote is SplashQuote => Boolean(quote))
          );
        })
        .catch(() => undefined)
        .finally(() => {
          if (active) {
            setLoading(false);
          }
        });
      return () => {
        active = false;
      };
    }, [])
  );

  // Same stills the splash shows; most are already cached from when the line first appeared.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      for (let start = 0; start < collected.length && !cancelled; start += STILL_BATCH) {
        const batch = collected.slice(start, start + STILL_BATCH);
        const uris = await Promise.all(batch.map((quote) => resolveQuoteBannerUri(quote).catch(() => null)));
        if (!cancelled) {
          setStills((current) => {
            const next = { ...current };
            batch.forEach((quote, index) => {
              next[splashQuoteKey(quote)] = uris[index] ?? null;
            });
            return next;
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [collected]);

  const progress = total > 0 ? Math.min(1, collected.length / total) : 0;
  const [latest, ...rest] = collected;

  return (
    <Screen
      edges={["left", "right"]}
      headerStyle={styles.header}
      contentContainerStyle={styles.content}
      header={
        <TabTopBar
          title="Your lines"
          left={
            <TabTopBarSide
              icon="chevron-back"
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/profile"))}
            />
          }
          right={<TabTopBarSpacer />}
        />
      }
    >
      <View style={styles.summary}>
        <Text style={styles.kicker}>Collection</Text>
        <Text style={styles.count}>
          {collected.length}
          <Text style={styles.countOf}> of {total} lines</Text>
        </Text>
        <View style={styles.track}>
          <View style={[styles.trackFill, { width: `${progress * 100}%` }]} />
        </View>
        <Text style={styles.hint}>A new line greets you each time Curator opens. Tap one to play it again.</Text>
      </View>

      {loading ? <HouseLights /> : null}

      {!loading && collected.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyQuote}>“Every story starts with a first line.”</Text>
          <Text style={styles.hint}>Open Curator a few times. Each splash line you see lands here.</Text>
        </View>
      ) : null}

      {latest ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Plays this splash"
          onPress={() => requestSplashReplay({ quote: latest })}
          style={({ pressed }) => [styles.hero, pressed && styles.pressed]}
        >
          {stills[splashQuoteKey(latest)] ? (
            <Image
              contentFit="cover"
              source={{ uri: stills[splashQuoteKey(latest)]! }}
              style={StyleSheet.absoluteFill}
              transition={200}
            />
          ) : null}
          <LinearGradient
            colors={["rgba(0,0,0,0.15)", "rgba(0,0,0,0.88)"]}
            locations={[0.2, 1]}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.heroTag}>
            <Text style={styles.heroTagText}>Latest line</Text>
          </View>
          <View style={styles.heroCopy}>
            <FadingQuote
              quote={latest}
              quoteStyle={styles.heroQuote}
              translationStyle={styles.heroTranslation}
              speakerStyle={styles.heroSpeaker}
              markColor="rgba(255,255,255,0.3)"
              markActiveColor="#fff"
            />
            <Text numberOfLines={1} style={styles.heroSource}>
              {latest.source}
            </Text>
          </View>
        </Pressable>
      ) : null}

      {rest.length > 0 ? (
        <View>
          <Text style={[styles.kicker, styles.listKicker]}>Earlier</Text>
          {rest.map((quote) => {
            const key = splashQuoteKey(quote);
            const still = stills[key];
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityHint="Plays this splash"
                onPress={() => requestSplashReplay({ quote })}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={styles.thumb}>
                  {still ? (
                    <Image contentFit="cover" source={{ uri: still }} style={styles.thumbImage} transition={200} />
                  ) : null}
                </View>
                <View style={styles.rowCopy}>
                  <FadingQuote
                    quote={quote}
                    numberOfLines={4}
                    quoteStyle={styles.rowQuote}
                    translationStyle={styles.rowTranslation}
                    speakerStyle={styles.rowSpeaker}
                    markColor={colors.border}
                    markActiveColor={colors.accent}
                  />
                  <Text numberOfLines={1} style={styles.rowSource}>
                    {quote.source}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {!loading ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={6}
          onPress={() => setRequestOpen(true)}
          style={styles.requestLink}
        >
          <Text style={styles.hint}>Missing a line you love?</Text>
          <Text style={styles.requestText}>Request one</Text>
          <Ionicons name="arrow-forward" size={14} color={colors.accent} />
        </Pressable>
      ) : null}

      <RequestLineSheet visible={requestOpen} onClose={() => setRequestOpen(false)} />
    </Screen>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    header: {
      paddingHorizontal: spacing.sm
    },
    content: {
      gap: spacing.xl,
      paddingBottom: spacing.xl,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    summary: {
      gap: spacing.sm
    },
    count: {
      ...type.display,
      color: colors.text,
      fontSize: 40,
      lineHeight: 44
    },
    countOf: {
      ...type.ui,
      color: colors.muted,
      fontSize: 15
    },
    track: {
      backgroundColor: colors.border,
      height: StyleSheet.hairlineWidth * 2
    },
    trackFill: {
      backgroundColor: colors.accent,
      height: StyleSheet.hairlineWidth * 2
    },
    hint: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    empty: {
      gap: spacing.sm,
      paddingVertical: spacing.lg
    },
    emptyQuote: {
      ...type.quote,
      color: colors.text,
      fontSize: 18,
      lineHeight: 25
    },
    pressed: {
      opacity: 0.7
    },
    hero: {
      aspectRatio: 4 / 3,
      backgroundColor: colors.card,
      borderRadius: POSTER_RADIUS,
      justifyContent: "flex-end",
      overflow: "hidden"
    },
    heroTag: {
      backgroundColor: "rgba(0,0,0,0.72)",
      left: spacing.sm,
      paddingHorizontal: 8,
      paddingVertical: 4,
      position: "absolute",
      top: spacing.sm
    },
    heroTagText: {
      ...type.display,
      color: "#fff",
      fontSize: 8,
      letterSpacing: 0.7,
      textTransform: "uppercase"
    },
    heroCopy: {
      gap: spacing.sm,
      padding: spacing.lg
    },
    heroQuote: {
      ...type.quote,
      color: "#fff",
      fontSize: 22,
      lineHeight: 30
    },
    heroTranslation: {
      ...type.quote,
      color: "rgba(255,255,255,0.78)",
      fontSize: 20,
      lineHeight: 28
    },
    heroSpeaker: {
      ...type.display,
      color: "rgba(255,255,255,0.72)",
      fontSize: 9,
      letterSpacing: 1.2,
      textTransform: "uppercase"
    },
    heroSource: {
      ...type.uiMedium,
      color: "rgba(255,255,255,0.72)",
      fontSize: 12
    },
    listKicker: {
      marginBottom: spacing.xs
    },
    row: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.md,
      paddingVertical: spacing.md
    },
    thumb: {
      aspectRatio: 16 / 9,
      backgroundColor: colors.card,
      borderRadius: POSTER_RADIUS,
      overflow: "hidden",
      width: 96
    },
    thumbImage: {
      height: "100%",
      width: "100%"
    },
    rowCopy: {
      flex: 1,
      gap: 6,
      minWidth: 0
    },
    rowQuote: {
      ...type.quote,
      color: colors.text,
      fontSize: 15,
      lineHeight: 21
    },
    rowTranslation: {
      ...type.quote,
      color: colors.muted,
      fontSize: 15,
      lineHeight: 21
    },
    rowSpeaker: {
      ...type.display,
      color: colors.muted,
      fontSize: 8,
      letterSpacing: 1.2,
      textTransform: "uppercase"
    },
    rowSource: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    requestLink: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6
    },
    requestText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 13
    }
  });
}
