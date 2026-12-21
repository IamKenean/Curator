import { useEffect, useMemo, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Text } from "../AppText";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  MAX_PUT_ME_ON_EXAMPLE_FILMS,
  MAX_PUT_ME_ON_RESPONSES,
  MAX_USER_PUT_ME_ON_REQUESTS,
  PUT_ME_ON_GENRES,
  PUT_ME_ON_REQUEST_DAYS,
  type CreatePutMeOnRequestInput
} from "../../lib/putMeOnRequests";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { fonts, POSTER_RADIUS, spacing, type } from "../../theme";
import type { TmdbSearchResult, UserProfile } from "../../types";
import { CommitButton } from "../CommitButton";
import { TmdbSearch } from "../TmdbSearch";
import { UserAvatar } from "../UserAvatar";
import { ExampleFilmSlots } from "./ExampleFilmSlots";

type CreatePutMeOnRequestModalProps = {
  visible: boolean;
  activeCount: number;
  friends: UserProfile[];
  onClose: () => void;
  onCreate: (input: CreatePutMeOnRequestInput) => Promise<void>;
};

export function CreatePutMeOnRequestModal({
  visible,
  activeCount,
  friends,
  onClose,
  onCreate
}: CreatePutMeOnRequestModalProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const [prompt, setPrompt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [useAllFriends, setUseAllFriends] = useState(true);
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>([]);
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [exampleFilms, setExampleFilms] = useState<TmdbSearchResult[]>([]);
  const [exampleSearchOpen, setExampleSearchOpen] = useState(false);
  const [friendListOpen, setFriendListOpen] = useState(false);

  useEffect(() => {
    if (!visible) {
      return;
    }

    setPrompt("");
    setUseAllFriends(true);
    setSelectedFriendIds(friends.map((friend) => friend.id));
    setSelectedGenres([]);
    setExampleFilms([]);
    setExampleSearchOpen(false);
    setFriendListOpen(false);
  }, [visible, friends]);

  async function handleCreate() {
    setSubmitting(true);
    try {
      await onCreate({
        prompt,
        audience: useAllFriends ? "all_friends" : "selected",
        friendIds: useAllFriends ? [] : selectedFriendIds,
        genres: selectedGenres,
        exampleFilms
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  function handleClose() {
    onClose();
  }

  function handleDismiss() {
    if (exampleSearchOpen) {
      setExampleSearchOpen(false);
      return;
    }

    handleClose();
  }

  const slotsLeft = MAX_USER_PUT_ME_ON_REQUESTS - activeCount;
  const allFriendsSelected =
    friends.length > 0 &&
    (useAllFriends || selectedFriendIds.length === friends.length);
  const canSubmit =
    prompt.trim().length > 0 &&
    friends.length > 0 &&
    (useAllFriends || selectedFriendIds.length > 0);

  function toggleSelectAll() {
    if (allFriendsSelected) {
      setUseAllFriends(false);
      setSelectedFriendIds([]);
      return;
    }

    setUseAllFriends(true);
    setSelectedFriendIds(friends.map((friend) => friend.id));
  }

  function toggleFriend(friendId: string) {
    setUseAllFriends(false);
    setSelectedFriendIds((current) => {
      if (current.includes(friendId)) {
        return current.filter((id) => id !== friendId);
      }
      return [...current, friendId];
    });
  }

  function toggleGenre(genre: string) {
    setSelectedGenres((current) => {
      if (current.includes(genre)) {
        return current.filter((item) => item !== genre);
      }
      return [...current, genre];
    });
  }

  function addExampleFilm(item: TmdbSearchResult) {
    setExampleFilms((current) => {
      if (current.length >= MAX_PUT_ME_ON_EXAMPLE_FILMS) {
        return current;
      }

      const exists = current.some((film) => film.id === item.id && film.media_type === item.media_type);
      if (exists) {
        return current;
      }

      return [...current, item];
    });
  }

  function removeExampleFilm(item: TmdbSearchResult) {
    setExampleFilms((current) =>
      current.filter((film) => !(film.id === item.id && film.media_type === item.media_type))
    );
  }

  function handleExampleSelect(item: TmdbSearchResult | null) {
    if (!item) {
      return;
    }

    addExampleFilm(item);
    setExampleSearchOpen(false);
  }

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={handleDismiss}>
      {/* iOS: the sheet is a fixed tall height and the list scrolls above the keyboard, so nothing jumps. */}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? undefined : "height"}
        enabled={Platform.OS !== "ios"}
        style={styles.overlay}
      >
        <Pressable style={styles.backdrop} onPress={handleDismiss} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <ScrollView
            automaticallyAdjustKeyboardInsets
            bounces={false}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.content}
          >
            <View style={styles.header}>
              <View style={styles.headerCopy}>
                <Text style={styles.kicker}>Put me on</Text>
                <Text style={styles.title}>New request</Text>
              </View>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={handleClose}>
                <Text style={styles.close}>Close</Text>
              </Pressable>
            </View>

            <Text style={styles.hint}>
              Tell friends what you&apos;re in the mood for. Closes after {MAX_PUT_ME_ON_RESPONSES} films or{" "}
              {PUT_ME_ON_REQUEST_DAYS} days · {slotsLeft} slot{slotsLeft === 1 ? "" : "s"} left
            </Text>

            <View style={styles.field}>
              <TextInput
                accessibilityLabel="What you're looking for"
                placeholder="Something that will ruin me."
                placeholderTextColor={colors.subtle}
                value={prompt}
                onChangeText={setPrompt}
                multiline
                maxLength={160}
                style={styles.input}
              />
            </View>
            <Text style={styles.counter}>{prompt.trim().length}/160</Text>

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Who can put you on</Text>
              {friends.length === 0 ? (
                <Text style={styles.emptyFriends}>Add friends first to receive recommendations.</Text>
              ) : (
                <>
                  <View style={styles.friendHeaderRow}>
                    <Text style={styles.friendHint}>
                      {allFriendsSelected
                        ? `All ${friends.length} friends get a notification.`
                        : `${selectedFriendIds.length} of ${friends.length} friends get a notification.`}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={friendListOpen ? toggleSelectAll : () => setFriendListOpen(true)}
                      hitSlop={8}
                    >
                      <Text style={styles.selectAll}>
                        {!friendListOpen ? "Choose" : allFriendsSelected ? "Clear" : "Everyone"}
                      </Text>
                    </Pressable>
                  </View>
                  {friendListOpen ? (
                  <View>
                    {friends.map((friend) => {
                      const selected = allFriendsSelected || selectedFriendIds.includes(friend.id);
                      return (
                        <Pressable
                          key={friend.id}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: selected }}
                          onPress={() => toggleFriend(friend.id)}
                          style={styles.friendRow}
                        >
                          <UserAvatar profile={friend} size={28} />
                          <Text
                            style={[styles.friendName, !selected && styles.friendNameOff]}
                            numberOfLines={1}
                          >
                            @{friend.username}
                          </Text>
                          <Ionicons
                            name={selected ? "checkmark" : "add"}
                            size={18}
                            color={selected ? colors.accent : colors.muted}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                  ) : null}
                </>
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Genres · optional</Text>
              <View style={styles.chipRow}>
                {PUT_ME_ON_GENRES.map((genre) => {
                  const selected = selectedGenres.includes(genre);
                  return (
                    <Pressable
                      key={genre}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      hitSlop={6}
                      onPress={() => toggleGenre(genre)}
                      style={styles.chip}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{genre}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={[styles.section, styles.exampleSection]}>
              <Text style={styles.sectionLabel}>In the vein of · optional</Text>
              <Text style={styles.sectionHint}>Up to {MAX_PUT_ME_ON_EXAMPLE_FILMS} films that set the mood.</Text>
              <ExampleFilmSlots
                films={exampleFilms}
                maxSlots={MAX_PUT_ME_ON_EXAMPLE_FILMS}
                onAddPress={() => setExampleSearchOpen(true)}
                onRemove={removeExampleFilm}
              />
            </View>

            <View style={styles.footer}>
              <CommitButton
                label={submitting ? "Posting" : "Post request"}
                ready={!submitting && canSubmit}
                onPress={() => void handleCreate()}
              />
            </View>
          </ScrollView>
        </View>

        {exampleSearchOpen ? (
          <View style={styles.pickerOverlay}>
            <Pressable
              accessibilityLabel="Close film search"
              style={styles.pickerScrim}
              onPress={() => setExampleSearchOpen(false)}
            />
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : undefined}
              keyboardVerticalOffset={insets.top + spacing.md}
              pointerEvents="box-none"
              style={styles.pickerCenter}
            >
              <View style={styles.pickerCard}>
                <View style={styles.pickerHeader}>
                  <View style={styles.pickerHeaderCopy}>
                    <Text style={styles.kicker}>In the vein of</Text>
                    <Text style={styles.pickerTitle}>Pick a film</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={10}
                    onPress={() => setExampleSearchOpen(false)}
                  >
                    <Text style={styles.close}>Close</Text>
                  </Pressable>
                </View>

                <ScrollView
                  bounces={false}
                  keyboardShouldPersistTaps="handled"
                  nestedScrollEnabled
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.pickerBody}
                >
                  <TmdbSearch variant="send" resultsMaxHeight={360} onSelect={handleExampleSelect} />
                </ScrollView>
              </View>
            </KeyboardAvoidingView>
          </View>
        ) : null}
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
      backgroundColor: "rgba(0,0,0,0.72)"
    },
    sheet: {
      backgroundColor: colors.background,
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      ...(Platform.OS === "ios" ? { height: "92%" as const } : { maxHeight: "92%" as const })
    },
    content: {
      flexGrow: 1,
      gap: spacing.lg,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md
    },
    header: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: spacing.md,
      justifyContent: "space-between"
    },
    headerCopy: {
      flex: 1,
      gap: 4,
      minWidth: 0
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    title: {
      ...type.display,
      color: colors.text,
      fontSize: 22,
      lineHeight: 26
    },
    close: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13
    },
    pickerOverlay: {
      ...StyleSheet.absoluteFill,
      alignItems: "center",
      justifyContent: "center",
      zIndex: 20
    },
    pickerScrim: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.62)"
    },
    pickerCenter: {
      alignItems: "center",
      justifyContent: "center",
      maxHeight: "82%",
      paddingHorizontal: spacing.md,
      width: "100%"
    },
    pickerCard: {
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: StyleSheet.hairlineWidth,
      maxHeight: "100%",
      overflow: "hidden",
      width: "100%"
    },
    pickerHeader: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md
    },
    pickerHeaderCopy: {
      flex: 1,
      gap: 4
    },
    pickerTitle: {
      ...type.display,
      color: colors.text,
      fontSize: 20,
      lineHeight: 24
    },
    pickerBody: {
      gap: spacing.md,
      padding: spacing.md
    },
    footer: {
      marginTop: "auto"
    },
    exampleSection: {
      overflow: "visible"
    },
    hint: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    field: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      paddingBottom: spacing.sm
    },
    input: {
      ...type.quote,
      color: colors.text,
      fontSize: 19,
      lineHeight: 27,
      minHeight: 64,
      padding: 0,
      textAlignVertical: "top"
    },
    counter: {
      color: colors.muted,
      fontSize: 11,
      marginTop: -spacing.sm,
      textAlign: "right"
    },
    section: {
      gap: spacing.sm
    },
    sectionLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: "uppercase"
    },
    sectionHint: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 16,
      marginTop: -spacing.xs
    },
    emptyFriends: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    friendHeaderRow: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between"
    },
    friendHint: {
      color: colors.muted,
      fontSize: 12
    },
    selectAll: {
      color: colors.accent,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    friendRow: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      minHeight: 44
    },
    friendName: {
      ...type.uiMedium,
      color: colors.text,
      flex: 1,
      fontSize: 14
    },
    friendNameOff: {
      color: colors.muted
    },
    chipRow: {
      columnGap: spacing.md,
      flexDirection: "row",
      flexWrap: "wrap",
      rowGap: spacing.sm
    },
    chip: {
      paddingVertical: 2
    },
    chipText: {
      color: colors.muted,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    chipTextSelected: {
      color: colors.accent,
      textDecorationLine: "underline"
    }
  });
}
