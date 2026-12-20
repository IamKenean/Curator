import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { backdropBaseUrl, POSTER_RADIUS } from "../theme";
import {
  PROFILE_BACKDROP_SLOTS,
  type ProfileBackdropSlot,
  type ProfileBackdrops
} from "../lib/profileBackdrops";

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

  return (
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
          <Pressable key={`add-${index}`} onPress={() => onAdd(index)} style={[styles.cell, styles.cellEmpty]}>
            <Ionicons name="add" size={18} color={colors.subtle} />
          </Pressable>
        );
      })}
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    row: {
      flexDirection: "row",
      gap: 4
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
