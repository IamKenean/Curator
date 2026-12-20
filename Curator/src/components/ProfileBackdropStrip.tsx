import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { backdropBaseUrl, POSTER_RADIUS, type } from "../theme";
import { PROFILE_BACKDROP_SLOTS, type ProfileBackdropSlot, type ProfileBackdrops } from "../lib/profileBackdrops";

type ProfileBackdropStripProps = {
  slots: ProfileBackdrops;
  editable?: boolean;
  onAdd?: (index: number) => void;
  onPressFilled?: (index: number, slot: ProfileBackdropSlot) => void;
  onLongPressFilled?: (index: number, slot: ProfileBackdropSlot) => void;
};

export function ProfileBackdropStrip({
  slots,
  editable = false,
  onAdd,
  onPressFilled,
  onLongPressFilled
}: ProfileBackdropStripProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const allEmpty = Array.from({ length: PROFILE_BACKDROP_SLOTS }, (_, index) => slots[index]).every((slot) => !slot);

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {Array.from({ length: PROFILE_BACKDROP_SLOTS }, (_, index) => {
          const slot = slots[index];
          if (slot) {
            return (
              <Pressable
                key={`still-${index}`}
                onLongPress={onLongPressFilled ? () => onLongPressFilled(index, slot) : undefined}
                onPress={onPressFilled ? () => onPressFilled(index, slot) : undefined}
                style={styles.cell}
              >
                <Image
                  contentFit="cover"
                  source={{ uri: `${backdropBaseUrl}${slot.backdropPath}` }}
                  style={styles.still}
                />
              </Pressable>
            );
          }

          if (!editable || !onAdd) {
            return <View key={`empty-${index}`} style={[styles.cell, styles.cellEmpty]} />;
          }

          return (
            <Pressable
              key={`add-${index}`}
              accessibilityRole="button"
              accessibilityLabel="Add a film still to your profile"
              onPress={() => onAdd(index)}
              style={[styles.cell, styles.cellEmpty]}
            >
              <Ionicons name="add" size={18} color={colors.subtle} />
            </Pressable>
          );
        })}
      </View>
      {allEmpty && editable && onAdd ? (
        <Text style={styles.hint}>Pin three stills from films you love. They headline your profile.</Text>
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
    cell: {
      aspectRatio: 16 / 9,
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: StyleSheet.hairlineWidth,
      flex: 1,
      overflow: "hidden"
    },
    cellEmpty: {
      alignItems: "center",
      justifyContent: "center"
    },
    still: {
      height: "100%",
      width: "100%"
    }
  });
}
