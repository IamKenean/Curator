import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { Text } from "./AppText";
import { SHOW_DEV_FEATURES } from "../lib/betaFeatures";
import { countCollected, loadSeenSplashQuoteKeys, loadSplashQuotes } from "../lib/splashQuotes";
import { setSeenSplashQuoteCount } from "../lib/splashProgression";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme";
import { fonts, spacing, type } from "../theme";

export function SplashQuoteDevControls() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [total, setTotal] = useState(0);
  const [seen, setSeen] = useState(0);
  const [draft, setDraft] = useState("0");
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);

  async function refresh() {
    const [quotes, seenKeys] = await Promise.all([loadSplashQuotes(), loadSeenSplashQuoteKeys()]);
    const count = countCollected(quotes, seenKeys);
    setTotal(quotes.length);
    setSeen(count);
    setDraft(String(count));
    setReady(true);
  }

  useEffect(() => {
    if (!SHOW_DEV_FEATURES) {
      return;
    }

    void refresh();
  }, []);

  if (!SHOW_DEV_FEATURES || !ready) {
    return null;
  }

  async function applyCount(next: number) {
    setSaving(true);
    try {
      const applied = await setSeenSplashQuoteCount(next);
      setSeen(applied);
      setDraft(String(applied));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.copy}>
        <Text style={styles.title}>Splash quotes (dev)</Text>
        <Text style={styles.body}>
          Manually set seen count for logo tiers / milestones. Current {seen}/{total}. Reload or
          re-sign-in to replay splash.
        </Text>
        <View style={styles.row}>
          <TextInput
            keyboardType="number-pad"
            value={draft}
            onChangeText={setDraft}
            style={styles.input}
          />
          <Pressable
            disabled={saving}
            onPress={() => void applyCount(Number(draft) || 0)}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Set</Text>
          </Pressable>
        </View>
        <View style={styles.chipRow}>
          {[0, 10, 25, 50, 75, 100, total].filter((value, index, list) => list.indexOf(value) === index).map((value) => (
            <Pressable key={value} disabled={saving} onPress={() => void applyCount(value)} style={styles.chip}>
              <Text style={styles.chipText}>{value}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 14,
      borderWidth: 1,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    copy: {
      gap: spacing.sm
    },
    title: {
      color: colors.text,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    body: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 17
    },
    row: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm
    },
    input: {
      ...type.uiMedium,
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderRadius: 10,
      borderWidth: 1,
      color: colors.text,
      flex: 1,
      fontSize: 14,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    button: {
      backgroundColor: colors.accent,
      borderRadius: 10,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    buttonText: {
      color: "#fff",
      fontSize: 13,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    chipRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.xs
    },
    chip: {
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: 4
    },
    chipText: {
      color: colors.accent,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    }
  });
}
