import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../AppText";
import {
  CANON_RANKING_LIST_TYPE,
  DEFAULT_RANKING_LIST_TYPE,
  GENRE_RANKING_LIST_TYPES,
  isCustomRankingListType,
  isPresetRankingListType,
  rankingListLabel,
  type RankingListType
} from "../../lib/rankingListTypes";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import { spacing, type } from "../../theme";
import type { UserRankingListMeta } from "../../types";

type RankingsListTypePickerProps = {
  value?: RankingListType;
  customLists?: UserRankingListMeta[];
  onChange: (listType: RankingListType) => void;
  onCreateList?: (name: string) => Promise<void>;
  onDeleteList?: (listType: RankingListType) => Promise<void>;
  readOnly?: boolean;
};

export function RankingsListTypePicker({
  value = DEFAULT_RANKING_LIST_TYPE,
  customLists = [],
  onChange,
  onCreateList,
  onDeleteList,
  readOnly = false
}: RankingsListTypePickerProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createName, setCreateName] = useState("");
  const [busy, setBusy] = useState(false);
  const label = rankingListLabel(value, customLists);

  function close() {
    setOpen(false);
    setCreating(false);
    setCreateName("");
  }

  function selectOption(listType: RankingListType) {
    onChange(listType);
    close();
  }

  async function submitCreate() {
    if (!onCreateList) {
      return;
    }

    setBusy(true);
    try {
      await onCreateList(createName);
      setCreating(false);
      setCreateName("");
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete() {
    if (!onDeleteList) {
      return;
    }

    const listLabel = rankingListLabel(value, customLists);
    const isCustom = isCustomRankingListType(value);
    const title = isCustom ? `Delete "${listLabel}"?` : `Clear "${listLabel}" rankings?`;
    const message = isCustom
      ? "This removes the list and all films in it."
      : "This removes every film from this preset list. The list stays available if you want to rebuild it.";

    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel" },
      {
        text: isCustom ? "Delete" : "Clear",
        style: "destructive",
        onPress: () => {
          setBusy(true);
          void onDeleteList(value)
            .then(() => {
              close();
            })
            .finally(() => {
              setBusy(false);
            });
        }
      }
    ]);
  }

  const canManageSelected =
    !readOnly && onDeleteList && (isCustomRankingListType(value) || isPresetRankingListType(value));

  return (
    <>
      <Pressable accessibilityRole="button" hitSlop={6} onPress={() => setOpen(true)} style={styles.trigger}>
        <Text style={styles.triggerText}>({label})</Text>
        <Ionicons name="chevron-down" size={12} color={colors.accent} />
      </Pressable>

      <Modal animationType="slide" transparent visible={open} onRequestClose={close}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.keyboard}
        >
          <View style={styles.frame}>
            <Pressable accessibilityLabel="Close list picker" onPress={close} style={styles.backdrop} />

            <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
              <View style={styles.handle} />

              <View style={styles.header}>
                <Text style={styles.sheetTitle}>Top 10</Text>
                <Pressable hitSlop={8} onPress={close}>
                  <Text style={styles.close}>Close</Text>
                </Pressable>
              </View>

              <ScrollView
                bounces={false}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={styles.listScroll}
              >
                <Text style={styles.sectionLabel}>Canon</Text>
                <Pressable
                  onPress={() => selectOption(CANON_RANKING_LIST_TYPE.id)}
                  style={[styles.canonRow, value === CANON_RANKING_LIST_TYPE.id && styles.canonRowSelected]}
                >
                  <Text
                    style={[
                      styles.canonText,
                      value === CANON_RANKING_LIST_TYPE.id && styles.canonTextSelected
                    ]}
                  >
                    {CANON_RANKING_LIST_TYPE.label}
                  </Text>
                  {value === CANON_RANKING_LIST_TYPE.id ? (
                    <Ionicons name="checkmark" size={14} color={colors.accent} />
                  ) : null}
                </Pressable>

                <Text style={styles.sectionLabel}>Genres</Text>
                <View style={styles.chipWrap}>
                  {GENRE_RANKING_LIST_TYPES.map((option) => {
                    const selected = option.id === value;
                    return (
                      <Pressable
                        key={option.id}
                        onPress={() => selectOption(option.id)}
                        style={[styles.chip, selected && styles.chipSelected]}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                {customLists.length > 0 ? (
                  <>
                    <Text style={styles.sectionLabel}>Custom</Text>
                    {customLists.map((list) => {
                      const selected = list.list_type === value;
                      return (
                        <Pressable
                          key={list.list_type}
                          onPress={() => selectOption(list.list_type)}
                          style={[styles.billRow, selected && styles.billRowSelected]}
                        >
                          <Text style={[styles.billText, selected && styles.billTextSelected]}>{list.name}</Text>
                          {selected ? <Ionicons name="checkmark" size={14} color={colors.accent} /> : null}
                        </Pressable>
                      );
                    })}
                  </>
                ) : null}
              </ScrollView>

              {!readOnly && onCreateList ? (
                creating ? (
                  <View style={styles.composer}>
                    <TextInput
                      autoFocus
                      editable={!busy}
                      onChangeText={setCreateName}
                      onSubmitEditing={() => {
                        if (createName.trim()) {
                          void submitCreate();
                        }
                      }}
                      placeholder="Mind-benders, comfort movies…"
                      placeholderTextColor={colors.subtle}
                      returnKeyType="done"
                      style={styles.createInput}
                      value={createName}
                    />
                    <View style={styles.composerActions}>
                      <Pressable
                        disabled={busy}
                        onPress={() => {
                          setCreating(false);
                          setCreateName("");
                        }}
                        style={styles.composerButton}
                      >
                        <Text style={styles.composerCancel}>Cancel</Text>
                      </Pressable>
                      <Pressable
                        disabled={busy || !createName.trim()}
                        onPress={() => void submitCreate()}
                        style={[styles.composerButton, styles.composerSubmit]}
                      >
                        <Text style={styles.composerSubmitText}>{busy ? "Creating..." : "Create ranking"}</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => {
                      setCreateName("");
                      setCreating(true);
                    }}
                    style={styles.createTrigger}
                  >
                    <Ionicons name="add" size={14} color={colors.accent} />
                    <Text style={styles.createTriggerText}>New ranking</Text>
                  </Pressable>
                )
              ) : null}

              {canManageSelected ? (
                <Pressable disabled={busy} onPress={confirmDelete} style={styles.deleteTrigger}>
                  {busy ? (
                    <ActivityIndicator color={colors.accent} size="small" />
                  ) : (
                    <>
                      <Ionicons
                        name={isCustomRankingListType(value) ? "trash-outline" : "close-circle-outline"}
                        size={14}
                        color={colors.muted}
                      />
                      <Text style={styles.deleteTriggerText}>
                        {isCustomRankingListType(value) ? "Delete this ranking" : "Clear this ranking"}
                      </Text>
                    </>
                  )}
                </Pressable>
              ) : null}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    trigger: {
      alignItems: "center",
      flexDirection: "row",
      gap: 2
    },
    triggerText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 11,
      letterSpacing: 0.2,
      textTransform: "lowercase"
    },
    keyboard: {
      flex: 1
    },
    frame: {
      flex: 1,
      justifyContent: "flex-end"
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: "rgba(0,0,0,0.72)"
    },
    sheet: {
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderTopLeftRadius: 18,
      borderTopRightRadius: 18,
      borderTopWidth: 1,
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm
    },
    handle: {
      alignSelf: "center",
      backgroundColor: colors.border,
      borderRadius: 99,
      height: 3,
      marginBottom: 2,
      width: 36
    },
    header: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between"
    },
    sheetTitle: {
      ...type.display,
      color: colors.text,
      fontSize: 22,
      letterSpacing: 0.4
    },
    close: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 12,
      paddingTop: 2
    },
    listScroll: {
      flexGrow: 0,
      maxHeight: 280
    },
    sectionLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 9,
      letterSpacing: 1.6,
      marginTop: spacing.sm,
      marginBottom: spacing.xs,
      textTransform: "uppercase"
    },
    canonRow: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: 2,
      borderWidth: 1,
      flexDirection: "row",
      justifyContent: "space-between",
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm
    },
    canonRowSelected: {
      borderColor: colors.accent
    },
    canonText: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 14,
      textTransform: "lowercase"
    },
    canonTextSelected: {
      color: colors.accent
    },
    chipWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.xs
    },
    chip: {
      borderColor: colors.border,
      borderRadius: 2,
      borderWidth: 1,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5
    },
    chipSelected: {
      backgroundColor: colors.text,
      borderColor: colors.text
    },
    chipText: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 12,
      textTransform: "lowercase"
    },
    chipTextSelected: {
      color: colors.background
    },
    billRow: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      paddingVertical: 7
    },
    billRowSelected: {
      borderBottomColor: colors.accent,
      borderBottomWidth: StyleSheet.hairlineWidth
    },
    billText: {
      ...type.ui,
      color: colors.text,
      fontSize: 14
    },
    billTextSelected: {
      ...type.uiMedium,
      color: colors.accent
    },
    createTrigger: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: 2,
      borderStyle: "dashed",
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.xs,
      justifyContent: "center",
      paddingVertical: spacing.sm
    },
    createTriggerText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 12,
      letterSpacing: 0.3
    },
    composer: {
      borderColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      gap: spacing.sm,
      paddingTop: spacing.sm
    },
    createInput: {
      ...type.ui,
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 2,
      borderWidth: 1,
      color: colors.text,
      fontSize: 15,
      paddingHorizontal: spacing.sm,
      paddingVertical: 10
    },
    composerActions: {
      flexDirection: "row",
      gap: spacing.sm,
      justifyContent: "flex-end"
    },
    composerButton: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs
    },
    composerSubmit: {
      backgroundColor: colors.text,
      borderRadius: 2
    },
    composerCancel: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 12
    },
    composerSubmitText: {
      ...type.uiMedium,
      color: colors.background,
      fontSize: 12
    },
    deleteTrigger: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.xs,
      justifyContent: "center",
      minHeight: 28,
      paddingBottom: spacing.xs
    },
    deleteTriggerText: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11
    }
  });
}
