import { useEffect, useMemo, useRef } from "react";
import { Animated, Dimensions, Easing, Image, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { spokenQuoteText, type SplashQuote } from "../lib/splashQuotes";
import { SplashQuoteBody } from "./SplashQuoteBody";
import { getSplashLogoTier, type SplashMilestone } from "../lib/splashProgression";
import { mix } from "../lib/colorUtils";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");
const QUOTE_HOLD_MS = 3200;
const STILL_HOLD_MS = 4200;
const MILESTONE_HOLD_MS = 4200;
const COMPLETE_HOLD_MS = 7200;
const TRANSLATION_DELAY_MS = 800;
const TRANSLATION_FADE_MS = 700;
const CURTAIN_OPEN_MS = 900;
const STILL_WIDTH = SCREEN_WIDTH - spacing.xl * 2;
const STILL_HEIGHT = Math.round((STILL_WIDTH * 9) / 16);
const QUOTE_SIZE_MAX = 22;
const QUOTE_SIZE_MIN = 16;
const QUOTE_SHRINK_START = 72;
const QUOTE_SHRINK_SPAN = 120;

function quoteMetrics(text: string) {
  const length = text.replace(/\s+/g, " ").trim().length;
  const t = Math.min(1, Math.max(0, (length - QUOTE_SHRINK_START) / QUOTE_SHRINK_SPAN));
  const fontSize = Math.round(QUOTE_SIZE_MAX - t * (QUOTE_SIZE_MAX - QUOTE_SIZE_MIN));
  return {
    fontSize,
    lineHeight: Math.round(fontSize * 1.36)
  };
}

type OpeningCurtainSplashProps = {
  quote: SplashQuote;
  stillUri?: string | null;
  seenCount: number;
  totalCount: number;
  milestone?: SplashMilestone | null;
  collectionComplete?: boolean;
  onFinish: () => void;
};

export function OpeningCurtainSplash({
  quote,
  stillUri = null,
  seenCount,
  totalCount,
  milestone = null,
  collectionComplete = false,
  onFinish
}: OpeningCurtainSplashProps) {
  const { colors } = useTheme();
  const allFound = totalCount > 0 && seenCount >= totalCount;
  const tier = useMemo(() => getSplashLogoTier(seenCount, totalCount), [seenCount, totalCount]);
  const styles = useMemo(() => createStyles(colors, tier.curtainMix), [colors, tier.curtainMix]);
  const quoteSize = useMemo(() => quoteMetrics(spokenQuoteText(quote.quote)), [quote.quote]);
  const translationSize = useMemo(
    () => ({
      fontSize: quoteSize.fontSize > 18 ? 15 : 13,
      lineHeight: quoteSize.fontSize > 18 ? 22 : 19
    }),
    [quoteSize.fontSize]
  );
  const leftCurtain = useRef(new Animated.Value(0)).current;
  const rightCurtain = useRef(new Animated.Value(0)).current;
  const quoteOpacity = useRef(new Animated.Value(0)).current;
  const translationOpacity = useRef(new Animated.Value(0)).current;
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const footerOpacity = useRef(new Animated.Value(0)).current;
  // Color must stay on the JS driver — never pair it with native-driven opacity on the same node.
  const logoColorProgress = useRef(new Animated.Value(collectionComplete ? 0 : 1)).current;

  useEffect(() => {
    let holdTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;
    const animations: Animated.CompositeAnimation[] = [];
    const hasTranslation = Boolean(quote.translation?.trim());
    translationOpacity.setValue(0);

    const openCurtains = Animated.parallel([
      Animated.timing(leftCurtain, {
        toValue: -SCREEN_WIDTH / 2,
        duration: CURTAIN_OPEN_MS,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true
      }),
      Animated.timing(rightCurtain, {
        toValue: SCREEN_WIDTH / 2,
        duration: CURTAIN_OPEN_MS,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true
      }),
      Animated.timing(quoteOpacity, {
        toValue: 0,
        duration: 420,
        delay: 120,
        useNativeDriver: true
      }),
      Animated.timing(titleOpacity, {
        toValue: 0,
        duration: 320,
        useNativeDriver: true
      }),
      Animated.timing(footerOpacity, {
        toValue: 0,
        duration: 280,
        useNativeDriver: true
      })
    ]);
    animations.push(openCurtains);

    const finishWithCurtains = () => {
      if (cancelled) {
        return;
      }
      openCurtains.start(({ finished }) => {
        if (finished && !cancelled) {
          onFinish();
        }
      });
    };

    const holdThenFinish = (holdMs: number) => {
      holdTimer = setTimeout(finishWithCurtains, holdMs);
    };

    const fadeTranslationThenHold = (holdMs: number) => {
      if (!hasTranslation) {
        holdThenFinish(holdMs);
        return;
      }

      const translationIn = Animated.timing(translationOpacity, {
        toValue: 1,
        duration: TRANSLATION_FADE_MS,
        delay: TRANSLATION_DELAY_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      });
      animations.push(translationIn);
      translationIn.start(({ finished }) => {
        if (!finished || cancelled) {
          return;
        }
        holdThenFinish(holdMs);
      });
    };

    if (collectionComplete) {
      // Beat 1: logo alone
      const logoIn = Animated.timing(titleOpacity, {
        toValue: 1,
        duration: 900,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      });
      animations.push(logoIn);

      logoIn.start(({ finished }) => {
        if (!finished || cancelled) {
          return;
        }

        // Beat 2: red → bronze → gold (JS driver only, on a separate text node)
        const colorShift = Animated.timing(logoColorProgress, {
          toValue: 1,
          duration: 2800,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: false
        });
        animations.push(colorShift);

        colorShift.start(({ finished: colorFinished }) => {
          if (!colorFinished || cancelled) {
            return;
          }

          // Beat 3: quote + one quiet line
          const quoteIn = Animated.parallel([
            Animated.timing(quoteOpacity, {
              toValue: 1,
              duration: 1100,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true
            }),
            Animated.timing(footerOpacity, {
              toValue: 1,
              duration: 900,
              delay: 400,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true
            })
          ]);
          animations.push(quoteIn);

          quoteIn.start(({ finished: quoteFinished }) => {
            if (!quoteFinished || cancelled) {
              return;
            }

            fadeTranslationThenHold(COMPLETE_HOLD_MS);
          });
        });
      });
    } else {
      const holdMs = milestone ? MILESTONE_HOLD_MS : stillUri ? STILL_HOLD_MS : QUOTE_HOLD_MS;
      const fadeIn = Animated.parallel([
        Animated.timing(titleOpacity, {
          toValue: 1,
          duration: 500,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        }),
        Animated.timing(quoteOpacity, {
          toValue: 1,
          duration: 650,
          delay: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        }),
        Animated.timing(footerOpacity, {
          toValue: 1,
          duration: 650,
          delay: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        })
      ]);
      animations.push(fadeIn);

      fadeIn.start(({ finished }) => {
        if (!finished || cancelled) {
          return;
        }
        fadeTranslationThenHold(holdMs);
      });
    }

    return () => {
      cancelled = true;
      if (holdTimer) {
        clearTimeout(holdTimer);
      }
      animations.forEach((animation) => animation.stop());
    };
  }, [
    collectionComplete,
    footerOpacity,
    leftCurtain,
    logoColorProgress,
    milestone,
    onFinish,
    quote.translation,
    quoteOpacity,
    rightCurtain,
    translationOpacity,
    stillUri,
    titleOpacity
  ]);

  const animatedLogoColor = collectionComplete
    ? logoColorProgress.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: ["#FF2A2A", "#CD7F32", "#D4AF37"]
      })
    : tier.logoColor;

  const logoGlow = collectionComplete
    ? logoColorProgress.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: ["rgba(255,42,42,0.15)", "rgba(205,127,50,0.35)", "rgba(212,175,55,0.55)"]
      })
    : tier.glowColor ?? "transparent";

  const logoGlowRadius = collectionComplete
    ? logoColorProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [0, 16]
      })
    : tier.glowRadius;

  return (
    <View style={styles.root} pointerEvents="auto">
      <View style={styles.quoteLayer} pointerEvents="none">
        {/* Opacity on wrapper (native). Color on text (JS). Never both on one node. */}
        <Animated.View style={{ opacity: titleOpacity }}>
          <Animated.Text
            style={[
              styles.appName,
              collectionComplete && styles.appNameComplete,
              stillUri ? styles.appNameWithStill : null,
              {
                color: animatedLogoColor,
                textShadowColor: logoGlow,
                textShadowRadius: logoGlowRadius as number,
                textShadowOffset: { width: 0, height: 0 }
              }
            ]}
          >
            Curator
          </Animated.Text>
        </Animated.View>

        {stillUri ? (
          <Animated.View style={{ opacity: quoteOpacity }}>
            <Image resizeMode="cover" source={{ uri: stillUri }} style={styles.stillImage} />
          </Animated.View>
        ) : null}

        <Animated.View style={[styles.quoteBlock, { opacity: quoteOpacity }]}>
          <SplashQuoteBody
            quote={
              quote.translation?.trim()
                ? { ...quote, translation: undefined }
                : quote
            }
            quoteStyle={[styles.quote, quoteSize]}
            speakerStyle={styles.speaker}
            translationStyle={[styles.translation, translationSize]}
          />
          {quote.translation?.trim() ? (
            <Animated.View style={{ opacity: translationOpacity }}>
              <SplashQuoteBody
                quote={{ quote: quote.translation, source: quote.source }}
                quoteMarks="none"
                quoteStyle={[styles.translation, translationSize]}
                speakerStyle={styles.speaker}
                translationStyle={[styles.translation, translationSize]}
              />
            </Animated.View>
          ) : null}
          {quote.source.trim().toLowerCase() !== "curator" ? (
            <Text style={styles.source}>— {quote.source}</Text>
          ) : null}
        </Animated.View>

        <Animated.View style={[styles.footer, { opacity: footerOpacity }]}>
          {collectionComplete ? (
            <Text style={styles.completeLine}>You've collected ours. Now go write yours.</Text>
          ) : stillUri || allFound ? null : (
            <>
              <Text style={styles.progress}>
                {seenCount} out of {totalCount} quotes found
              </Text>
              {milestone ? <Text style={styles.milestone}>{milestone.title}</Text> : null}
            </>
          )}
        </Animated.View>
      </View>

      <Animated.View
        style={[styles.curtain, styles.curtainLeft, { transform: [{ translateX: leftCurtain }] }]}
      />
      <Animated.View
        style={[styles.curtain, styles.curtainRight, { transform: [{ translateX: rightCurtain }] }]}
      />
    </View>
  );
}

function createStyles(colors: ColorScheme, curtainMix: number) {
  const curtain = mix(colors.accent, colors.background, curtainMix);
  const curtainEdge = mix(colors.accent, "#000000", 0.72);

  return StyleSheet.create({
    root: {
      ...StyleSheet.absoluteFill,
      backgroundColor: colors.background,
      zIndex: 100
    },
    quoteLayer: {
      ...StyleSheet.absoluteFill,
      alignItems: "center",
      backgroundColor: colors.background,
      justifyContent: "center",
      paddingHorizontal: spacing.xl,
      zIndex: 2
    },
    appName: {
      ...type.display,
      fontSize: 13,
      letterSpacing: 2.4,
      marginBottom: spacing.lg,
      textTransform: "uppercase"
    },
    appNameComplete: {
      fontSize: 18,
      letterSpacing: 4,
      marginBottom: spacing.xl
    },
    appNameWithStill: {
      marginBottom: spacing.md
    },
    stillImage: {
      backgroundColor: mix(colors.text, colors.background, 0.08),
      height: STILL_HEIGHT,
      marginBottom: spacing.lg,
      width: STILL_WIDTH
    },
    quoteBlock: {
      gap: spacing.md,
      maxWidth: 340
    },
    quote: {
      ...type.quote,
      color: colors.text,
      fontSize: 22,
      lineHeight: 30,
      textAlign: "center"
    },
    translation: {
      ...type.quote,
      color: colors.muted,
      fontSize: 15,
      lineHeight: 22,
      textAlign: "center"
    },
    speaker: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 11,
      letterSpacing: 0.4,
      textAlign: "center"
    },
    source: {
      ...type.ui,
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20,
      textAlign: "center"
    },
    footer: {
      alignItems: "center",
      marginTop: spacing.xl
    },
    progress: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 11,
      letterSpacing: 0.4,
      textAlign: "center",
      textTransform: "uppercase"
    },
    milestone: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 13,
      marginTop: spacing.sm,
      textAlign: "center"
    },
    completeLine: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      letterSpacing: 0.2,
      lineHeight: 18,
      textAlign: "center"
    },
    curtain: {
      backgroundColor: curtain,
      height: SCREEN_HEIGHT,
      position: "absolute",
      top: 0,
      width: SCREEN_WIDTH / 2,
      zIndex: 1
    },
    curtainLeft: {
      borderRightColor: curtainEdge,
      borderRightWidth: 2,
      left: 0
    },
    curtainRight: {
      borderLeftColor: curtainEdge,
      borderLeftWidth: 2,
      right: 0
    }
  });
}
