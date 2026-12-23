import { StyleSheet } from "react-native";
import { useTheme } from "../providers/ThemeProvider";
import { fonts } from "../theme";
import { Text } from "./AppText";

/** "#1" the way Rankings shows it. Every ranked list uses this one so they match. */
export function RankNumber({ rank }: { rank: number }) {
  const { colors } = useTheme();
  const first = rank === 1;
  return <Text style={[styles.rank, { color: first ? colors.accent : colors.text }, first && styles.first]}>#{rank}</Text>;
}

const styles = StyleSheet.create({
  rank: {
    fontFamily: fonts.uiMedium,
    fontSize: 16,
    fontWeight: "400"
  },
  first: {
    fontSize: 20
  }
});
