import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../../AppText";
import {
  clearDevFeaturedRanking,
  getDevFeaturedRanking,
  saveDevFeaturedRanking,
  type DevFeaturedRankingDraft
} from "../../../lib/featuredRankingDev";
import type { ArenaFilmRef } from "../../../lib/rankingsArenaTypes";
import { useTheme } from "../../../providers/ThemeProvider";
import type { ColorScheme } from "../../../theme/colorSchemes";
import { fonts, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing } from "../../../theme";
import type { TmdbSearchResult } from "../../../types";
import { TextField } from "../../TextField";
import { TmdbSearch } from "../../TmdbSearch";
import { showToast } from "../../Toast";

const MAX_FILMS = 10;
const ROW_POSTER_WIDTH = 44;

type FeaturedRankingDevSheetProps = {
  visible: boolean;
  userId?: string;
  onClose: () => void;
  onSaved: () => void;
};

function toArenaFilm(item: TmdbSearchResult): ArenaFilmRef {
  return {
    tmdb_id: item.id,
    media_type: item.media_type,
    title: item.title,
    poster_path: item.poster_path,
    year: item.year
  };
}

function filmKey(film: ArenaFilmRef) {
  return `${film.media_type}-${film.tmdb_id}`;
}

export function FeaturedRankingDevSheet({ visible, userId, onClose, onSaved }: FeaturedRankingDevSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [title, setTitle] = useState("");
  const [hook, setHook] = useState("");
  const [films, setFilms] = useState<ArenaFilmRef[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible || !userId) {
      return;
    }

    let active = true;
    setLoading(true);

    getDevFeaturedRanking(userId)
      .then((draft) => {
        if (!active) {
          return;
        }

        setTitle(draft?.title ?? "");
        setHook(draft?.hook ?? "");
        setFilms(draft?.films ?? []);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [visible, userId]);

  function addFilm(item: TmdbSearchResult | null) {
    if (!item) {
      return;
    }

    const next = toArenaFilm(item);
    if (films.some((film) => filmKey(film) === filmKey(next))) {
      return;
    }

    if (films.length >= MAX_FILMS) {
      showToast("Top 10 only", "Remove a film before adding another.");
      return;
    }

    setFilms((current) => [...current, next]);
  }

  function removeFilm(film: ArenaFilmRef) {
    setFilms((current) => current.filter((entry) => filmKey(entry) !== filmKey(film)));
  }

  async function handleSave() {
    if (!userId) {
      return;
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      showToast("Title required", "Give this featured ranking a title.");
      return;
    }

    if (films.length === 0) {
      showToast("Add films", "Pick at least one film for the featured Top 10.");
      return;
    }

    setSaving(true);
    try {
      const draft: DevFeaturedRankingDraft = {
        title: trimmedTitle,
        hook: hook.trim(),
        films
      };
      await saveDevFeaturedRanking(userId, draft);
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  function confirmClear() {
    if (!userId) {
      return;
    }

    Alert.alert("Clear dev featured?", "This removes your local preview from the Rankings page.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear",
        style: "destructive",
        onPress: async () => {
          await clearDevFeaturedRanking(userId);
          setTitle("");
          setHook("");
          setFilms([]);
          onSaved();
          onClose();
        }
      }
    ]);
  }

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.overlay}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>Dev preview</Text>
              <Text style={styles.title}>Build featured Top 10</Text>
              <Text style={styles.subtitle}>Saved on this device for now. Server publishing comes later.</Text>
            </View>
            <Pressable hitSlop={8} onPress={onClose}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <TextField
              label="Ranking title"
              placeholder="Movies Where The Car Is Basically A Character"
              value={title}
              onChangeText={setTitle}
            />
            <TextField
              label="Hook"
              multiline
              placeholder="A ranking with a point of view — not just ten favorites."
              value={hook}
              onChangeText={setHook}
              style={styles.hookInput}
            />

            <View style={styles.filmBlock}>
              <View style={styles.filmBlockHeader}>
                <Text style={styles.filmBlockLabel}>Top 10 films</Text>
                <Text style={styles.filmCount}>
                  {films.length}/{MAX_FILMS}
                </Text>
              </View>

              {loading ? (
                <Text style={styles.loadingCopy}>Loading draft...</Text>
              ) : films.length > 0 ? (
                <View style={styles.filmList}>
                  {films.map((film, index) => {
                    const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : undefined;
                    const height = posterHeight(ROW_POSTER_WIDTH);

                    return (
                      <View key={filmKey(film)} style={styles.filmRow}>
                        <Text style={styles.rankLabel}>#{index + 1}</Text>
                        {uri ? (
                          <Image source={{ uri }} style={[styles.filmPoster, { width: ROW_POSTER_WIDTH, height }]} transition={220} />
                        ) : (
                          <View style={[styles.filmPoster, styles.filmPosterFallback, { width: ROW_POSTER_WIDTH, height }]}>
                            <Text style={styles.filmPosterFallbackText}>{film.title.slice(0, 1)}</Text>
                          </View>
                        )}
                        <View style={styles.filmCopy}>
                          <Text numberOfLines={2} style={styles.filmTitle}>
                            {film.title}
                          </Text>
                          {film.year ? <Text style={styles.filmYear}>{film.year}</Text> : null}
                        </View>
                        <Pressable hitSlop={8} onPress={() => removeFilm(film)} style={styles.removeButton}>
                          <Ionicons name="close" size={16} color={colors.muted} />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <Text style={styles.emptyCopy}>Search and add films in order — #1 first.</Text>
              )}
            </View>

            {films.length < MAX_FILMS ? (
              <View style={styles.searchBlock}>
                <Text style={styles.searchLabel}>Add film</Text>
                <TmdbSearch onSelect={addFilm} resultsMaxHeight={180} />
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable disabled={saving} onPress={handleSave} style={styles.saveButton}>
              <Text style={styles.saveButtonText}>{saving ? "Saving..." : "Save featured ranking"}</Text>
            </Pressable>
            <Pressable onPress={confirmClear} style={styles.clearButton}>
              <Text style={styles.clearButtonText}>Clear dev featured</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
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
      maxHeight: "92%",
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
      paddingTop: spacing.lg,
      paddingBottom: spacing.md
    },
    headerCopy: {
      flex: 1,
      gap: 4
    },
    eyebrow: {
      color: colors.accent,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    title: {
      color: colors.text,
      fontSize: 20,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    subtitle: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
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
    hookInput: {
      minHeight: 88,
      textAlignVertical: "top"
    },
    filmBlock: {
      gap: spacing.sm
    },
    filmBlockHeader: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between"
    },
    filmBlockLabel: {
      color: colors.muted,
      fontSize: 13,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    filmCount: {
      color: colors.muted,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    loadingCopy: {
      color: colors.muted,
      fontSize: 13
    },
    emptyCopy: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    filmList: {
      gap: spacing.sm
    },
    filmRow: {
      alignItems: "center",
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 12,
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.sm,
      padding: spacing.sm
    },
    rankLabel: {
      color: colors.accent,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      width: 24
    },
    filmPoster: {
      borderRadius: POSTER_RADIUS
    },
    filmPosterFallback: {
      backgroundColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    filmPosterFallbackText: {
      color: colors.muted,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    filmCopy: {
      flex: 1,
      gap: 2
    },
    filmTitle: {
      color: colors.text,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 18
    },
    filmYear: {
      color: colors.muted,
      fontSize: 12
    },
    removeButton: {
      padding: spacing.xs
    },
    searchBlock: {
      gap: spacing.sm
    },
    searchLabel: {
      color: colors.muted,
      fontSize: 13,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    footer: {
      borderTopColor: colors.border,
      borderTopWidth: 1,
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md
    },
    saveButton: {
      alignItems: "center",
      backgroundColor: colors.accent,
      borderRadius: 999,
      paddingVertical: spacing.sm + 2
    },
    saveButtonText: {
      color: "#fff",
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    clearButton: {
      alignItems: "center",
      paddingVertical: spacing.xs
    },
    clearButtonText: {
      color: colors.muted,
      fontSize: 13,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    }
  });
}
