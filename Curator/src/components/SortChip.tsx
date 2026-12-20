import type { ReactNode } from "react";
import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";

type SortChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

export function SortChip({ label, selected, onPress }: SortChipProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={{ top: 4, bottom: 4 }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function SortChipRow({ children }: { children: ReactNode }) {
  return (
    <View style={rowStyles.rowWrap}>
      <ScrollView
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        style={rowStyles.scroll}
        contentContainerStyle={rowStyles.scrollContent}
      >
        {children}
      </ScrollView>
    </View>
  );
}

/** Filters read like the quiet sub-tabs: muted text, the active one underlined in the accent. */
function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    chip: {
      alignSelf: "flex-start",
      borderBottomColor: "transparent",
      borderBottomWidth: 2,
      flexShrink: 0,
      paddingBottom: 6,
      paddingTop: spacing.xs
    },
    chipSelected: {
      borderBottomColor: colors.accent
    },
    chipText: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 13
    },
    chipTextSelected: {
      color: colors.text
    }
  });
}

const rowStyles = StyleSheet.create({
  rowWrap: {
    flexGrow: 0,
    flexShrink: 0
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 0
  },
  scrollContent: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.lg,
    paddingRight: spacing.sm
  }
});
