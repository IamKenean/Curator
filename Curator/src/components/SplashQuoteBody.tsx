import { StyleSheet, View, type StyleProp, type TextStyle } from "react-native";
import { Text } from "./AppText";
import { parseDialogueBeats, type SplashQuote } from "../lib/splashQuotes";
import { spacing } from "../theme";

type SplashQuoteBodyProps = {
  quote: SplashQuote;
  quoteStyle: StyleProp<TextStyle>;
  translationStyle: StyleProp<TextStyle>;
  speakerStyle: StyleProp<TextStyle>;
  quoteMarks?: "straight" | "curly" | "none";
  compact?: boolean;
};

function wrapPlain(text: string, marks: "straight" | "curly" | "none") {
  if (marks === "none") {
    return text;
  }
  return marks === "curly" ? `“${text}”` : `"${text}"`;
}

function DialogueStack({
  beats,
  lineStyle,
  speakerStyle,
  compact,
  lineLimit
}: {
  beats: { speaker: string; line: string }[];
  lineStyle: StyleProp<TextStyle>;
  speakerStyle: StyleProp<TextStyle>;
  compact?: boolean;
  lineLimit?: number;
}) {
  return (
    <View style={compact ? styles.stackCompact : styles.stack}>
      {beats.map((beat, index) => (
        <View key={`${beat.speaker}-${index}`} style={styles.beat}>
          <Text style={speakerStyle}>{beat.speaker}</Text>
          <Text numberOfLines={lineLimit} style={lineStyle}>
            {beat.line}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function SplashQuoteBody({
  quote,
  quoteStyle,
  translationStyle,
  speakerStyle,
  quoteMarks = "straight",
  compact = false
}: SplashQuoteBodyProps) {
  const beats = parseDialogueBeats(quote.quote);
  const translationBeats = quote.translation?.trim() ? parseDialogueBeats(quote.translation) : null;
  const lineLimit = compact ? 2 : undefined;

  return (
    <View style={compact ? styles.bodyCompact : styles.body}>
      {beats ? (
        <DialogueStack
          beats={beats}
          compact={compact}
          lineLimit={lineLimit}
          lineStyle={quoteStyle}
          speakerStyle={speakerStyle}
        />
      ) : (
        <Text numberOfLines={lineLimit} style={quoteStyle}>
          {wrapPlain(quote.quote, quoteMarks)}
        </Text>
      )}
      {translationBeats ? (
        <DialogueStack
          beats={translationBeats}
          compact={compact}
          lineLimit={lineLimit}
          lineStyle={translationStyle}
          speakerStyle={speakerStyle}
        />
      ) : quote.translation?.trim() ? (
        <Text numberOfLines={lineLimit} style={translationStyle}>
          {quote.translation.trim()}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: spacing.md
  },
  bodyCompact: {
    gap: 6
  },
  stack: {
    gap: spacing.md
  },
  stackCompact: {
    gap: spacing.sm
  },
  beat: {
    gap: 2
  }
});
