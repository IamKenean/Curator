import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useMemo, useRef, useState, type ComponentRef } from "react";
import { PanResponder, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Text } from "./AppText";
import { formatStarRating, ratingFromTouchX, starLabel } from "../lib/ratings";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { fonts, spacing } from "../theme";

type StarRatingPickerProps = {
  value: number;
  onChange: (value: number) => void;
  isFavorite?: boolean;
  onFavoriteChange?: (value: boolean) => void;
  showFavorite?: boolean;
  showClear?: boolean;
  compact?: boolean;
  sendStyle?: boolean;
  dense?: boolean;
  emptyLabel?: string;
  starEmptyColor?: string;
  onInteractionChange?: (active: boolean) => void;
};

const STAR_COUNT = 5;
const STAR_SIZE = 36;
const TRACK_SLOT_HEIGHT = STAR_SIZE + spacing.sm * 2;

function iconForStar(starIndex: number, value: number): keyof typeof Ionicons.glyphMap {
  const full = starIndex + 1;
  const half = starIndex + 0.5;

  if (value >= full) {
    return "star";
  }

  if (value >= half) {
    return "star-half";
  }

  return "star-outline";
}

export function StarRatingPicker({
  value,
  onChange,
  isFavorite = false,
  onFavoriteChange,
  showFavorite = true,
  showClear = true,
  compact = false,
  sendStyle = false,
  dense = false,
  emptyLabel = "Not sure",
  starEmptyColor,
  onInteractionChange
}: StarRatingPickerProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const resolvedStarEmptyColor = starEmptyColor ?? colors.border;
  const [hoverValue, setHoverValue] = useState(0);
  const lastHapticValue = useRef(0);
  const trackRef = useRef<ComponentRef<typeof View>>(null);
  const originX = useRef(0);
  const widthRef = useRef(0);
  const onChangeRef = useRef(onChange);
  const onInteractionRef = useRef(onInteractionChange);
  onChangeRef.current = onChange;
  onInteractionRef.current = onInteractionChange;

  const activeValue = hoverValue || value;

  function setInteraction(active: boolean) {
    onInteractionRef.current?.(active);
  }

  function resetDrag() {
    setHoverValue(0);
    lastHapticValue.current = 0;
    setInteraction(false);
  }

  function ratingAtPageX(pageX: number) {
    return ratingFromTouchX(pageX - originX.current, widthRef.current);
  }

  function triggerHaptic() {
    if (Platform.OS === "web") {
      return;
    }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  function previewRating(pageX: number) {
    const next = ratingAtPageX(pageX);
    setHoverValue(next);

    if (next !== lastHapticValue.current) {
      lastHapticValue.current = next;
      if (next > 0) {
        triggerHaptic();
      }
    }
  }

  function rememberTrackFrame() {
    trackRef.current?.measureInWindow((x, _y, width) => {
      originX.current = x;
      widthRef.current = width;
    });
  }

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          setInteraction(true);
          rememberTrackFrame();
          previewRating(event.nativeEvent.pageX);
        },
        onPanResponderMove: (event) => {
          previewRating(event.nativeEvent.pageX);
        },
        onPanResponderRelease: (event) => {
          const next = ratingAtPageX(event.nativeEvent.pageX);
          onChangeRef.current(next);
          triggerHaptic();
          resetDrag();
        },
        onPanResponderTerminate: resetDrag
      }),
    []
  );

  function handleLayout(event: LayoutChangeEvent) {
    widthRef.current = event.nativeEvent.layout.width;
    rememberTrackFrame();
  }

  const compactStars = sendStyle || dense;
  const starSize = dense ? 18 : sendStyle ? 24 : STAR_SIZE;

  return (
    <View style={[styles.wrap, compactStars && styles.wrapSend, dense && styles.wrapDense]}>
      {!compact && !compactStars ? <Text style={styles.label}>Your rating</Text> : null}

      {!compactStars ? (
        <View style={[styles.display, compact && styles.displayCompact]}>
          <Text style={[styles.number, compact && styles.numberCompact]}>{formatStarRating(activeValue || value)}</Text>
          {(activeValue || value) > 0 ? <Text style={styles.caption}>{starLabel(activeValue || value)}</Text> : null}
        </View>
      ) : null}

      <View style={[styles.trackSlot, compactStars && styles.trackSlotSend, dense && styles.trackSlotDense]}>
        <View
          ref={trackRef}
          collapsable={false}
          onLayout={handleLayout}
          style={[styles.track, compactStars && styles.trackSend, dense && styles.trackDense]}
          {...panResponder.panHandlers}
        >
          {Array.from({ length: STAR_COUNT }, (_, index) => {
            const icon = iconForStar(index, activeValue);
            const filled = activeValue >= index + 0.5;

            return (
              <View key={index} style={[styles.starButton, sendStyle && styles.starButtonSend, dense && styles.starButtonDense]}>
                <Ionicons
                  name={icon}
                  size={starSize}
                  color={filled ? colors.star : resolvedStarEmptyColor}
                />
              </View>
            );
          })}
        </View>
      </View>

      {compactStars ? (
        <Text style={[styles.sendLabel, dense && styles.sendLabelDense]}>
          {(activeValue || value) > 0 ? starLabel(activeValue || value) : emptyLabel}
        </Text>
      ) : null}

      {!compactStars && (showClear || (showFavorite && onFavoriteChange)) && (
        <View style={styles.footer}>
          {showClear ? (
            <Pressable disabled={!value} onPress={() => onChange(0)} style={[styles.clearBtn, !value && styles.clearBtnDisabled]}>
              <Text style={styles.clearText}>Clear</Text>
            </Pressable>
          ) : null}
          {showFavorite && onFavoriteChange ? (
            <Pressable onPress={() => onFavoriteChange(!isFavorite)} style={[styles.heartBtn, isFavorite && styles.heartBtnActive]}>
              <Text style={[styles.heart, isFavorite && styles.heartActive]}>{isFavorite ? "♥" : "♡"}</Text>
              <Text style={styles.heartLabel}>{isFavorite ? "Loved it" : "Add heart"}</Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    wrap: {
      alignItems: "center",
      gap: spacing.md
    },
    wrapSend: {
      gap: spacing.xs
    },
    wrapDense: {
      alignItems: "stretch",
      gap: 2,
      width: "100%"
    },
    label: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    display: {
      alignItems: "center",
      gap: 4,
      minHeight: 52
    },
    displayCompact: {
      minHeight: 40
    },
    number: {
      color: colors.text,
      fontSize: 42,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 44
    },
    numberCompact: {
      fontSize: 32,
      lineHeight: 34
    },
    caption: {
      color: colors.muted,
      fontSize: 13,
      fontStyle: "italic"
    },
    trackSlot: {
      alignItems: "center",
      justifyContent: "center",
      minHeight: TRACK_SLOT_HEIGHT,
      width: "100%"
    },
    trackSlotSend: {
      minHeight: 28
    },
    trackSlotDense: {
      minHeight: 22
    },
    sendLabel: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    sendLabelDense: {
      fontSize: 10,
      textAlign: "center"
    },
    track: {
      flexDirection: "row",
      gap: 8,
      paddingVertical: spacing.sm
    },
    trackSend: {
      gap: 4,
      paddingVertical: spacing.xs
    },
    trackDense: {
      gap: 2,
      justifyContent: "space-between",
      paddingVertical: 0,
      width: "100%"
    },
    starButton: {
      alignItems: "center",
      height: STAR_SIZE,
      justifyContent: "center",
      width: STAR_SIZE
    },
    starButtonSend: {
      height: 28,
      width: 28
    },
    starButtonDense: {
      height: 22,
      width: 22
    },
    footer: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md,
      justifyContent: "center"
    },
    clearBtn: {
      borderColor: colors.border,
      borderRadius: 20,
      borderWidth: 1,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm
    },
    clearBtnDisabled: {
      opacity: 0.35
    },
    clearText: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    heartBtn: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: 20,
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm
    },
    heartBtnActive: {
      borderColor: colors.accent
    },
    heart: {
      color: colors.muted,
      fontSize: 18
    },
    heartActive: {
      color: colors.accent
    },
    heartLabel: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    }
  });
}
