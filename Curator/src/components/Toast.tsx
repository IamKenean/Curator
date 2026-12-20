import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Platform, Pressable, StyleSheet, View } from "react-native";
import { FullWindowOverlay } from "react-native-screens";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./AppText";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { type } from "../theme";

/**
 * In-app notice that replaces iOS's grey Alert bubble for messages without buttons.
 * Questions with buttons (delete, block, remove) stay on Alert.alert.
 */
type ToastTone = "info" | "error";
type ToastMessage = { id: number; title: string; message?: string; tone: ToastTone };

let nextId = 1;
let listener: ((toast: ToastMessage) => void) | null = null;

function emit(title: string, message: string | undefined, tone: ToastTone) {
  listener?.({ id: nextId++, title, message, tone });
}

/** Confirmations and hints: "Sent", "Saved to watchlist", "Pick a title". */
export function showToast(title: string, message?: string) {
  emit(title, message, "info");
}

/** Failures: "Could not send recommendation". */
export function showError(title: string, message?: string) {
  emit(title, message, "error");
}

function visibleMs(toast: ToastMessage) {
  const length = toast.title.length + (toast.message?.length ?? 0);
  return Math.min(7000, 2600 + length * 35);
}

/** Mount once at the app root. */
export function ToastHost() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    listener = (next) => setToast(next);
    return () => {
      listener = null;
    };
  }, []);

  useEffect(() => {
    if (!toast) {
      return;
    }
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    hideTimer.current = setTimeout(() => dismiss(), visibleMs(toast));
    return () => {
      if (hideTimer.current) {
        clearTimeout(hideTimer.current);
      }
    };
    // dismiss only reads refs and setState.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast]);

  function dismiss() {
    Animated.timing(progress, { toValue: 0, duration: 160, useNativeDriver: true }).start(({ finished }) => {
      if (finished) {
        setToast(null);
      }
    });
  }

  if (!toast) {
    return null;
  }

  const card = (
    <View pointerEvents="box-none" style={[styles.layer, { paddingTop: insets.top + 8 }]}>
      <Animated.View
        style={{
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }]
        }}
      >
        <Pressable
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          accessibilityHint="Tap to dismiss"
          onPress={dismiss}
          style={styles.card}
        >
          <Ionicons
            name={toast.tone === "error" ? "alert-circle-outline" : "checkmark-circle-outline"}
            size={18}
            color={toast.tone === "error" ? colors.accent : colors.muted}
            style={styles.icon}
          />
          <View style={styles.copy}>
            <Text style={styles.title}>{toast.title}</Text>
            {toast.message ? <Text style={styles.message}>{toast.message}</Text> : null}
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );

  // On iOS, RN modals sit above the app; FullWindowOverlay keeps the notice above them too.
  return Platform.OS === "ios" ? <FullWindowOverlay>{card}</FullWindowOverlay> : card;
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    layer: {
      left: 0,
      paddingHorizontal: 12,
      position: "absolute",
      right: 0,
      top: 0,
      zIndex: 1000
    },
    card: {
      alignItems: "flex-start",
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderLeftColor: colors.accent,
      borderLeftWidth: 2,
      borderRadius: 2,
      borderWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 12,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35,
      shadowRadius: 14
    },
    icon: {
      marginTop: 1
    },
    copy: {
      flex: 1,
      gap: 2
    },
    title: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 14,
      lineHeight: 19
    },
    message: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    }
  });
}
