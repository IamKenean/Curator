import { type ReactNode, useMemo } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";
import { Text } from "./AppText";

type TheaterAuthFrameProps = {
  children: ReactNode;
};

export function TheaterAuthFrame({ children }: TheaterAuthFrameProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={[styles.root, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.md }]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.keyboard}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.wordmark}>Curator</Text>
          <View style={styles.form}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export function TheaterAuthLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable hitSlop={8} onPress={onPress}>
      <Text style={{ color: colors.muted, fontSize: 14, textAlign: "center" }}>{label}</Text>
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    root: {
      backgroundColor: colors.background,
      flex: 1
    },
    keyboard: {
      flex: 1
    },
    scroll: {
      flexGrow: 1,
      gap: spacing.xl,
      justifyContent: "center",
      paddingHorizontal: spacing.lg
    },
    wordmark: {
      ...type.display,
      color: colors.text,
      fontSize: 13,
      letterSpacing: 4,
      textAlign: "center",
      textTransform: "uppercase"
    },
    form: {
      gap: spacing.md
    }
  });
}
