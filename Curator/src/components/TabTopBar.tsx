import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";

type TabTopBarProps = {
  title?: string;
  center?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
};

export function TabTopBar({ title, center, left, right }: TabTopBarProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={[styles.topBar, { paddingTop: insets.top + spacing.xs }]}>
      <View style={styles.side}>{left ?? null}</View>
      {center ? (
        <View style={styles.center}>{center}</View>
      ) : title ? (
        <Text
          style={styles.title}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
        >
          {title}
        </Text>
      ) : (
        <View style={styles.title} />
      )}
      <View style={styles.side}>{right ?? null}</View>
    </View>
  );
}

export function TabTopBarSide({
  icon,
  onPress,
  size = 22,
  accessibilityLabel
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  size?: number;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      hitSlop={8}
      onPress={onPress}
      style={styles.sideButton}
    >
      <Ionicons name={icon} size={size} color={colors.text} />
    </Pressable>
  );
}

/** Top bar for pushed screens: back chevron (falls back to Home when opened directly), centered title. */
export function BackTopBar({ title, right }: { title: string; right?: ReactNode }) {
  const router = useRouter();

  return (
    <View style={styles.backBar}>
      <TabTopBar
        title={title}
        left={
          <TabTopBarSide
            icon="chevron-back"
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))}
          />
        }
        right={right}
      />
    </View>
  );
}

export function TabTopBarSpacer() {
  return <View style={styles.sideButton} />;
}

const styles = StyleSheet.create({
  backBar: {
    paddingHorizontal: spacing.sm
  },
  sideButton: {
    alignItems: "center",
    height: 32,
    justifyContent: "center",
    width: 32
  }
});

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    topBar: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: spacing.xs
    },
    side: {
      alignItems: "center",
      height: 32,
      justifyContent: "center",
      width: 32
    },
    center: {
      alignItems: "center",
      flex: 1,
      justifyContent: "center",
      minWidth: 0
    },
    title: {
      ...type.display,
      color: colors.text,
      flex: 1,
      fontSize: 18,
      minWidth: 0,
      textAlign: "center"
    }
  });
}
