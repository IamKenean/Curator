import { type ReactNode, useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { loadSplashQuotes, pickRandomSplashQuote, type SplashQuote } from "../lib/splashQuotes";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";
import { Text } from "./AppText";
import { FadingQuote } from "./FadingQuote";

type TheaterAuthFrameProps = {
  /** Small label over the form, e.g. "Sign in". */
  kicker?: string;
  children: ReactNode;
};

/** Sign in, sign up and reset: the wordmark, a line from a film, then the form. */
export function TheaterAuthFrame({ kicker, children }: TheaterAuthFrameProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [line, setLine] = useState<SplashQuote | null>(null);

  useEffect(() => {
    let active = true;
    void loadSplashQuotes()
      .then((quotes) => {
        if (active) {
          setLine(pickRandomSplashQuote(quotes));
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return (
    <View style={[styles.root, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.md }]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.keyboard}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.marquee}>
            <Text style={styles.wordmark}>Curator</Text>
            <View style={styles.rule} />
            {line ? (
              <View style={styles.line}>
                <FadingQuote
                  quote={line}
                  quoteStyle={styles.quote}
                  translationStyle={styles.translation}
                  speakerStyle={styles.speaker}
                  markColor={colors.border}
                  markActiveColor={colors.muted}
                  numberOfLines={4}
                />
                <Text style={styles.source}>{line.source}</Text>
              </View>
            ) : (
              <View style={styles.linePlaceholder} />
            )}
          </View>
          <View style={styles.form}>
            {kicker ? <Text style={styles.kicker}>{kicker}</Text> : null}
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export function TheaterAuthLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress} style={{ minHeight: 32, justifyContent: "center" }}>
      <Text style={{ ...type.uiMedium, color: colors.muted, fontSize: 14, textAlign: "center" }}>{label}</Text>
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    root: {
      backgroundColor: colors.background,
      flex: 1
    },
    keyboard: {
      flex: 1
    },
    scroll: {
      flexGrow: 1,
      gap: spacing.xl * 1.5,
      justifyContent: "center",
      paddingHorizontal: spacing.lg
    },
    marquee: {
      alignItems: "center",
      gap: spacing.md
    },
    wordmark: {
      ...type.display,
      color: colors.text,
      fontSize: 22,
      letterSpacing: 7,
      textAlign: "center",
      textTransform: "uppercase"
    },
    rule: {
      backgroundColor: colors.accent,
      height: 2,
      width: 28
    },
    line: {
      alignItems: "center",
      gap: spacing.sm,
      minHeight: 96
    },
    linePlaceholder: {
      minHeight: 96
    },
    quote: {
      ...type.quote,
      color: colors.text,
      fontSize: 18,
      lineHeight: 26,
      textAlign: "center"
    },
    translation: {
      ...type.quote,
      color: colors.muted,
      fontSize: 16,
      lineHeight: 23,
      textAlign: "center"
    },
    speaker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.2,
      marginBottom: 4,
      textAlign: "center",
      textTransform: "uppercase"
    },
    source: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
      textAlign: "center",
      textTransform: "uppercase"
    },
    kicker: {
      ...type.display,
      color: colors.text,
      fontSize: 12,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    form: {
      gap: spacing.lg
    }
  });
}
