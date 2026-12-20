import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Text } from "./AppText";
import { Button } from "./Button";
import { SheetFrame } from "./SheetFrame";
import {
  PROFILE_QUOTE_MAX_LENGTH,
  PROFILE_STILL_LAYOUTS,
  type ProfileStillLayout
} from "../lib/profileBackdrops";
import { loadSplashQuotes, spokenQuoteText, type SplashQuote } from "../lib/splashQuotes";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { POSTER_RADIUS, spacing, type } from "../theme";

/** Mini picture of each layout, drawn with the same proportions as the real thing. */
function LayoutDiagram({ layout, color }: { layout: ProfileStillLayout; color: string }) {
  const box = { backgroundColor: color, borderRadius: 1 };
  if (layout === "wide" || layout === "quote") {
    return (
      <View style={[diagram.frame, box]}>
        {layout === "quote" ? <View style={diagram.quoteLine} /> : null}
      </View>
    );
  }
  if (layout === "feature") {
    return (
      <View style={[diagram.frame, diagram.row]}>
        <View style={[box, diagram.featureMain]} />
        <View style={diagram.featureSide}>
          <View style={[box, diagram.fill]} />
          <View style={[box, diagram.fill]} />
        </View>
      </View>
    );
  }
  const count = layout === "pair" ? 2 : 3;
  return (
    <View style={[diagram.frame, diagram.row, diagram.center]}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[box, diagram.fill, { aspectRatio: 16 / 9 }]} />
      ))}
    </View>
  );
}

const diagram = StyleSheet.create({
  frame: { height: 34, width: 60 },
  row: { flexDirection: "row", gap: 2 },
  center: { alignItems: "center" },
  fill: { flex: 1 },
  featureMain: { flex: 2 },
  featureSide: { flex: 1, gap: 2 },
  quoteLine: {
    backgroundColor: "rgba(0,0,0,0.55)",
    bottom: 5,
    height: 3,
    left: 5,
    position: "absolute",
    width: 30
  }
});

type ProfileLayoutSheetProps = {
  visible: boolean;
  layout: ProfileStillLayout;
  onSelect: (layout: ProfileStillLayout) => void;
  onClose: () => void;
};

export function ProfileLayoutSheet({ visible, layout, onSelect, onClose }: ProfileLayoutSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <SheetFrame visible={visible} kicker="Profile" title="Still layout" onClose={onClose}>
      <Text style={styles.hint}>Stills you’ve already pinned stay put when you switch.</Text>
      <View>
        {PROFILE_STILL_LAYOUTS.map((option) => {
          const selected = option.layout === layout;
          return (
            <Pressable
              key={option.layout}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onSelect(option.layout)}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}
            >
              <LayoutDiagram layout={option.layout} color={selected ? colors.text : colors.subtle} />
              <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>{option.label}</Text>
              {selected ? <Ionicons name="checkmark" size={18} color={colors.accent} /> : null}
            </Pressable>
          );
        })}
      </View>
    </SheetFrame>
  );
}

function sameTitle(a: string, b: string) {
  const clean = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  return clean(a) === clean(b);
}

/** Mount it only while open, so the draft starts from the saved line each time. */
type ProfileQuoteSheetProps = {
  visible: boolean;
  filmTitle: string;
  quote: string | null;
  /** A picked Curator line keeps its ((Speaker)) marks and translation so it can fade on the still. */
  onSave: (quote: string | null, translation?: string | null) => void;
  onClose: () => void;
};

export function ProfileQuoteSheet({ visible, filmTitle, quote, onSave, onClose }: ProfileQuoteSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const savedText = quote ? spokenQuoteText(quote) : "";
  const [draft, setDraft] = useState(savedText);
  const [suggestions, setSuggestions] = useState<SplashQuote[]>([]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    let cancelled = false;
    void loadSplashQuotes()
      .then((all) => {
        if (!cancelled) {
          setSuggestions(all.filter((item) => sameTitle(item.source, filmTitle)));
        }
      })
      .catch(() => setSuggestions([]));
    return () => {
      cancelled = true;
    };
  }, [filmTitle, visible]);

  const trimmed = draft.trim();

  return (
    <SheetFrame visible={visible} kicker="A line from" title={filmTitle} onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.quoteContent}>
        {suggestions.length > 0 ? (
          <View style={styles.suggestions}>
            <Text style={styles.subLabel}>From Curator’s lines</Text>
            {suggestions.map((line) => (
              <Pressable
                key={line.quote}
                accessibilityRole="button"
                onPress={() => onSave(line.quote, line.translation ?? null)}
                style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}
              >
                <Text style={styles.suggestionText}>“{spokenQuoteText(line.quote)}”</Text>
                {line.translation?.trim() ? (
                  <Text style={styles.suggestionTranslation}>{spokenQuoteText(line.translation)}</Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.typeBlock}>
          <Text style={styles.subLabel}>{suggestions.length > 0 ? "Or type your own" : "Type the line"}</Text>
          <TextInput
            multiline
            maxLength={PROFILE_QUOTE_MAX_LENGTH}
            placeholder="The line, as it's said"
            placeholderTextColor={colors.subtle}
            value={draft}
            onChangeText={setDraft}
            style={styles.input}
          />
          <Text style={styles.count}>
            {trimmed.length}/{PROFILE_QUOTE_MAX_LENGTH}
          </Text>
          <Button title="Save line" disabled={!trimmed || trimmed === savedText} onPress={() => onSave(trimmed, null)} />
          {quote ? (
            <Pressable accessibilityRole="button" hitSlop={6} onPress={() => onSave(null)} style={styles.remove}>
              <Text style={styles.removeText}>Remove line</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </SheetFrame>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    hint: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    option: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.md,
      minHeight: 56,
      paddingVertical: spacing.sm
    },
    pressed: {
      opacity: 0.6
    },
    optionLabel: {
      ...type.ui,
      color: colors.muted,
      flex: 1,
      fontSize: 15
    },
    optionLabelSelected: {
      ...type.uiMedium,
      color: colors.text
    },
    quoteContent: {
      gap: spacing.lg,
      paddingBottom: spacing.md
    },
    suggestions: {
      gap: 2
    },
    subLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      marginBottom: 6,
      textTransform: "uppercase"
    },
    suggestion: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      paddingVertical: spacing.sm
    },
    suggestionTranslation: {
      ...type.quote,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18,
      marginTop: 2
    },
    suggestionText: {
      ...type.quote,
      color: colors.text,
      fontSize: 15,
      lineHeight: 21
    },
    typeBlock: {
      gap: spacing.sm
    },
    input: {
      ...type.quote,
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      color: colors.text,
      fontSize: 16,
      minHeight: 64,
      paddingHorizontal: 0,
      paddingVertical: spacing.sm,
      textAlignVertical: "top"
    },
    count: {
      ...type.ui,
      alignSelf: "flex-end",
      color: colors.subtle,
      fontSize: 11
    },
    remove: {
      alignSelf: "center",
      borderRadius: POSTER_RADIUS,
      paddingVertical: spacing.sm
    },
    removeText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 13
    }
  });
}
