import * as SplashScreen from "expo-splash-screen";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import {
  loadSeenSplashQuoteKeys,
  loadSplashQuotes,
  recordSplashQuoteSeen,
  type SplashQuote
} from "../lib/splashQuotes";
import {
  loadSplashPrefs,
  markCollectionCompleteCelebrated,
  markMilestoneCelebrated,
  resolveSplashLaunchQuote,
  shouldCelebrateMilestone,
  shouldPlayCollectionComplete,
  type SplashMilestone
} from "../lib/splashProgression";
import { resolveQuoteBannerUri } from "../lib/splashQuoteBanner";
import { useAuth } from "../providers/AuthProvider";
import { useFontsReady } from "../providers/FontProvider";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { hydrateRankingSplashIndex, prepareRankingSplashCard } from "../lib/splashRankingStartup";
import { onSplashReplayRequest } from "../lib/splashReplay";
import { OpeningCurtainSplash } from "./OpeningCurtainSplash";

SplashScreen.preventAutoHideAsync().catch(() => undefined);

type SplashGateProps = {
  children: ReactNode;
};

type SplashProgress = {
  seen: number;
  total: number;
  milestone: SplashMilestone | null;
  collectionComplete: boolean;
};

export function SplashGate({ children }: SplashGateProps) {
  const { session, loading: authLoading } = useAuth();
  const { ready: fontsReady } = useFontsReady();
  const { colors, ready: themeReady } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const userId = session?.user.id ?? null;
  const [quote, setQuote] = useState<SplashQuote | null>(null);
  const [stillUri, setStillUri] = useState<string | null>(null);
  const [quoteProgress, setQuoteProgress] = useState<SplashProgress | null>(null);
  const [showCurtain, setShowCurtain] = useState(true);
  const [quotesReady, setQuotesReady] = useState(false);
  const [splashKey, setSplashKey] = useState(0);
  const previousUserIdRef = useRef<string | null | undefined>(undefined);

  const playCurtain = useCallback(async (options: { waitForStill?: boolean; quote?: SplashQuote } = {}) => {
    try {
      const [quotes, seenKeys, prefs] = await Promise.all([
        loadSplashQuotes(),
        loadSeenSplashQuoteKeys(),
        loadSplashPrefs()
      ]);

      if (options.quote) {
        const seen = await recordSplashQuoteSeen(options.quote);
        setQuoteProgress({
          seen,
          total: quotes.length,
          milestone: null,
          collectionComplete: false
        });
        setQuote(options.quote);
        setStillUri(await resolveQuoteBannerUri(options.quote));
        setSplashKey((current) => current + 1);
        setShowCurtain(true);
        setQuotesReady(true);
        return;
      }

      const picked = await resolveSplashLaunchQuote({
        quotes,
        seenKeys,
        prefs,
        userId,
        waitForStill: options.waitForStill
      });
      let seen = await recordSplashQuoteSeen(picked.quote);
      const total = quotes.length;
      const finalQuote = quotes[quotes.length - 1]!;
      let collectionComplete = shouldPlayCollectionComplete(seen, total, prefs);

      // First full collection: lock the Doctor line and ensure it's marked found.
      if (collectionComplete || seen >= total) {
        seen = await recordSplashQuoteSeen(finalQuote);
        collectionComplete = shouldPlayCollectionComplete(seen, total, prefs);
      }

      const milestone = collectionComplete ? null : shouldCelebrateMilestone(seen, total, prefs);

      if (milestone) {
        await markMilestoneCelebrated(milestone.count);
      }
      if (collectionComplete) {
        await markMilestoneCelebrated(total);
      }

      setQuoteProgress({
        seen,
        total,
        milestone,
        collectionComplete
      });
      setQuote(collectionComplete ? finalQuote : picked.quote);
      setStillUri(collectionComplete ? null : picked.stillUri);
      setSplashKey((current) => current + 1);
      setShowCurtain(true);
      setQuotesReady(true);
    } catch {
      setShowCurtain(false);
      setQuotesReady(true);
    }
  }, [userId]);

  const finishCurtain = useCallback(() => {
    if (quoteProgress?.collectionComplete) {
      void markCollectionCompleteCelebrated();
    }
    setShowCurtain(false);
  }, [quoteProgress?.collectionComplete]);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    const previousUserId = previousUserIdRef.current;

    if (previousUserId === undefined) {
      previousUserIdRef.current = userId;
      void playCurtain();
      return;
    }

    if (previousUserId === null && userId != null) {
      previousUserIdRef.current = userId;
      void playCurtain();
      return;
    }

    previousUserIdRef.current = userId;
  }, [authLoading, playCurtain, userId]);

  useEffect(() => onSplashReplayRequest((options) => void playCurtain(options)), [playCurtain]);

  useEffect(() => {
    if (!userId) {
      return;
    }

    void (async () => {
      await hydrateRankingSplashIndex(userId);
      const [quotes, prefs] = await Promise.all([loadSplashQuotes(), loadSplashPrefs()]);
      void prepareRankingSplashCard(userId, quotes, prefs.rankingSplashQuoteKeys);
    })();
  }, [userId]);

  const splashReady = quotesReady && themeReady && fontsReady;

  useEffect(() => {
    if (!splashReady) {
      return;
    }

    void SplashScreen.hideAsync();
  }, [splashReady]);

  return (
    <View style={styles.root}>
      {children}
      {!splashReady ? <View style={styles.bootCover} /> : null}
      {splashReady && showCurtain && quote && quoteProgress ? (
        <OpeningCurtainSplash
          key={splashKey}
          quote={quote}
          stillUri={stillUri}
          seenCount={quoteProgress.seen}
          totalCount={quoteProgress.total}
          milestone={quoteProgress.milestone}
          collectionComplete={quoteProgress.collectionComplete}
          onFinish={finishCurtain}
        />
      ) : null}
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    root: {
      flex: 1
    },
    bootCover: {
      ...StyleSheet.absoluteFill,
      backgroundColor: colors.background,
      zIndex: 99
    }
  });
}
