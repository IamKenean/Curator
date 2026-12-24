import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../src/components/AppText";
import { EmptyState } from "../src/components/EmptyState";
import { HouseLights } from "../src/components/HouseLights";
import { Screen } from "../src/components/Screen";
import { BackTopBar } from "../src/components/TabTopBar";
import { showError } from "../src/components/Toast";
import { UserAvatar } from "../src/components/UserAvatar";
import { getBlockedPeople, unblockUser } from "../src/lib/moderation";
import { useAuth } from "../src/providers/AuthProvider";
import { useTheme } from "../src/providers/ThemeProvider";
import type { ColorScheme } from "../src/theme";
import { spacing, type } from "../src/theme";
import type { UserProfile } from "../src/types";

/** The only way back to someone you blocked: search hides them. */
export default function BlockedScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user } = useAuth();
  const userId = user?.id;
  const [people, setPeople] = useState<UserProfile[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      return;
    }
    let active = true;
    getBlockedPeople(userId)
      .then((loaded) => active && setPeople(loaded))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [userId]);

  async function unblock(person: UserProfile) {
    setBusyId(person.id);
    try {
      await unblockUser(person.id);
      setPeople((current) => current?.filter((entry) => entry.id !== person.id) ?? null);
    } catch (error) {
      showError("Could not unblock", (error as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Screen
      edges={["left", "right", "bottom"]}
      header={<BackTopBar title="Blocked people" />}
      contentContainerStyle={styles.content}
    >
      {failed ? (
        <EmptyState title="Couldn't load this" body="Check your internet, then open this page again." />
      ) : !people ? (
        <HouseLights />
      ) : people.length === 0 ? (
        <EmptyState title="No one blocked" body="To block someone, open their profile and tap the three dots." />
      ) : (
        <>
          <Text style={styles.hint}>Unblocking doesn&apos;t make you friends again.</Text>
          {people.map((person) => (
            <View key={person.id} style={styles.row}>
              <UserAvatar profile={person} size={36} />
              <Text numberOfLines={1} style={styles.name}>
                @{person.username}
              </Text>
              <Pressable
                accessibilityLabel={`Unblock @${person.username}`}
                accessibilityRole="button"
                disabled={busyId !== null}
                hitSlop={12}
                onPress={() => void unblock(person)}
                style={({ pressed }) => (pressed || busyId === person.id) && styles.pressed}
              >
                <Text style={styles.unblock}>Unblock</Text>
              </Pressable>
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    content: {
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md
    },
    hint: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    row: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md,
      minHeight: 44
    },
    name: {
      ...type.uiMedium,
      color: colors.text,
      flex: 1,
      fontSize: 15
    },
    unblock: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 14
    },
    pressed: {
      opacity: 0.6
    }
  });
}
