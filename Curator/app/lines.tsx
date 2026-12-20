import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../src/components/AppText";
import { EmptyState } from "../src/components/EmptyState";
import { RequestLineSheet } from "../src/components/RequestLineSheet";
import { Screen } from "../src/components/Screen";
import { SplashQuoteBody } from "../src/components/SplashQuoteBody";
import { requestSplashReplay } from "../src/lib/splashReplay";
import {
  loadSeenSplashQuoteKeys,
  loadSplashQuotes,
  splashQuoteKey,
  type SplashQuote
} from "../src/lib/splashQuotes";
import { useTheme } from "../src/providers/ThemeProvider";
import type { ColorScheme } from "../src/theme";
import { spacing, type } from "../src/theme";

/** Every splash line this phone has collected, newest first. Tap one to play its splash again. */
export default function LinesScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [collected, setCollected] = useState<SplashQuote[]>([]);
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

  const progress = total > 0 ? Math.min(1, collected.length / total) : 0;

  return (
    <Screen>
      <View style={styles.summary}>
        <Text style={styles.count}>
          {collected.length}
          <Text style={styles.countOf}> of {total} lines</Text>
        </Text>
        <View style={styles.track}>
          <View style={[styles.trackFill, { width: `${progress * 100}%` }]} />
        </View>
        <Text style={styles.hint}>A new line greets you each time Curator opens. Tap one to play it again.</Text>
      </View>

      {!loading && collected.length === 0 ? (
        <EmptyState title="No lines yet" body="Open Curator a few times. Each splash line you see lands here." />
      ) : null}

      <View>
        {collected.map((quote) => (
          <Pressable
            key={splashQuoteKey(quote)}
            accessibilityRole="button"
            accessibilityHint="Plays this splash"
            onPress={() => requestSplashReplay({ quote })}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <SplashQuoteBody
              compact
              quote={quote}
              quoteMarks="curly"
              quoteStyle={styles.quoteText}
              speakerStyle={styles.speaker}
              translationStyle={styles.translation}
            />
            <Text style={styles.source}>{quote.source}</Text>
          </Pressable>
        ))}
      </View>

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
    summary: {
      gap: spacing.sm,
      paddingBottom: spacing.md
    },
    count: {
      ...type.display,
      color: colors.text,
      fontSize: 32
    },
    countOf: {
      ...type.ui,
      color: colors.muted,
      fontSize: 15
    },
    track: {
      backgroundColor: colors.border,
      height: 2
    },
    trackFill: {
      backgroundColor: colors.accent,
      height: 2
    },
    hint: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    row: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      gap: 4,
      paddingVertical: spacing.md
    },
    pressed: {
      opacity: 0.6
    },
    quoteText: {
      ...type.quote,
      color: colors.text,
      fontSize: 16,
      lineHeight: 22
    },
    speaker: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 0.3
    },
    translation: {
      ...type.quote,
      color: colors.muted,
      fontSize: 12,
      lineHeight: 16
    },
    source: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    requestLink: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      paddingVertical: spacing.lg
    },
    requestText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 13
    }
  });
}
