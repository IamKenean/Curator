import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { spacing, type } from "../theme";
import { TextAction } from "./TextAction";

type InviteFriendsCardProps = {
  onInvite: () => void;
};

export function InviteFriendsCard({ onInvite }: InviteFriendsCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>No friends yet</Text>
      <Text style={styles.body}>
        Your Journal fills up when you and friends complete recommendations. Add someone to start
        calibrating taste together.
      </Text>
      <TextAction label="Add a friend" onPress={onInvite} style={styles.action} />
    </View>
  );
}

/** Open on the page like the rest of the theater: display title, quiet accent action, no box. */
function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      alignItems: "flex-start",
      gap: spacing.sm,
      paddingVertical: spacing.lg
    },
    title: {
      ...type.display,
      color: colors.text,
      fontSize: 18,
      letterSpacing: 0.3
    },
    body: {
      ...type.ui,
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20
    },
    action: {
      marginTop: -spacing.xs
    }
  });
}
