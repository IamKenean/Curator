import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Text } from "./AppText";
import { FadingQuote } from "./FadingQuote";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { backdropBaseUrl, POSTER_RADIUS, spacing, type } from "../theme";
import {
  hasSeenProfileLayoutTip,
  markProfileLayoutTipSeen,
  slotsForLayout,
  type ProfileBackdropSlot,
  type ProfileShowcase
} from "../lib/profileBackdrops";

type ProfileBackdropStripProps = {
  showcase: ProfileShowcase;
  editable?: boolean;
  onAdd?: (index: number) => void;
  onPressFilled?: (index: number, slot: ProfileBackdropSlot) => void;
  onEditQuote?: () => void;
  /** Holding any still opens the layout picker. */
  onChangeLayout?: () => void;
};

const STILL_ASPECT = 16 / 9;

export function ProfileBackdropStrip({
  showcase,
  editable = false,
  onAdd,
  onPressFilled,
  onEditQuote,
  onChangeLayout
}: ProfileBackdropStripProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { layout, slots, quote, quoteTranslation } = showcase;
  const visibleCount = slotsForLayout(layout);
  const allEmpty = slots.slice(0, visibleCount).every((slot) => !slot);
  const canEdit = editable && Boolean(onAdd);
  const [showLayoutTip, setShowLayoutTip] = useState(false);

  useEffect(() => {
    if (!editable || !onChangeLayout) {
      return;
    }
    let cancelled = false;
    void hasSeenProfileLayoutTip().then((seen) => {
      if (!cancelled) {
        setShowLayoutTip(!seen);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [editable, onChangeLayout]);

  const onHold =
    editable && onChangeLayout
      ? () => {
          onChangeLayout();
          if (showLayoutTip) {
            setShowLayoutTip(false);
            void markProfileLayoutTipSeen();
          }
        }
      : undefined;

  function cell(index: number, style: StyleProp<ViewStyle>, overlay?: ReactNode) {
    const slot = slots[index];
    if (slot) {
      return (
        <Pressable
          key={`still-${index}`}
          accessibilityLabel={slot.title}
          accessibilityHint={onHold ? "Hold to change layout" : undefined}
          delayLongPress={400}
          onLongPress={onHold}
          onPress={onPressFilled ? () => onPressFilled(index, slot) : undefined}
          style={[styles.cell, style]}
        >
          <Image contentFit="cover" source={{ uri: `${backdropBaseUrl}${slot.backdropPath}` }} style={styles.still} transition={220} />
          {overlay}
        </Pressable>
      );
    }

    if (!canEdit) {
      return <View key={`empty-${index}`} style={[styles.cell, styles.cellEmpty, style]} />;
    }

    return (
      <Pressable
        key={`add-${index}`}
        accessibilityRole="button"
        accessibilityLabel="Add a film still to your profile"
        accessibilityHint={onHold ? "Hold to change layout" : undefined}
        delayLongPress={400}
        onLongPress={onHold}
        onPress={() => onAdd?.(index)}
        style={[styles.cell, styles.cellEmpty, style]}
      >
        <Ionicons name="add" size={18} color={colors.subtle} />
      </Pressable>
    );
  }

  function quoteOverlay() {
    const film = slots[0];
    if (!film || (!quote && !(editable && onEditQuote))) {
      return null;
    }
    return (
      <>
        <LinearGradient
          colors={["transparent", "rgba(0,0,0,0.82)"]}
          locations={[0.25, 1]}
          pointerEvents="none"
          style={styles.quoteFade}
        />
        <Pressable
          accessibilityRole={editable ? "button" : "text"}
          accessibilityLabel={quote ? undefined : "Add a line from this film"}
          disabled={!editable || !onEditQuote}
          hitSlop={4}
          onPress={onEditQuote}
          style={styles.quoteBlock}
        >
          {quote ? (
            <>
              <FadingQuote
                quote={{ quote, translation: quoteTranslation ?? undefined, source: film.title }}
                quoteStyle={styles.quoteText}
                translationStyle={styles.quoteTranslation}
                speakerStyle={styles.quoteSpeaker}
                markColor="rgba(255,255,255,0.3)"
                markActiveColor="#fff"
              />
              <Text numberOfLines={1} style={styles.quoteSource}>
                — {film.title}
              </Text>
            </>
          ) : (
            <View style={styles.addLine}>
              <Ionicons name="add" size={14} color="#fff" />
              <Text style={styles.addLineText}>Add a line</Text>
            </View>
          )}
        </Pressable>
      </>
    );
  }

  let stills: ReactNode;
  if (layout === "wide") {
    stills = cell(0, styles.full);
  } else if (layout === "quote") {
    stills = cell(0, styles.full, quoteOverlay());
  } else if (layout === "pair") {
    stills = <View style={styles.row}>{[0, 1].map((index) => cell(index, styles.third))}</View>;
  } else if (layout === "feature") {
    stills = (
      <View style={styles.row}>
        <View style={styles.featureMain}>{cell(0, styles.full)}</View>
        <View style={styles.featureSide}>
          {cell(1, styles.fill)}
          {cell(2, styles.fill)}
        </View>
      </View>
    );
  } else {
    stills = <View style={styles.row}>{[0, 1, 2].map((index) => cell(index, styles.third))}</View>;
  }

  return (
    <View style={styles.wrap}>
      <View>
        {stills}
        {showLayoutTip ? (
          <View pointerEvents="none" style={styles.layoutTip}>
            <Text style={styles.layoutTipText}>*Hold to change layout</Text>
          </View>
        ) : null}
      </View>
      {allEmpty && canEdit ? (
        <Text style={styles.hint}>Pin stills from films you love. They headline your profile.</Text>
      ) : null}
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    wrap: {
      gap: 8
    },
    row: {
      flexDirection: "row",
      gap: 4
    },
    hint: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12,
      lineHeight: 16
    },
    layoutTip: {
      backgroundColor: "rgba(0,0,0,0.72)",
      left: spacing.sm,
      paddingHorizontal: 8,
      paddingVertical: 4,
      position: "absolute",
      top: spacing.sm,
      zIndex: 3
    },
    layoutTipText: {
      ...type.display,
      color: "#fff",
      fontSize: 8,
      letterSpacing: 0.7,
      textTransform: "uppercase"
    },
    cell: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: StyleSheet.hairlineWidth,
      overflow: "hidden"
    },
    cellEmpty: {
      alignItems: "center",
      justifyContent: "center"
    },
    third: {
      aspectRatio: STILL_ASPECT,
      flex: 1
    },
    full: {
      aspectRatio: STILL_ASPECT,
      width: "100%"
    },
    fill: {
      flex: 1
    },
    featureMain: {
      flex: 2
    },
    featureSide: {
      flex: 1,
      gap: 4
    },
    still: {
      height: "100%",
      width: "100%"
    },
    quoteFade: {
      ...StyleSheet.absoluteFill
    },
    quoteBlock: {
      bottom: 0,
      gap: 4,
      left: 0,
      padding: 14,
      position: "absolute",
      right: 0
    },
    quoteText: {
      ...type.quote,
      color: "#fff",
      fontSize: 16,
      lineHeight: 22
    },
    quoteTranslation: {
      ...type.quote,
      color: "rgba(255,255,255,0.78)",
      fontSize: 16,
      lineHeight: 22
    },
    quoteSpeaker: {
      ...type.display,
      color: "rgba(255,255,255,0.72)",
      fontSize: 8,
      letterSpacing: 1.2,
      textTransform: "uppercase"
    },
    quoteSource: {
      ...type.ui,
      color: "rgba(255,255,255,0.72)",
      fontSize: 12
    },
    addLine: {
      alignItems: "center",
      alignSelf: "flex-start",
      borderColor: "rgba(255,255,255,0.5)",
      borderRadius: POSTER_RADIUS,
      borderWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6
    },
    addLineText: {
      ...type.uiMedium,
      color: "#fff",
      fontSize: 12
    }
  });
}
