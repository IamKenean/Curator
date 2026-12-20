import { useMemo } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import type { PublishedRanking } from "../../../lib/publishedRankings";
import { useTheme } from "../../../providers/ThemeProvider";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { fonts, spacing } from "../../../theme";
import { PUBLISHED_POSTER, RankingPosterStrip } from "../RankingPosterStrip";

type PublishedRankingDetailSheetProps = {
  ranking: PublishedRanking | null;
  visible: boolean;
  onClose: () => void;
};

export function PublishedRankingDetailSheet({ ranking, visible, onClose }: PublishedRankingDetailSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (!ranking) {
    return null;
  }

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text numberOfLines={2} style={styles.title}>
                {ranking.title}
              </Text>
              <Text style={styles.meta}>@{ranking.username}</Text>
            </View>
            <Pressable hitSlop={8} onPress={onClose}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            <RankingPosterStrip films={ranking.films} posterWidth={PUBLISHED_POSTER.detail} scrollable />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: "flex-end"
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.45)"
    },
    sheet: {
      backgroundColor: colors.background,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      maxHeight: "72%",
      paddingBottom: spacing.lg
    },
    header: {
      alignItems: "flex-start",
      borderBottomColor: colors.border,
      borderBottomWidth: 1,
      flexDirection: "row",
      gap: spacing.sm,
      justifyContent: "space-between",
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md
    },
    headerCopy: {
      flex: 1,
      gap: 4
    },
    title: {
      color: colors.text,
      fontSize: 20,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 24
    },
    meta: {
      color: colors.muted,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    close: {
      color: colors.accent,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    body: {
      padding: spacing.lg
    }
  });
}
