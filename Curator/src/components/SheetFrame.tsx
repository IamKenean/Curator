import { useMemo, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";

type SheetFrameProps = {
  visible: boolean;
  kicker: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
};

/** Bottom sheet in the theater style: kicker, display title, Close, then content. */
export function SheetFrame({ visible, kicker, title, onClose, children }: SheetFrameProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
        <Pressable accessibilityLabel="Close" style={styles.scrim} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.kicker}>{kicker}</Text>
              <Text numberOfLines={2} style={styles.title}>
                {title}
              </Text>
            </View>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={onClose}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: "flex-end"
    },
    scrim: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.62)"
    },
    sheet: {
      backgroundColor: colors.background,
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      gap: spacing.md,
      maxHeight: "82%",
      paddingBottom: spacing.xl,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md
    },
    header: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: spacing.md,
      justifyContent: "space-between"
    },
    headerCopy: {
      flex: 1,
      gap: 4,
      minWidth: 0
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    title: {
      ...type.display,
      color: colors.text,
      fontSize: 22,
      lineHeight: 26
    },
    close: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13
    }
  });
}
