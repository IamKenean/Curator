import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Modal, Pressable, View, useWindowDimensions } from "react-native";
import { Text } from "../../AppText";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ArenaFilmRef } from "../../../lib/rankingsArenaTypes";
import { useTheme } from "../../../providers/ThemeProvider";
import { posterHeight, spacing } from "../../../theme";
import {
  RANK_LIFT_SCALE,
  RANK_RESET_TIMING,
  RANK_SLOT_COUNT,
  RankSessionFilmPoster,
  RankSessionResults,
  createRankSessionStyles,
  filmKey,
  findSlotIndex,
  type SlotBounds
} from "./rankSessionShared";

const HERO_POSTER_WIDTH = 148;

type BlindRankSessionProps = {
  visible: boolean;
  title: string;
  subtitle?: string;
  films: ArenaFilmRef[];
  onClose: () => void;
  onComplete?: (rankings: { film: ArenaFilmRef; rank_position: number }[]) => void;
};

export function BlindRankSession({
  visible,
  title,
  subtitle,
  films,
  onClose,
  onComplete
}: BlindRankSessionProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createRankSessionStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const playableFilms = useMemo(() => films.slice(0, RANK_SLOT_COUNT), [films]);

  const [slots, setSlots] = useState<(ArenaFilmRef | null)[]>(() => Array(RANK_SLOT_COUNT).fill(null));
  const [queueIndex, setQueueIndex] = useState(0);
  const [phase, setPhase] = useState<"playing" | "complete">("playing");
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);

  const slotsRef = useRef(slots);
  const queueIndexRef = useRef(queueIndex);
  const slotRowRef = useRef<ComponentRef<typeof View>>(null);
  const heroAnchorRef = useRef<ComponentRef<typeof View>>(null);
  const slotRowBounds = useRef<SlotBounds | null>(null);

  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const scale = useSharedValue(1);
  const dragZ = useSharedValue(0);
  const heroRestPageY = useSharedValue(0);
  const slotRowPageY = useSharedValue(0);
  const minScale = useSharedValue(0.38);

  slotsRef.current = slots;
  queueIndexRef.current = queueIndex;

  const currentFilm = phase === "playing" ? playableFilms[queueIndex] ?? null : null;
  const slotWidth = (screenWidth - spacing.lg * 2 - spacing.xs * (RANK_SLOT_COUNT - 1)) / RANK_SLOT_COUNT;
  const slotPosterWidth = Math.min(slotWidth - 4, 56);

  useEffect(() => {
    minScale.value = slotPosterWidth / HERO_POSTER_WIDTH;
  }, [minScale, slotPosterWidth]);

  const resetDrag = useCallback(
    (animated = true) => {
      if (animated) {
        translateX.value = withTiming(0, RANK_RESET_TIMING);
        translateY.value = withTiming(0, RANK_RESET_TIMING);
        scale.value = withTiming(1, RANK_RESET_TIMING);
      } else {
        translateX.value = 0;
        translateY.value = 0;
        scale.value = 1;
      }
      dragZ.value = 0;
      setHoveredSlot(null);
    },
    [dragZ, scale, translateX, translateY]
  );

  const measureSlotRow = useCallback(() => {
    slotRowRef.current?.measureInWindow((pageX, pageY, width, height) => {
      slotRowBounds.current = { x: 0, y: 0, width, height, pageX, pageY };
      slotRowPageY.value = pageY + height / 2;
    });
  }, [slotRowPageY]);

  const measureHero = useCallback(() => {
    heroAnchorRef.current?.measureInWindow((_x, pageY, _w, height) => {
      heroRestPageY.value = pageY + height / 2;
    });
  }, [heroRestPageY]);

  const resetSession = useCallback(() => {
    setSlots(Array(RANK_SLOT_COUNT).fill(null));
    setQueueIndex(0);
    setPhase("playing");
    setHoveredSlot(null);
    translateX.value = 0;
    translateY.value = 0;
    scale.value = 1;
    dragZ.value = 0;
  }, [dragZ, scale, translateX, translateY]);

  useEffect(() => {
    if (visible) {
      resetSession();
    }
  }, [playableFilms, resetSession, visible]);

  const placeCurrentFilmAtSlot = useCallback(
    (slotIndex: number) => {
      const film = playableFilms[queueIndexRef.current];
      if (!film || slotsRef.current[slotIndex]) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }

      const nextSlots = [...slotsRef.current];
      nextSlots[slotIndex] = film;
      setSlots(nextSlots);

      const nextIndex = queueIndexRef.current + 1;
      setQueueIndex(nextIndex);

      if (nextIndex >= playableFilms.length) {
        setPhase("complete");
        const rankings = nextSlots
          .map((entry, index) => (entry ? { film: entry, rank_position: index + 1 } : null))
          .filter((entry): entry is { film: ArenaFilmRef; rank_position: number } => entry != null);
        onComplete?.(rankings);
      }

      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    },
    [onComplete, playableFilms]
  );

  const handleDrop = useCallback(
    (absX: number, absY: number) => {
      const occupied = slotsRef.current.map(Boolean);
      const fallbackBounds = {
        x: 0,
        y: 0,
        width: screenWidth - spacing.lg * 2,
        height: 120,
        pageX: spacing.lg,
        pageY: 0
      };
      const slotIndex = findSlotIndex(absX, absY, slotRowBounds.current ?? fallbackBounds, occupied);

      if (slotIndex == null) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        resetDrag(true);
        return;
      }

      placeCurrentFilmAtSlot(slotIndex);
      resetDrag(false);
    },
    [placeCurrentFilmAtSlot, resetDrag, screenWidth]
  );

  const updateHoveredSlot = useCallback((absX: number, absY: number) => {
    const occupied = slotsRef.current.map(Boolean);
    const slotIndex = findSlotIndex(absX, absY, slotRowBounds.current, occupied);
    setHoveredSlot(slotIndex);
  }, []);

  const beginDrag = useCallback(() => {
    dragZ.value = 10;
    scale.value = RANK_LIFT_SCALE;
    measureSlotRow();
    measureHero();
  }, [dragZ, measureHero, measureSlotRow, scale]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(phase === "playing" && currentFilm != null)
        .onBegin(() => {
          runOnJS(beginDrag)();
        })
        .onUpdate((event) => {
          translateX.value = event.translationX;
          translateY.value = event.translationY;

          const travel = slotRowPageY.value - heroRestPageY.value;
          if (travel > 0) {
            const progress = Math.min(1, Math.max(0, (event.absoluteY - heroRestPageY.value) / travel));
            scale.value = RANK_LIFT_SCALE + (minScale.value - RANK_LIFT_SCALE) * progress;
          }

          runOnJS(updateHoveredSlot)(event.absoluteX, event.absoluteY);
        })
        .onEnd((event) => {
          runOnJS(handleDrop)(event.absoluteX, event.absoluteY);
        })
        .onFinalize(() => {
          dragZ.value = 0;
        }),
    [
      beginDrag,
      currentFilm,
      dragZ,
      handleDrop,
      heroRestPageY,
      minScale,
      phase,
      scale,
      slotRowPageY,
      translateX,
      translateY,
      updateHoveredSlot
    ]
  );

  const heroAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value }
    ],
    zIndex: dragZ.value
  }));

  if (!visible || playableFilms.length < 2) {
    return null;
  }

  return (
    <Modal animationType="slide" visible={visible} onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.root}>
        <View
          style={[styles.screen, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.md }]}
        >
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={[styles.eyebrow, styles.eyebrowBlind]}>Blind rank</Text>
              <Text numberOfLines={2} style={styles.title}>
                {title}
              </Text>
              {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            </View>
            <Pressable hitSlop={10} onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.progressRow}>
            {playableFilms.map((film, index) => {
              const done = index < queueIndex;
              const active = index === queueIndex && phase === "playing";
              return (
                <View
                  key={filmKey(film)}
                  style={[styles.progressDot, done && styles.progressDotDone, active && styles.progressDotActive]}
                />
              );
            })}
          </View>

          {phase === "playing" ? (
            <>
              <View style={styles.stage}>
                {currentFilm ? (
                  <View ref={heroAnchorRef} onLayout={measureHero} collapsable={false}>
                    <GestureDetector gesture={panGesture}>
                      <Animated.View style={[styles.heroWrap, heroAnimatedStyle]}>
                        <RankSessionFilmPoster elevated film={currentFilm} styles={styles} width={HERO_POSTER_WIDTH} />
                        {queueIndex === 0 ? (
                          <Text style={styles.stageHint}>Drag to a slot · no take-backs</Text>
                        ) : null}
                        <View style={styles.dragBadge}>
                          <Ionicons name="hand-left-outline" size={14} color="#fff" />
                        </View>
                      </Animated.View>
                    </GestureDetector>
                  </View>
                ) : null}
              </View>

              <View
                ref={slotRowRef}
                onLayout={() => {
                  measureSlotRow();
                  measureHero();
                }}
                style={styles.slotRow}
              >
                {slots.map((film, index) => {
                  const highlighted = hoveredSlot === index && !film;
                  return (
                    <Pressable
                      key={`slot-${index}`}
                      onPress={() => {
                        placeCurrentFilmAtSlot(index);
                      }}
                      style={[
                        styles.slot,
                        { width: slotWidth },
                        highlighted && styles.slotHighlighted,
                        film && styles.slotFilled
                      ]}
                    >
                      <Text style={[styles.slotLabel, film && styles.slotLabelFilled]}>#{index + 1}</Text>
                      {film ? (
                        <RankSessionFilmPoster film={film} styles={styles} width={slotPosterWidth} />
                      ) : (
                        <View
                          style={[
                            styles.slotEmpty,
                            { width: slotPosterWidth, height: posterHeight(slotPosterWidth) }
                          ]}
                        >
                          <Ionicons name="add" size={18} color={colors.muted} />
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : (
            <RankSessionResults
              copy="Your blind order is locked in for this round."
              onClose={onClose}
              slots={slots}
              styles={styles}
              title="Locked in"
            />
          )}
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}
