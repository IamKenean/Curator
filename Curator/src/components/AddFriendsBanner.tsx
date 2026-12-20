import { Ionicons } from "@expo/vector-icons";
import { useMemo, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { shareCuratorInvite } from "../lib/invite";
import { useAuth } from "../providers/AuthProvider";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme";
import { fonts, spacing } from "../theme";
import { Button } from "./Button";

type AddFriendsBannerProps = {
  onAddFriends: () => void;
};

export function AddFriendsBanner({ onAddFriends }: AddFriendsBannerProps) {
  const { profile } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.card}>
      <View style={styles.copy}>
        <View style={styles.labelRow}>
          <Ionicons name="people-outline" size={16} color={colors.accent} />
          <Text style={styles.eyebrow}>Following unlocks Curator</Text>
        </View>
        <Text style={styles.title}>Find people to see real recommendations</Text>
        <Text style={styles.body}>
          Your feed fills up when people you follow send picks, rate titles, and build trust with you.
        </Text>
      </View>
      <View style={styles.actions}>
        <Button title="Find people" onPress={onAddFriends} style={styles.action} />
        <Button
          title="Invite"
          variant="secondary"
          icon="share-outline"
          onPress={() => void shareCuratorInvite(profile?.username)}
          style={styles.action}
        />
      </View>
    </View>
  );
}

export function DimmedFeedOverlay({ children, dimmed }: { children: ReactNode; dimmed: boolean }) {
  if (!dimmed) {
    return <>{children}</>;
  }

  return (
    <View style={overlayStyles.wrap} pointerEvents="box-none">
      <View style={overlayStyles.content} pointerEvents="none">
        {children}
      </View>
    </View>
  );
}

const overlayStyles = StyleSheet.create({
  wrap: {
    position: "relative"
  },
  content: {
    opacity: 0.38
  }
});

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderColor: colors.accent,
      borderRadius: 16,
      borderWidth: 1,
      gap: spacing.md,
      padding: spacing.md
    },
    copy: {
      gap: spacing.xs
    },
    labelRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.xs
    },
    eyebrow: {
      color: colors.accent,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    title: {
      color: colors.text,
      fontSize: 18,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    body: {
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20
    },
    actions: {
      flexDirection: "row",
      gap: spacing.sm
    },
    action: {
      flex: 1
    }
  });
}
