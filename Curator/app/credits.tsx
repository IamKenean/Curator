import { Image } from "expo-image";
import { useMemo } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../src/components/AppText";
import { Screen } from "../src/components/Screen";
import { BackTopBar } from "../src/components/TabTopBar";
import { useTheme } from "../src/providers/ThemeProvider";
import type { ColorScheme } from "../src/theme";
import { spacing, type } from "../src/theme";

const tmdbLogo = require("../assets/images/tmdb-logo.png");

/** TMDB requires its unaltered logo and this exact notice, with the logo less prominent than Curator's name. */
export default function CreditsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Screen edges={["left", "right", "bottom"]} header={<BackTopBar title="Credits" />} contentContainerStyle={styles.content}>
      <View style={styles.marquee}>
        <Text style={styles.wordmark}>Curator</Text>
        <View style={styles.rule} />
      </View>

      <View style={styles.credit}>
        <Text style={styles.kicker}>Film data and images</Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="TMDB. Opens themoviedb.org"
          hitSlop={16}
          onPress={() => void Linking.openURL("https://www.themoviedb.org").catch(() => undefined)}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Image contentFit="contain" source={tmdbLogo} style={styles.logo} />
        </Pressable>
        <Text style={styles.notice}>This product uses the TMDB API but is not endorsed or certified by TMDB.</Text>
      </View>
    </Screen>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    content: {
      alignItems: "center",
      gap: spacing.xl * 2,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.xl * 2
    },
    marquee: {
      alignItems: "center",
      gap: spacing.md
    },
    wordmark: {
      ...type.display,
      color: colors.text,
      fontSize: 28,
      letterSpacing: 8,
      textAlign: "center",
      textTransform: "uppercase"
    },
    rule: {
      backgroundColor: colors.accent,
      height: 2,
      width: 28
    },
    credit: {
      alignItems: "center",
      gap: spacing.md
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    logo: {
      height: 16,
      width: 123
    },
    notice: {
      ...type.ui,
      color: colors.text,
      fontSize: 14,
      lineHeight: 20,
      maxWidth: 300,
      textAlign: "center"
    },
    pressed: {
      opacity: 0.6
    }
  });
}
