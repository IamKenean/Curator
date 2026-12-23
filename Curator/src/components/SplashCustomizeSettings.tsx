import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Switch, View } from "react-native";
import { Text } from "./AppText";
import { SearchField } from "./SearchField";
import { SplashQuoteBody } from "./SplashQuoteBody";
import {
  countCollected,
  loadSeenSplashQuoteKeys,
  loadSplashQuotes,
  spokenQuoteText,
  splashQuoteKey,
  type SplashQuote
} from "../lib/splashQuotes";
import {
  isSplashCustomizeUnlocked,
  loadSplashPrefs,
  updateSplashPrefs,
  type SplashPrefs,
  type SplashQuoteMode
} from "../lib/splashProgression";
import { useAuth } from "../providers/AuthProvider";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";
import { hydrateRankingSplashIndex, loadRankingSplashOptions, prepareRankingSplashCard, type RankingSplashOption } from "../lib/splashRankingStartup";

const MODE_OPTIONS: { mode: SplashQuoteMode; label: string; hint: string }[] = [
  { mode: "random", label: "Random", hint: "A different line each open." },
  { mode: "quote_of_day", label: "Quote of the day", hint: "One line until tomorrow." },
  { mode: "favorite", label: "Favorite", hint: "The same line each time." },
  { mode: "original", label: "House greeting", hint: "The original Curator quote." }
];

const SEARCH_RESULT_LIMIT = 24;

function quoteMatchesQuery(quote: SplashQuote, query: string) {
  const haystack = [quote.quote, quote.translation ?? "", quote.source, spokenQuoteText(quote.quote)]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

type SplashCustomizeSettingsProps = {
  onPlaySplash?: () => void;
  onPlayQuote?: (quote: SplashQuote) => void;
  hideHeading?: boolean;
};

export function SplashCustomizeSettings({ onPlaySplash, onPlayQuote, hideHeading }: SplashCustomizeSettingsProps) {
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [ready, setReady] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [seen, setSeen] = useState(0);
  const [total, setTotal] = useState(0);
  const [quotes, setQuotes] = useState<SplashQuote[]>([]);
  const [seenKeys, setSeenKeys] = useState<string[]>([]);
  const [prefs, setPrefs] = useState<SplashPrefs | null>(null);
  const [rankingOptions, setRankingOptions] = useState<RankingSplashOption[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    void (async () => {
      const [allQuotes, keys, nextPrefs] = await Promise.all([
        loadSplashQuotes(),
        loadSeenSplashQuoteKeys(),
        loadSplashPrefs()
      ]);
      const count = countCollected(allQuotes, keys);
      setQuotes(allQuotes);
      setSeenKeys(keys);
      setSeen(count);
      setTotal(allQuotes.length);
      setPrefs(nextPrefs);
      setUnlocked(isSplashCustomizeUnlocked(count, allQuotes.length));
      setReady(true);
      if (user?.id) {
        const options = await loadRankingSplashOptions(user.id, allQuotes);
        setRankingOptions(options);
        if (nextPrefs.rankingsStartup) {
          void prepareRankingSplashCard(user.id, allQuotes, nextPrefs.rankingSplashQuoteKeys);
        }
      }
    })();
  }, [user?.id]);

  if (!ready || !prefs) {
    return null;
  }

  const currentPrefs = prefs;
  const allFound = total > 0 && seen >= total;
  const trimmedSearch = searchQuery.trim().toLowerCase();
  const searchResults = trimmedSearch
    ? quotes.filter((quote) => quoteMatchesQuery(quote, trimmedSearch)).slice(0, SEARCH_RESULT_LIMIT)
    : [];

  const searchBlock = (
    <View style={styles.searchBlock}>
      <SearchField
        compact
        placeholder="Search a line"
        value={searchQuery}
        onChangeText={setSearchQuery}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      {trimmedSearch ? (
        searchResults.length === 0 ? (
          <Text style={styles.rowHint}>No lines match.</Text>
        ) : (
          <>
            <Text style={styles.rowHint}>Hold a line to play it.</Text>
            {searchResults.map((quote) => (
              <Pressable
                key={splashQuoteKey(quote)}
                delayLongPress={420}
                onLongPress={() => onPlayQuote?.(quote)}
                style={styles.quotePick}
              >
                <SplashQuoteBody
                  compact
                  quote={quote}
                  quoteMarks="curly"
                  quoteStyle={styles.quotePickText}
                  speakerStyle={styles.quotePickSpeaker}
                  translationStyle={styles.quotePickTranslation}
                />
                <Text style={styles.quotePickSource}>— {quote.source}</Text>
              </Pressable>
            ))}
          </>
        )
      ) : (
        <Text style={styles.rowHint}>Search, then hold a line to play that splash.</Text>
      )}
    </View>
  );

  async function patchPrefs(patch: Partial<SplashPrefs>) {
    const next = await updateSplashPrefs(patch);
    setPrefs(next);
    return next;
  }

  async function toggleRankingQuote(key: string) {
    const allKeys = rankingOptions.map((option) => option.key);
    const current = currentPrefs.rankingSplashQuoteKeys.length === 0 ? allKeys : currentPrefs.rankingSplashQuoteKeys;
    let next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key];
    if (next.length === 0) {
      return;
    }
    if (next.length === allKeys.length && allKeys.every((item) => next.includes(item))) {
      next = [];
    }
    const saved = await patchPrefs({ rankingSplashQuoteKeys: next });
    if (user?.id) {
      void prepareRankingSplashCard(user.id, quotes, saved.rankingSplashQuoteKeys);
    }
  }

  const openersList = prefs.rankingsStartup ? (
    <View style={styles.favoritesBlock}>
      <Text style={styles.subLabel}>Openers</Text>
      {rankingOptions.length === 0 ? (
        <Text style={styles.rowHint}>Rank a title that has a line, then those stills can open the app.</Text>
      ) : (
        rankingOptions.map((option) => {
          const selected =
            prefs.rankingSplashQuoteKeys.length === 0 || prefs.rankingSplashQuoteKeys.includes(option.key);
          const yearLabel = option.title.year !== "Unknown" ? ` (${option.title.year})` : "";
          return (
            <Pressable
              key={option.key}
              onPress={() => void toggleRankingQuote(option.key)}
              style={[styles.quotePick, selected && styles.quotePickSelected]}
            >
              <SplashQuoteBody
                compact
                quote={option.quote}
                quoteMarks="curly"
                quoteStyle={[styles.quotePickText, selected && styles.quotePickTextSelected]}
                speakerStyle={[styles.quotePickSpeaker, selected && styles.quotePickTextSelected]}
                translationStyle={[styles.quotePickTranslation, selected && styles.quotePickTextSelected]}
              />
              <Text style={[styles.quotePickSource, selected && styles.quotePickTextSelected]}>
                {option.title.title}
                {yearLabel}
              </Text>
            </Pressable>
          );
        })
      )}
    </View>
  ) : null;

  const playButton = onPlaySplash ? (
    <Pressable onPress={onPlaySplash} style={styles.playButton}>
      <Text style={styles.playButtonText}>Play splash</Text>
    </Pressable>
  ) : null;

  const rankingsToggle = (
    <View style={styles.toggleRow}>
      <View style={styles.toggleCopy}>
        <Text style={styles.modeLabel}>From your Top 10s</Text>
        <Text style={styles.modeHint}>
          {unlocked
            ? "If a ranked title has a line, open on that still. Otherwise the greeting below."
            : "If a ranked title has a line, open on that still."}
        </Text>
      </View>
      <Switch
        value={prefs.rankingsStartup}
        onValueChange={(value) => {
          void patchPrefs({ rankingsStartup: value });
          if (value && user?.id) {
            void hydrateRankingSplashIndex(user.id).then(async () => {
              const options = await loadRankingSplashOptions(user.id, quotes);
              setRankingOptions(options);
              void prepareRankingSplashCard(user.id, quotes, prefs.rankingSplashQuoteKeys);
            });
          }
        }}
        trackColor={{ false: colors.border, true: colors.accent }}
        thumbColor={colors.text}
      />
    </View>
  );

  const newLinesNote =
    !allFound && (prefs.rankingsStartup || prefs.mode !== "random") ? (
      <Text style={styles.rowHint}>About one open in three is still a new line, until you have them all.</Text>
    ) : null;

  if (!unlocked) {
    return (
      <View style={styles.section}>
        {hideHeading ? null : <Text style={styles.kicker}>Splash</Text>}
        {searchBlock}
        {rankingsToggle}
        {openersList}
        {playButton}
        {newLinesNote}
        <Text style={styles.rowHint}>
          Collect 100 quotes to choose how the greeting is picked. {seen}/{total}.
        </Text>
      </View>
    );
  }

  const unlockedQuotes = quotes.filter((quote) => seenKeys.includes(splashQuoteKey(quote)));
  const menuMode =
    prefs.mode === "random_unlocked"
      ? "random"
      : prefs.mode === "favorites_collection"
        ? "favorite"
        : prefs.mode;

  return (
    <View style={styles.section}>
      {hideHeading ? null : <Text style={styles.kicker}>Splash</Text>}
      {searchBlock}
      <Text style={styles.quote}>
        {allFound ? "Which line greets you." : "You've collected enough to choose the greeting."}
      </Text>

      {rankingsToggle}

      {openersList}

      {playButton}

      {newLinesNote}

      <View style={styles.modeList}>
        {MODE_OPTIONS.map((option) => {
          const selected = menuMode === option.mode;
          return (
            <Pressable
              key={option.mode}
              onPress={() => void patchPrefs({ mode: option.mode })}
              style={[styles.modeRow, selected && styles.modeRowSelected]}
            >
              <Text style={[styles.modeLabel, selected && styles.modeLabelSelected]}>{option.label}</Text>
              <Text style={[styles.modeHint, selected && styles.modeHintSelected]}>{option.hint}</Text>
            </Pressable>
          );
        })}
      </View>

      {menuMode === "favorite" ? (
        <View style={styles.favoritesBlock}>
          <Text style={styles.subLabel}>The line</Text>
          {unlockedQuotes.slice(0, 40).map((quote) => {
            const key = splashQuoteKey(quote);
            const selected = (prefs.favoriteKey ?? prefs.favoriteKeys[0]) === key;

            return (
              <Pressable
                key={key}
                onPress={() => void patchPrefs({ favoriteKey: key })}
                style={[styles.quotePick, selected && styles.quotePickSelected]}
              >
                <SplashQuoteBody
                  compact
                  quote={quote}
                  quoteMarks="curly"
                  quoteStyle={[styles.quotePickText, selected && styles.quotePickTextSelected]}
                  speakerStyle={[styles.quotePickSpeaker, selected && styles.quotePickTextSelected]}
                  translationStyle={[styles.quotePickTranslation, selected && styles.quotePickTextSelected]}
                />
                <Text style={[styles.quotePickSource, selected && styles.quotePickTextSelected]}>— {quote.source}</Text>
              </Pressable>
            );
          })}
          {unlockedQuotes.length > 40 ? (
            <Text style={styles.rowHint}>Showing the first 40 found lines.</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    section: {
      gap: spacing.sm
    },
    searchBlock: {
      gap: spacing.sm
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    quote: {
      ...type.quote,
      color: colors.text,
      fontSize: 16,
      lineHeight: 22
    },
    rowHint: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12,
      lineHeight: 16
    },
    modeList: {
      gap: spacing.xs
    },
    modeRow: {
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      gap: 2,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    modeRowSelected: {
      backgroundColor: colors.text,
      borderColor: colors.text
    },
    modeLabel: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 14
    },
    modeLabelSelected: {
      color: colors.background
    },
    modeHint: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    modeHintSelected: {
      color: colors.background
    },
    toggleRow: {
      alignItems: "center",
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    toggleCopy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    playButton: {
      alignItems: "center",
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    playButtonText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 14
    },
    favoritesBlock: {
      gap: spacing.xs
    },
    subLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: "uppercase"
    },
    quotePick: {
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      gap: 4,
      padding: spacing.sm
    },
    quotePickSelected: {
      backgroundColor: colors.text,
      borderColor: colors.text
    },
    quotePickSpeaker: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 0.3
    },
    quotePickText: {
      ...type.quote,
      color: colors.text,
      fontSize: 14,
      lineHeight: 20
    },
    quotePickTranslation: {
      ...type.quote,
      color: colors.muted,
      fontSize: 11,
      lineHeight: 15
    },
    quotePickSource: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11
    },
    quotePickTextSelected: {
      color: colors.background
    }
  });
}
