import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import type { PublishedRankingFilm } from "../../lib/publishedRankings";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import { fonts, POSTER_RADIUS, spacing } from "../../theme";
import { TextField } from "../TextField";
import { PUBLISHED_POSTER, RankingPosterStrip } from "./RankingPosterStrip";
import { showToast } from "../Toast";

type PublishRankingSheetProps = {
  visible: boolean;
  defaultTitle: string;
  films: PublishedRankingFilm[];
  onClose: () => void;
  onPublish: (input: { title: string; featured: boolean }) => Promise<void>;
};

export function PublishRankingSheet({
  visible,
  defaultTitle,
  films,
  onClose,
  onPublish
}: PublishRankingSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [title, setTitle] = useState(defaultTitle);
  const [featured, setFeatured] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setTitle(defaultTitle);
      setFeatured(true);
    }
  }, [defaultTitle, visible]);

  async function handlePublish() {
    const trimmed = title.trim();
    if (!trimmed) {
      showToast("Name required", "Give this ranking a title before publishing.");
      return;
    }

    if (films.length === 0) {
      showToast("Add films first", "Your ranking needs at least one film.");
      return;
    }

    setSaving(true);
    try {
      await onPublish({ title: trimmed, featured });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Publish ranking</Text>
            <Pressable hitSlop={8} onPress={onClose}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <TextField
              label="Ranking name"
              placeholder="Your Top 10 of all time"
              value={title}
              onChangeText={setTitle}
            />

            <View style={styles.previewBlock}>
              <Text style={styles.previewLabel}>Preview</Text>
              <RankingPosterStrip films={films} posterWidth={PUBLISHED_POSTER.detail} scrollable />
            </View>

            <Pressable onPress={() => setFeatured((current) => !current)} style={styles.featureToggle}>
              <View style={[styles.checkbox, featured && styles.checkboxOn]}>
                {featured ? <Ionicons name="checkmark" size={12} color="#fff" /> : null}
              </View>
              <View style={styles.featureCopy}>
                <Text style={styles.featureTitle}>Feature on Rankings tab</Text>
                <Text style={styles.featureHint}>
                  Adds to Featured Rankings. Curators can boost entries in Supabase.
                </Text>
              </View>
            </Pressable>
          </ScrollView>

          <Pressable disabled={saving} onPress={() => void handlePublish()} style={styles.publishButton}>
            <Text style={styles.publishButtonText}>{saving ? "Publishing..." : "Publish ranking"}</Text>
          </Pressable>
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
      maxHeight: "88%",
      paddingBottom: spacing.lg
    },
    header: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: 1,
      flexDirection: "row",
      justifyContent: "space-between",
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md
    },
    title: {
      color: colors.text,
      fontSize: 18,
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
      gap: spacing.md,
      padding: spacing.lg
    },
    previewBlock: {
      gap: spacing.sm
    },
    previewLabel: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    featureToggle: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm
    },
    checkbox: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: 1,
      height: 22,
      justifyContent: "center",
      width: 22
    },
    checkboxOn: {
      backgroundColor: colors.accent,
      borderColor: colors.accent
    },
    featureCopy: {
      flex: 1,
      gap: 2
    },
    featureTitle: {
      color: colors.text,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    featureHint: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 16
    },
    publishButton: {
      alignItems: "center",
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      justifyContent: "center",
      marginHorizontal: spacing.lg,
      minHeight: 52
    },
    publishButtonText: {
      color: colors.accent,
      fontSize: 15,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    }
  });
}
