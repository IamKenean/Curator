import { Redirect } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../src/components/AppText";
import { HouseLights } from "../src/components/HouseLights";
import { useAuth } from "../src/providers/AuthProvider";
import { useTheme } from "../src/providers/ThemeProvider";
import type { ColorScheme } from "../src/theme/colorSchemes";
import { spacing } from "../src/theme";

export default function Index() {
  const { session, loading } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    if (!loading) {
      setShowHelp(false);
      return;
    }

    const timer = setTimeout(() => setShowHelp(true), 12000);
    return () => clearTimeout(timer);
  }, [loading]);

  if (loading) {
    return (
      <View style={styles.loading}>
        <HouseLights />
        {showHelp ? (
          <Text style={styles.help}>
            Still loading? Check your internet connection, then force-quit and reopen the app.
          </Text>
        ) : null}
      </View>
    );
  }

  return <Redirect href={session ? "/(tabs)" : "/auth/sign-in"} />;
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    loading: {
      alignItems: "center",
      backgroundColor: colors.background,
      flex: 1,
      gap: spacing.md,
      justifyContent: "center",
      padding: spacing.xl
    },
    help: {
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20,
      textAlign: "center"
    }
  });
}
