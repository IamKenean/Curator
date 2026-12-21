import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { fonts, spacing } from "../../theme";

type PutMeOnGenreTagsProps = {
  genres: string[];
};

export function PutMeOnGenreTags({ genres }: PutMeOnGenreTagsProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (genres.length === 0) {
    return null;
  }

  return (
    <View style={styles.row}>
      <Text style={styles.chipText}>{genres.join(" · ")}</Text>
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.xs
    },
    chipText: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    }
  });
}
