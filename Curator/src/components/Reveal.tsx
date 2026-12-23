import { useEffect, type ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

/**
 * Fades content up into place when it first arrives. `index` staggers sections down the page.
 * A plain style, not `entering`: on web that one leaves the view position: absolute.
 */
export function Reveal({
  index = 0,
  style,
  children
}: {
  index?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const shown = useSharedValue(0);
  const delay = Math.min(index, 6) * 70;

  useEffect(() => {
    shown.set(withDelay(delay, withTiming(1, { duration: 360 })));
  }, [delay, shown]);

  const fade = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: (1 - shown.get()) * 12 }]
  }));

  return <Animated.View style={[style, fade]}>{children}</Animated.View>;
}
