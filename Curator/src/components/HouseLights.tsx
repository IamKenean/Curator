import { useEffect, useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useTheme } from "../providers/ThemeProvider";
import { spacing, type } from "../theme";

const LINES = [
  "House lights...",
  "Lights, camera...",
  "Rolling film...",
  "Cue the music...",
  "Curtain rising...",
  "Now showing...",
  "Coming attractions...",
  "Dimming the lights...",
  "Setting the scene...",
  "Warming up the projector...",
  "Loading the reel...",
  "Finding your seat...",
  "Silence, please...",
  "Cue the opening credits...",
  "Fade in...",
  "Take two...",
  "The show is about to begin...",
  "Please silence your phones..."
];

const HOLD_MS = 10_000;

/** Shared by every page, so opening another one doesn't bring a new line. */
let shown = { line: "", at: 0 };

function currentLine() {
  if (Date.now() - shown.at >= HOLD_MS) {
    const pool = LINES.filter((line) => line !== shown.line);
    shown = { line: pool[Math.floor(Math.random() * pool.length)], at: Date.now() };
  }
  return shown.line;
}

/** What a page shows while it loads: one small line, changing only on a long load. */
export function HouseLights({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const [line, setLine] = useState(currentLine);

  useEffect(() => {
    const timer = setInterval(() => setLine(currentLine()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar" style={[styles.wrap, style]}>
      {/* The delay keeps a quick load from flashing a line. */}
      <Animated.Text
        key={line}
        entering={FadeIn.delay(180).duration(420)}
        exiting={FadeOut.duration(180)}
        style={[styles.line, { color: colors.muted }]}
      >
        {line}
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 120,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl
  },
  line: {
    ...type.quote,
    fontSize: 13,
    lineHeight: 18,
    position: "absolute",
    textAlign: "center"
  }
});
