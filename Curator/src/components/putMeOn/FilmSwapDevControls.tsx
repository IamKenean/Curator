import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import { SHOW_DEV_FEATURES } from "../../lib/betaFeatures";
import { devMatchWithSwapBot, devSwapBotReplyPutMeOn, devSwapBotRespond } from "../../lib/filmSwapBot";
import { devLeaveFilmSwap, type FilmSwapState } from "../../lib/filmSwaps";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../providers/AuthProvider";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import { spacing } from "../../theme";

type FilmSwapDevControlsProps = {
  state: FilmSwapState | null;
  onChanged: () => void;
};

function describeState(state: FilmSwapState | null) {
  if (!state) {
    return "Not loaded";
  }
  if (!state.backendReady) {
    return "Backend missing";
  }
  if (state.swap) {
    return `${state.swap.status} with @${state.swap.partner.username}`;
  }
  if (state.paused) {
    return "Left · join from inbox";
  }
  return state.queued ? "In the pool" : "Out of the pool";
}

export function FilmSwapDevControls({ state, onChanged }: FilmSwapDevControlsProps) {
  const { user, profile, refreshProfile } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [busy, setBusy] = useState(false);

  if (!SHOW_DEV_FEATURES || !user) {
    return null;
  }

  const userId = user.id;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
      onChanged();
    } catch (error) {
      Alert.alert("Dev action failed", (error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function redoOnboarding() {
    const { error } = await supabase.from("users").update({ onboarded_at: null }).eq("id", userId);
    if (error) {
      throw new Error(error.message);
    }
    await refreshProfile();
  }

  const actions: { label: string; onPress: () => Promise<void> }[] = [
    { label: "Leave & reset", onPress: () => devLeaveFilmSwap(userId) },
    { label: "Redo onboarding", onPress: redoOnboarding },
    { label: "Match bot", onPress: () => devMatchWithSwapBot(userId, profile?.swap_picks ?? []) },
    { label: "Bot rates", onPress: () => devSwapBotRespond("rate") },
    { label: "Bot saves", onPress: () => devSwapBotRespond("save") },
    { label: "Bot seen all", onPress: () => devSwapBotRespond("seen_all") },
    { label: "Bot recs PMO", onPress: devSwapBotReplyPutMeOn }
  ];

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Swap dev</Text>
        {busy ? <ActivityIndicator color={colors.accent} size="small" /> : <Text style={styles.state}>{describeState(state)}</Text>}
      </View>
      <View style={styles.actions}>
        {actions.map((action) => (
          <Pressable
            key={action.label}
            disabled={busy}
            onPress={() => void run(action.onPress)}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <Text style={styles.actionText}>{action.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      borderColor: colors.border,
      borderRadius: 14,
      borderStyle: "dashed",
      borderWidth: 1,
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    header: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between"
    },
    title: {
      color: colors.muted,
      fontSize: 10,
      fontWeight: "800",
      letterSpacing: 0.6,
      textTransform: "uppercase"
    },
    state: {
      color: colors.text,
      fontSize: 11,
      fontWeight: "700"
    },
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.xs
    },
    action: {
      borderColor: colors.border,
      borderRadius: 8,
      borderWidth: 1,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5
    },
    actionText: {
      color: colors.muted,
      fontSize: 10,
      fontWeight: "800",
      letterSpacing: 0.4,
      textTransform: "uppercase"
    },
    pressed: {
      opacity: 0.8
    }
  });
}
