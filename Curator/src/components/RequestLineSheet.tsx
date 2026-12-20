import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Text } from "./AppText";
import { CommitButton } from "./CommitButton";
import { SheetFrame } from "./SheetFrame";
import { showError, showToast } from "./Toast";
import { supabase } from "../lib/supabase";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";

const TITLE_MAX = 120;
const LINE_MAX = 300;

type RequestLineSheetProps = {
  visible: boolean;
  onClose: () => void;
};

/** Ask for a film's line on the splash screen, optionally with the exact line. Saved to quote_requests. */
export function RequestLineSheet({ visible, onClose }: RequestLineSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [title, setTitle] = useState("");
  const [line, setLine] = useState("");
  const [sending, setSending] = useState(false);

  async function submit() {
    const cleanTitle = title.trim();
    const cleanLine = line.trim();
    if (!cleanTitle) {
      return;
    }
    setSending(true);
    try {
      const { error } = await supabase.from("quote_requests").insert({ title: cleanTitle, line: cleanLine || null });
      if (error) {
        const missing = error.code === "42P01" || /quote_requests/.test(error.message);
        throw new Error(missing ? "Requests aren't open yet. Try again after the next update." : error.message);
      }
      setTitle("");
      setLine("");
      onClose();
      showToast("Request sent", `We'll look at ${cleanTitle} for a future splash.`);
    } catch (error) {
      showError("Could not send request", (error as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <SheetFrame visible={visible} kicker="Splash" title="Request a line" onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text style={styles.hint}>
          Name a film or show you want on the splash screen. Add the line if you have one in mind.
        </Text>
        <View style={styles.field}>
          <Text style={styles.label}>Film or show</Text>
          <TextInput
            autoFocus
            maxLength={TITLE_MAX}
            placeholder="Paris, Texas"
            placeholderTextColor={colors.subtle}
            returnKeyType="next"
            value={title}
            onChangeText={setTitle}
            style={styles.input}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>The line (optional)</Text>
          <TextInput
            multiline
            maxLength={LINE_MAX}
            placeholder="As it's said in the film"
            placeholderTextColor={colors.subtle}
            value={line}
            onChangeText={setLine}
            style={[styles.input, styles.lineInput]}
          />
        </View>
        <CommitButton
          label={sending ? "Sending" : "Send request"}
          ready={!sending && Boolean(title.trim())}
          onPress={() => void submit()}
        />
      </ScrollView>
    </SheetFrame>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    content: {
      gap: spacing.lg,
      paddingBottom: spacing.md
    },
    hint: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    field: {
      gap: 2
    },
    label: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    input: {
      ...type.ui,
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      color: colors.text,
      fontSize: 15,
      paddingHorizontal: 0,
      paddingVertical: spacing.sm
    },
    lineInput: {
      ...type.quote,
      fontSize: 16,
      minHeight: 64,
      textAlignVertical: "top"
    }
  });
}
