import type { ReactElement, ReactNode } from "react";
import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue
} from "react-native-reanimated";
import { HOME_HIERARCHY_ARCHIVE_WIDTH } from "../lib/homeHierarchyDemoSettings";
import { useHomeHierarchyDemo } from "../providers/HomeHierarchyDemoProvider";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";
import { FEED_CARD_WIDTH } from "./FeedTitleCard";
import { Reveal } from "./Reveal";

const AnimatedScrollView = Animated.createAnimatedComponent(ScrollView);

type HomeSectionTone = "primary" | "archive";

type HomeSectionProps<T> = {
  title: string;
  subtitle?: string;
  count?: number;
  emptyMessage?: string;
  onHeaderPress?: () => void;
  children?: ReactNode;
  data?: T[];
  renderItem?: (item: T) => ReactElement | null;
  keyExtractor?: (item: T, index: number) => string;
  tone?: HomeSectionTone;
  /** Place in the fade-in order down the page. */
  revealIndex?: number;
};

export function HomeSection<T>({
  title,
  subtitle,
  count,
  emptyMessage,
  onHeaderPress,
  children,
  data,
  renderItem,
  keyExtractor,
  tone = "archive",
  revealIndex = 0
}: HomeSectionProps<T>) {
  const { colors } = useTheme();
  const hierarchyDemo = useHomeHierarchyDemo();
  const styles = useMemo(
    () => createStyles(colors, hierarchyDemo, tone),
    [colors, hierarchyDemo, tone]
  );
  const scrollX = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;
    }
  });
  const hasItems = data ? data.length > 0 : Boolean(children);
  const canOpen = Boolean(onHeaderPress && hasItems);
  const cardWidth = hierarchyDemo ? HOME_HIERARCHY_ARCHIVE_WIDTH : FEED_CARD_WIDTH;
  const cardInterval = cardWidth + spacing.sm;
  const showSubtitle = Boolean(subtitle) && !(hierarchyDemo && tone === "archive");

  return (
    <Reveal index={revealIndex} style={styles.section}>
      <Pressable disabled={!canOpen} onPress={onHeaderPress} style={styles.headerPress}>
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>{title}</Text>
              {count ? <Text style={styles.countParen}>({count})</Text> : null}
            </View>
            {showSubtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
          {canOpen ? <Text style={styles.chevron}>›</Text> : null}
        </View>
      </Pressable>

      {!hasItems && emptyMessage ? <Text style={styles.empty}>{emptyMessage}</Text> : null}

      {children}

      {data && renderItem && data.length > 0 ? (
        <AnimatedScrollView
          horizontal
          nestedScrollEnabled
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsHorizontalScrollIndicator={false}
          style={styles.carousel}
          contentContainerStyle={styles.listContent}
        >
          {data.map((item, index) => (
            <CarouselItem
              key={keyExtractor ? keyExtractor(item, index) : `${title}-${index}`}
              index={index}
              lift={!(hierarchyDemo && tone === "archive")}
              interval={cardInterval}
              scrollX={scrollX}
              style={styles.itemWrap}
            >
              {renderItem(item)}
            </CarouselItem>
          ))}
        </AnimatedScrollView>
      ) : null}
    </Reveal>
  );
}

function CarouselItem({
  children,
  index,
  interval,
  lift,
  scrollX,
  style
}: {
  children: ReactNode;
  index: number;
  interval: number;
  lift: boolean;
  scrollX: SharedValue<number>;
  style: object;
}) {
  const animatedStyle = useAnimatedStyle(() => {
    if (!lift) {
      return {};
    }
    const distance = Math.abs(scrollX.value - index * interval);
    const nextLift = interpolate(distance, [0, interval], [-6, 0], Extrapolation.CLAMP);
    const scale = interpolate(distance, [0, interval], [1.04, 1], Extrapolation.CLAMP);

    return {
      transform: [{ translateY: nextLift }, { scale }]
    };
  });

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

function createStyles(colors: ColorScheme, hierarchyDemo: boolean, tone: HomeSectionTone) {
  const primary = hierarchyDemo && tone === "primary";
  const archive = hierarchyDemo && tone === "archive";

  return StyleSheet.create({
    section: {
      gap: spacing.sm,
      marginBottom: primary ? spacing.xl : 0
    },
    headerPress: {
      borderRadius: hierarchyDemo ? 0 : 10
    },
    headerRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md,
      justifyContent: "space-between"
    },
    headerText: {
      flex: 1,
      gap: spacing.xs
    },
    titleRow: {
      alignItems: "baseline",
      flexDirection: "row",
      gap: 8
    },
    title: primary
      ? {
          ...type.uiMedium,
          color: colors.text,
          fontSize: 18,
          letterSpacing: 0.2
        }
      : archive
        ? {
            ...type.uiMedium,
            color: colors.muted,
            fontSize: 14
          }
        : {
            ...type.uiMedium,
            color: colors.text,
            fontSize: 18
          },
    countParen: {
      ...type.ui,
      color: colors.subtle,
      fontSize: primary ? 12 : 11,
      letterSpacing: 0.2
    },
    subtitle: {
      ...type.ui,
      color: colors.muted,
      fontSize: archive ? 11 : 13,
      lineHeight: archive ? 15 : 18
    },
    chevron: {
      color: colors.subtle,
      fontSize: archive ? 20 : 22,
      fontWeight: "300",
      lineHeight: archive ? 20 : 22
    },
    empty: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    listContent: {
      gap: spacing.sm,
      paddingHorizontal: spacing.lg
    },
    carousel: {
      marginHorizontal: -spacing.lg
    },
    itemWrap: {
      flexShrink: 0
    }
  });
}

export { FEED_CARD_WIDTH };
