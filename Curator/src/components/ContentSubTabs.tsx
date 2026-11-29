import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View, type LayoutChangeEvent, type TextStyle } from "react-native";
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming
} from "react-native-reanimated";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme";
import { spacing, type } from "../theme";

type ContentSubTabsProps<T extends string> = {
  tabs: readonly T[];
  activeTab: T;
  onTabPress: (tab: T) => void;
  tone?: "pill" | "quiet";
  align?: "start" | "center";
};

type TabLayout = {
  width: number;
  x: number;
};

const SWITCH_MS = 200;
const SWITCH_EASING = Easing.inOut(Easing.cubic);

export function ContentSubTabs<T extends string>({
  tabs,
  activeTab,
  onTabPress,
  tone = "pill",
  align = "center"
}: ContentSubTabsProps<T>) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors, tone, align), [align, colors, tone]);
  const quiet = tone === "quiet";
  const [layouts, setLayouts] = useState<Record<string, TabLayout>>({});
  const previousTab = useRef(activeTab);
  const indicatorX = useSharedValue(0);
  const indicatorWidth = useSharedValue(0);
  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
    width: indicatorWidth.value
  }));

  useEffect(() => {
    const layout = layouts[activeTab];
    if (!layout) {
      return;
    }

    const tabChanged = previousTab.current !== activeTab;
    previousTab.current = activeTab;
    const duration = tabChanged ? SWITCH_MS : 0;
    indicatorX.value = withTiming(layout.x, { duration, easing: SWITCH_EASING });
    indicatorWidth.value = withTiming(layout.width, { duration, easing: SWITCH_EASING });
  }, [activeTab, indicatorWidth, indicatorX, layouts]);

  function handleTabLayout(tab: T, event: LayoutChangeEvent) {
    const { width, x } = event.nativeEvent.layout;
    setLayouts((current) => {
      const previous = current[tab];
      if (previous?.width === width && previous.x === x) {
        return current;
      }

      return { ...current, [tab]: { width, x } };
    });
  }

  return (
    <View style={styles.row}>
      {quiet ? <Animated.View pointerEvents="none" style={[styles.indicator, indicatorStyle]} /> : null}
      {tabs.map((tab) => {
        const selected = activeTab === tab;
        return (
          <Pressable
            key={tab}
            onLayout={(event) => handleTabLayout(tab, event)}
            onPress={() => onTabPress(tab)}
            style={styles.tab}
          >
            <TabLabel
              activeColor={colors.accent}
              inactiveColor={colors.muted}
              label={tab}
              selected={selected}
              textStyle={styles.tabText}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

function TabLabel({
  activeColor,
  inactiveColor,
  label,
  selected,
  textStyle
}: {
  activeColor: string;
  inactiveColor: string;
  label: string;
  selected: boolean;
  textStyle: TextStyle;
}) {
  const progress = useSharedValue(selected ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(selected ? 1 : 0, { duration: SWITCH_MS, easing: SWITCH_EASING });
  }, [progress, selected]);

  const animatedStyle = useAnimatedStyle(() => ({
    color: interpolateColor(progress.value, [0, 1], [inactiveColor, activeColor])
  }));

  return <Animated.Text style={[textStyle, animatedStyle]}>{label}</Animated.Text>;
}

function createStyles(colors: ColorScheme, tone: "pill" | "quiet", align: "start" | "center") {
  const quiet = tone === "quiet";

  return StyleSheet.create({
    row: {
      alignItems: "center",
      alignSelf: quiet ? "stretch" : "center",
      flexDirection: "row",
      gap: quiet ? spacing.md : spacing.sm,
      justifyContent: align === "start" ? "flex-start" : "center",
      padding: quiet ? 0 : 2,
      position: "relative"
    },
    indicator: {
      backgroundColor: colors.accent,
      borderRadius: 1,
      bottom: 0,
      height: 2,
      left: 0,
      position: "absolute"
    },
    tab: {
      paddingBottom: quiet ? 6 : spacing.sm,
      paddingHorizontal: quiet ? 0 : spacing.md,
      paddingTop: quiet ? spacing.xs : spacing.sm,
      zIndex: 1
    },
    tabText: {
      ...type.uiMedium,
      fontSize: quiet ? 13 : 14
    }
  });
}
