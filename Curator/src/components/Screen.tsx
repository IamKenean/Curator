import { useEffect, useMemo, useRef, type ReactNode, type ComponentRef } from "react";
import { Platform, ScrollView, StyleSheet, View, type ScrollViewProps, type StyleProp, type ViewStyle } from "react-native";
import { Text } from "./AppText";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { useTheme } from "../providers/ThemeProvider";
import { spacing, type } from "../theme";

type ScreenProps = {
  title?: string;
  header?: ReactNode;
  headerStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
  scroll?: boolean;
  scrollEnabled?: boolean;
  stickyHeaderIndices?: ScrollViewProps["stickyHeaderIndices"];
  edges?: Edge[];
  contentContainerStyle?: StyleProp<ViewStyle>;
  fill?: boolean;
  onScroll?: ScrollViewProps["onScroll"];
  scrollEventThrottle?: number;
};

export function Screen({
  title,
  header,
  headerStyle,
  children,
  scroll = true,
  scrollEnabled = true,
  stickyHeaderIndices,
  edges,
  contentContainerStyle,
  fill = false,
  onScroll,
  scrollEventThrottle
}: ScreenProps) {
  const { colors } = useTheme();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    if (Platform.OS === "web") {
      return;
    }

    scrollRef.current?.setNativeProps({ scrollEnabled });
  }, [scrollEnabled]);

  const chrome = header ? <View style={[styles.header, headerStyle]}>{header}</View> : null;

  if (scroll) {
    return (
      <SafeAreaView edges={edges} style={styles.safe}>
        {chrome}
        <ScrollView
          ref={scrollRef}
          scrollEnabled={scrollEnabled}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="on-drag"
          nestedScrollEnabled
          onScroll={onScroll}
          scrollEventThrottle={scrollEventThrottle}
          contentContainerStyle={[styles.scrollContent, fill && styles.fillContent, contentContainerStyle]}
          stickyHeaderIndices={stickyHeaderIndices}
        >
          {title ? <Text style={styles.title}>{title}</Text> : null}
          {children}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={edges} style={styles.safe}>
      {chrome}
      <View style={[styles.content, fill && styles.fillContent, contentContainerStyle]}>
        {title ? <Text style={styles.title}>{title}</Text> : null}
        {children}
      </View>
    </SafeAreaView>
  );
}

function createStyles(colors: ReturnType<typeof useTheme>["colors"]) {
  return StyleSheet.create({
    safe: {
      backgroundColor: colors.background,
      flex: 1
    },
    header: {
      gap: spacing.md
    },
    scrollContent: {
      gap: spacing.xl,
      padding: spacing.lg,
      paddingBottom: spacing.xl * 3
    },
    fillContent: {
      flexGrow: 1
    },
    content: {
      flex: 1,
      gap: spacing.lg,
      padding: spacing.lg
    },
    title: {
      ...type.display,
      color: colors.text,
      fontSize: 32,
      letterSpacing: -0.4
    }
  });
}
