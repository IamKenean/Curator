import { useEffect, useMemo, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  StyleSheet,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle
} from "react-native";
import { Text } from "./AppText";
import { parseDialogueBeats, type SplashQuote } from "../lib/splashQuotes";

type Frame = { speaker?: string; text: string; translated?: boolean };

/**
 * Original and translation fade back and forth; dialogue fades through each speaker in turn
 * (with that speaker's translation after their line, when there is one).
 */
export function quoteFrames(quote: SplashQuote): Frame[] {
  const translation = quote.translation?.trim();
  const beats = parseDialogueBeats(quote.quote);
  if (beats) {
    const translatedBeats = translation ? parseDialogueBeats(translation) : null;
    return beats.flatMap((beat, index) => {
      const translated = translatedBeats?.[index];
      return [
        { speaker: beat.speaker, text: beat.line },
        ...(translated ? [{ speaker: translated.speaker, text: translated.line, translated: true }] : [])
      ];
    });
  }
  return [{ text: quote.quote }, ...(translation ? [{ text: translation, translated: true }] : [])];
}

const HOLD_MS = 3400;
const FADE_MS = 360;

type FadingQuoteProps = {
  quote: SplashQuote;
  quoteStyle: StyleProp<TextStyle>;
  translationStyle: StyleProp<TextStyle>;
  speakerStyle: StyleProp<TextStyle>;
  /** Colour of the small step marks under a line that has more than one frame. */
  markColor: string;
  markActiveColor: string;
  numberOfLines?: number;
  style?: StyleProp<ViewStyle>;
};

export function FadingQuote({
  quote,
  quoteStyle,
  translationStyle,
  speakerStyle,
  markColor,
  markActiveColor,
  numberOfLines,
  style
}: FadingQuoteProps) {
  const frames = useMemo(() => quoteFrames(quote), [quote]);
  const [index, setIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [opacity] = useState(() => new Animated.Value(1));
  const moving = frames.length > 1 && !reduceMotion;

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) {
        setReduceMotion(value);
      }
    });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!moving) {
      return;
    }
    const timer = setInterval(() => {
      Animated.timing(opacity, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start(({ finished }) => {
        if (!finished) {
          return;
        }
        setIndex((current) => (current + 1) % frames.length);
        Animated.timing(opacity, { toValue: 1, duration: FADE_MS, useNativeDriver: true }).start();
      });
    }, HOLD_MS + FADE_MS * 2);
    return () => {
      clearInterval(timer);
      opacity.stopAnimation();
      opacity.setValue(1);
    };
  }, [frames.length, moving, opacity]);

  const label = frames
    .map((frame) => `${frame.speaker ? `${frame.speaker}: ` : ""}${frame.text}`)
    .join(". ");

  function renderFrame(frame: Frame) {
    const text = frame.speaker ? frame.text : `“${frame.text}”`;
    return (
      <>
        {frame.speaker ? <Text style={speakerStyle}>{frame.speaker}</Text> : null}
        <Text numberOfLines={numberOfLines} style={frame.translated ? translationStyle : quoteStyle}>
          {text}
        </Text>
      </>
    );
  }

  if (!moving) {
    // Reduce Motion (or nothing to cycle): every frame, stacked.
    return (
      <View accessible accessibilityLabel={label} style={[styles.stack, style]}>
        {frames.map((frame, frameIndex) => (
          <View key={frameIndex} style={styles.frame}>
            {renderFrame(frame)}
          </View>
        ))}
      </View>
    );
  }

  // The longest frame sits invisibly in the layout so the row keeps one height while frames swap.
  const sizer = frames.reduce((longest, frame) =>
    frame.text.length + (frame.speaker?.length ?? 0) > longest.text.length + (longest.speaker?.length ?? 0)
      ? frame
      : longest
  );
  const current = frames[index] ?? frames[0]!;

  return (
    <View accessible accessibilityLabel={label} style={[styles.stack, style]}>
      <View>
        <View pointerEvents="none" style={[styles.frame, styles.sizer]}>
          {renderFrame(sizer)}
        </View>
        <Animated.View style={[styles.frame, styles.live, { opacity }]}>{renderFrame(current)}</Animated.View>
      </View>
      <View style={styles.marks}>
        {frames.map((_, frameIndex) => (
          <View
            key={frameIndex}
            style={[styles.mark, { backgroundColor: frameIndex === index ? markActiveColor : markColor }]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 8
  },
  frame: {
    gap: 2
  },
  sizer: {
    opacity: 0
  },
  live: {
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  marks: {
    flexDirection: "row",
    gap: 4
  },
  mark: {
    height: 2,
    width: 12
  }
});
