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

const POOL_POSTER_WIDTH = 72;

type OpenRankSessionProps = {
  visible: boolean;
  title: string;
  subtitle?: string;
  films: ArenaFilmRef[];
  onClose: () => void;
  onComplete?: (rankings: { film: ArenaFilmRef; rank_position: number }[]) => void;
};

export function OpenRankSession({
  visible,
  title,
  subtitle,
  films,
  onClose,
  onComplete
}: OpenRankSessionProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createRankSessionStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const playableFilms = useMemo(() => films.slice(0, RANK_SLOT_COUNT), [films]);

  const [slots, setSlots] = useState<(ArenaFilmRef | null)[]>(() => Array(RANK_SLOT_COUNT).fill(null));
  const [phase, setPhase] = useState<"playing" | "complete">("playing");
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const [draggingFilm, setDraggingFilm] = useState<ArenaFilmRef | null>(null);
  const [selectedFilm, setSelectedFilm] = useState<ArenaFilmRef | null>(null);
  const [placedCount, setPlacedCount] = useState(0);

  const slotsRef = useRef(slots);
  const draggingFilmRef = useRef<ArenaFilmRef | null>(null);
  const slotRowRef = useRef<ComponentRef<typeof View>>(null);
  const dragAnchorRef = useRef<ComponentRef<typeof View>>(null);
  const slotRowBounds = useRef<SlotBounds | null>(null);

  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const scale = useSharedValue(1);
  const dragZ = useSharedValue(0);
  const dragRestPageY = useSharedValue(0);
  const slotRowPageY = useSharedValue(0);
  const minScale = useSharedValue(0.38);
  const activeDragKey = useSharedValue("");

  slotsRef.current = slots;
  draggingFilmRef.current = draggingFilm;

  const slotWidth = (screenWidth - spacing.lg * 2 - spacing.xs * (RANK_SLOT_COUNT - 1)) / RANK_SLOT_COUNT;
  const slotPosterWidth = Math.min(slotWidth - 4, 56);

  const poolFilms = useMemo(() => {
    const placed = new Set(slots.filter(Boolean).map((film) => filmKey(film!)));
    return playableFilms.filter((film) => !placed.has(filmKey(film)));
  }, [playableFilms, slots]);

  useEffect(() => {
    minScale.value = slotPosterWidth / POOL_POSTER_WIDTH;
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
      activeDragKey.value = "";
      setHoveredSlot(null);
      setDraggingFilm(null);
      setSelectedFilm(null);
      draggingFilmRef.current = null;
    },
    [activeDragKey, dragZ, scale, translateX, translateY]
  );

  const measureSlotRow = useCallback(() => {
    slotRowRef.current?.measureInWindow((pageX, pageY, width, height) => {
      slotRowBounds.current = { x: 0, y: 0, width, height, pageX, pageY };
      slotRowPageY.value = pageY + height / 2;
    });
  }, [slotRowPageY]);

  const measureDragAnchor = useCallback(() => {
    dragAnchorRef.current?.measureInWindow((_x, pageY, _w, height) => {
      dragRestPageY.value = pageY + height / 2;
    });
  }, [dragRestPageY]);

  const resetSession = useCallback(() => {
    setSlots(Array(RANK_SLOT_COUNT).fill(null));
    setPhase("playing");
    setHoveredSlot(null);
    setDraggingFilm(null);
    setSelectedFilm(null);
    draggingFilmRef.current = null;
    setPlacedCount(0);
    translateX.value = 0;
    translateY.value = 0;
    scale.value = 1;
    dragZ.value = 0;
    activeDragKey.value = "";
  }, [activeDragKey, dragZ, scale, translateX, translateY]);

  useEffect(() => {
    if (visible) {
      resetSession();
    }
  }, [playableFilms, resetSession, visible]);

  const placeFilmAtSlot = useCallback(
    (film: ArenaFilmRef, slotIndex: number) => {
      if (slotsRef.current[slotIndex]) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }

      const nextSlots = [...slotsRef.current];
      nextSlots[slotIndex] = film;
      setSlots(nextSlots);
      setSelectedFilm(null);

      const nextPlaced = nextSlots.filter(Boolean).length;
      setPlacedCount(nextPlaced);

      if (nextPlaced >= playableFilms.length) {
        setPhase("complete");
        const rankings = nextSlots
          .map((entry, index) => (entry ? { film: entry, rank_position: index + 1 } : null))
          .filter((entry): entry is { film: ArenaFilmRef; rank_position: number } => entry != null);
        onComplete?.(rankings);
      }

      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    },
    [onComplete, playableFilms.length]
  );

  const handleDrop = useCallback(
    (absX: number, absY: number) => {
      const film = draggingFilmRef.current;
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

      if (slotIndex == null || !film) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        resetDrag(true);
        return;
      }

      placeFilmAtSlot(film, slotIndex);
      resetDrag(false);
    },
    [placeFilmAtSlot, resetDrag, screenWidth]
  );

  const updateHoveredSlot = useCallback((absX: number, absY: number) => {
    const occupied = slotsRef.current.map(Boolean);
    const slotIndex = findSlotIndex(absX, absY, slotRowBounds.current, occupied);
    setHoveredSlot(slotIndex);
  }, []);

  const beginDrag = useCallback(
    (film: ArenaFilmRef) => {
      setDraggingFilm(film);
      draggingFilmRef.current = film;
      activeDragKey.value = filmKey(film);
      dragZ.value = 10;
      scale.value = RANK_LIFT_SCALE;
      measureSlotRow();
      measureDragAnchor();
    },
    [activeDragKey, dragZ, measureDragAnchor, measureSlotRow, scale]
  );

  const createPanGesture = useCallback(
    (film: ArenaFilmRef) => {
      const key = filmKey(film);
      return Gesture.Pan()
        .enabled(phase === "playing")
        .onBegin(() => {
          if (activeDragKey.value !== "") {
            return;
          }
          runOnJS(beginDrag)(film);
        })
        .onUpdate((event) => {
          if (activeDragKey.value !== key) {
            return;
          }

          translateX.value = event.translationX;
          translateY.value = event.translationY;

          const travel = slotRowPageY.value - dragRestPageY.value;
          if (travel > 0) {
            const progress = Math.min(1, Math.max(0, (event.absoluteY - dragRestPageY.value) / travel));
            scale.value = RANK_LIFT_SCALE + (minScale.value - RANK_LIFT_SCALE) * progress;
          }

          runOnJS(updateHoveredSlot)(event.absoluteX, event.absoluteY);
        })
        .onEnd((event) => {
          if (activeDragKey.value !== key) {
            return;
          }
          runOnJS(handleDrop)(event.absoluteX, event.absoluteY);
        })
        .onFinalize(() => {
          if (activeDragKey.value === key) {
            dragZ.value = 0;
          }
        });
    },
    [
      activeDragKey,
      beginDrag,
      dragZ,
      dragRestPageY,
      handleDrop,
      minScale,
      phase,
      scale,
      slotRowPageY,
      translateX,
      translateY,
      updateHoveredSlot
    ]
  );

  const dragAnimatedStyle = useAnimatedStyle(() => ({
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
              <Text style={styles.eyebrow}>Open rank</Text>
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
            {playableFilms.map((film) => {
              const placed = slots.some((slot) => slot && filmKey(slot) === filmKey(film));
              return (
                <View key={filmKey(film)} style={[styles.progressDot, placed && styles.progressDotDone]} />
              );
            })}
          </View>

          {phase === "playing" ? (
            <>
              <View style={styles.stage}>
                <Text style={styles.stageHint}>
                  {selectedFilm
                    ? `Tap a slot for ${selectedFilm.title}`
                    : placedCount === 0
                      ? "Drag each film to a slot, or tap a film then a slot"
                      : `${placedCount}/${playableFilms.length} placed`}
                </Text>

                <View style={styles.poolRow}>
                  {poolFilms.map((film) => {
                    const isDragging = draggingFilm != null && filmKey(draggingFilm) === filmKey(film);
                    return (
                      <View
                        key={filmKey(film)}
                        ref={isDragging ? dragAnchorRef : undefined}
                        onLayout={isDragging ? measureDragAnchor : undefined}
                        style={[styles.poolItem, { width: POOL_POSTER_WIDTH, height: posterHeight(POOL_POSTER_WIDTH) }]}
                      >
                        {isDragging ? (
                          <View
                            style={[
                              styles.poolItemGhost,
                              { width: POOL_POSTER_WIDTH, height: posterHeight(POOL_POSTER_WIDTH) }
                            ]}
                          />
                        ) : null}
                        <GestureDetector gesture={createPanGesture(film)}>
                          <Animated.View
                            style={[
                              isDragging ? styles.heroWrap : undefined,
                              isDragging ? dragAnimatedStyle : undefined,
                              isDragging ? { position: "absolute", left: 0, top: 0 } : undefined
                            ]}
                          >
                            <Pressable onPress={() => setSelectedFilm(film)}>
                              <RankSessionFilmPoster
                                elevated={isDragging}
                                film={film}
                                styles={styles}
                                width={POOL_POSTER_WIDTH}
                              />
                            </Pressable>
                            {isDragging ? (
                              <View style={styles.dragBadge}>
                                <Ionicons name="hand-left-outline" size={14} color="#fff" />
                              </View>
                            ) : null}
                          </Animated.View>
                        </GestureDetector>
                      </View>
                    );
                  })}
                </View>
              </View>

              <View
                ref={slotRowRef}
                onLayout={() => {
                  measureSlotRow();
                }}
                style={styles.slotRow}
              >
                {slots.map((film, index) => {
                  const highlighted = hoveredSlot === index && !film;
                  return (
                    <Pressable
                      key={`slot-${index}`}
                      onPress={() => {
                        if (selectedFilm) {
                          placeFilmAtSlot(selectedFilm, index);
                        }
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
              copy="Your order is locked in for this round."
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
