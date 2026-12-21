import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useTheme } from "../providers/ThemeProvider";
import { spacing } from "../theme";

type FeedSkeletonProps = {
  sections?: number;
  cards?: number;
};

type GridSkeletonProps = {
  count?: number;
  columns?: number;
};

/**
 * First-load placeholder. A quiet spinner, not grey poster shapes: those read as
 * broken content on a dark screen. The props stay so callers don't change.
 */
function QuietLoader() {
  const { colors } = useTheme();
  return (
    <View accessibilityLabel="Loading" style={styles.wrap}>
      <ActivityIndicator color={colors.muted} />
    </View>
  );
}

export function FeedSkeleton(_props: FeedSkeletonProps) {
  return <QuietLoader />;
}

export function GridSkeleton(_props: GridSkeletonProps) {
  return <QuietLoader />;
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    paddingVertical: spacing.xl * 2
  }
});
