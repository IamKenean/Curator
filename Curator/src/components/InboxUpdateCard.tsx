import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { BackdropStillSheet } from "./BackdropStillSheet";
import {
  UPDATE_NOTE_HOOK,
  UPDATE_NOTE_LINE,
  UPDATE_NOTES
} from "../lib/updateNotes";
import { getTitleStill, setTitleStill } from "../lib/titleStills";
import { getUserTop10 } from "../lib/userRankings";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../theme";
import type { UserRanking } from "../types";
import { showError } from "./Toast";

const DEMO_POSTER_WIDTH = 64;

type InboxUpdateCardProps = {
  userId: string;
  onDismiss: () => void;
};

function pickExampleRanking(rankings: UserRanking[]) {
  const withPoster = rankings.filter((item) => item.tmdb?.poster_path);
  if (withPoster.length === 0) {
    return null;
  }
  return withPoster[Math.floor(Math.random() * withPoster.length)] ?? null;
}

export function InboxUpdateCard({ userId, onDismiss }: InboxUpdateCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [open, setOpen] = useState(false);
  const [example, setExample] = useState<UserRanking | null>(null);
  const [chosenStill, setChosenStill] = useState<string | null>(null);
  const [stillPickerOpen, setStillPickerOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getUserTop10(userId).then((rankings) => {
      if (cancelled) {
        return;
      }
      const next = pickExampleRanking(rankings);
      setExample(next);
      if (next) {
        void getTitleStill(userId, next.tmdb_id, next.media_type).then((path) => {
          if (!cancelled) {
            setChosenStill(path);
          }
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  function handleSeen() {
    setOpen(false);
    onDismiss();
  }

  async function handleChooseStill(path: string) {
    if (!example) {
      return;
    }
    setChosenStill(path);
    setStillPickerOpen(false);
    try {
      await setTitleStill(userId, example.tmdb_id, example.media_type, path);
    } catch (error) {
      showError("Could not save still", (error as Error).message);
    }
  }

  const posterUri = example?.tmdb?.poster_path ? `${posterBaseUrl}${example.tmdb.poster_path}` : undefined;

  function ExampleHold() {
    if (!example || !posterUri) {
      return null;
    }

    return (
      <Pressable delayLongPress={420} onLongPress={() => setStillPickerOpen(true)} style={styles.holdCard}>
        <Image source={{ uri: posterUri }} style={styles.holdPoster} />
        <View style={styles.holdCopy}>
          <Text style={styles.holdKicker}>Hold this</Text>
          <Text numberOfLines={2} style={styles.holdTitle}>
            {example.tmdb?.title ?? "Untitled"}
          </Text>
          <Text style={styles.holdMeta}>From your Top 10 · #{example.rank_position}</Text>
        </View>
      </Pressable>
    );
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      >
        <Text style={styles.title}>{UPDATE_NOTE_HOOK}</Text>
        <Text numberOfLines={1} style={styles.line}>
          {UPDATE_NOTE_LINE}
        </Text>
      </Pressable>

      <Modal animationType="slide" transparent visible={open} onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.header}>
              <Text style={styles.kicker}>Update</Text>
              <Pressable hitSlop={8} onPress={() => setOpen(false)}>
                <Text style={styles.close}>Close</Text>
              </Pressable>
            </View>

            <Text style={styles.sheetTitle}>{UPDATE_NOTE_HOOK}</Text>
            <Text style={styles.sheetIntro}>What changed in this Curator drop.</Text>

            <ScrollView
              style={styles.notesScroll}
              contentContainerStyle={styles.notes}
              showsVerticalScrollIndicator={false}
            >
              {UPDATE_NOTES.map((note) => (
                <View key={note.title} style={styles.note}>
                  <Text style={styles.noteTitle}>{note.title}</Text>
                  <Text style={styles.noteBody}>{note.body}</Text>
                  {note.title === "Stills" ? <ExampleHold /> : null}
                </View>
              ))}
            </ScrollView>

            <Pressable onPress={handleSeen} style={styles.seen}>
              <Text style={styles.seenText}>Got it</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {example ? (
        <BackdropStillSheet
          visible={stillPickerOpen}
          title={example.tmdb?.title ?? "Untitled"}
          tmdbId={example.tmdb_id}
          mediaType={example.media_type}
          selectedPath={chosenStill}
          onClose={() => setStillPickerOpen(false)}
          onSelect={(path) => void handleChooseStill(path)}
        />
      ) : null}
    </>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      gap: 2,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    pressed: {
      opacity: 0.92
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    title: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 14
    },
    line: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12,
      lineHeight: 16
    },
    holdCard: {
      alignItems: "center",
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.md,
      marginTop: spacing.sm,
      padding: spacing.md
    },
    holdPoster: {
      backgroundColor: colors.border,
      borderRadius: POSTER_RADIUS,
      height: posterHeight(DEMO_POSTER_WIDTH),
      width: DEMO_POSTER_WIDTH
    },
    holdCopy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    holdKicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: "uppercase"
    },
    holdTitle: {
      ...type.display,
      color: colors.text,
      fontSize: 16,
      lineHeight: 20
    },
    holdMeta: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11
    },
    overlay: {
      flex: 1,
      justifyContent: "flex-end"
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.62)"
    },
    sheet: {
      backgroundColor: colors.background,
      gap: spacing.md,
      paddingBottom: spacing.xl,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm
    },
    header: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between"
    },
    close: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13
    },
    sheetTitle: {
      ...type.display,
      color: colors.text,
      fontSize: 22,
      lineHeight: 26
    },
    sheetIntro: {
      ...type.quote,
      color: colors.text,
      fontSize: 16,
      lineHeight: 22
    },
    notesScroll: {
      maxHeight: 360
    },
    notes: {
      gap: spacing.md,
      paddingBottom: spacing.sm
    },
    note: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      gap: spacing.xs,
      paddingTop: spacing.md
    },
    noteTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15
    },
    noteBody: {
      ...type.quote,
      color: colors.text,
      fontSize: 16,
      lineHeight: 22
    },
    seen: {
      paddingVertical: spacing.sm
    },
    seenText: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15
    }
  });
}
