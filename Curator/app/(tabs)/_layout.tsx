import { Ionicons } from "@expo/vector-icons";
import { Redirect, Tabs } from "expo-router";
import { useEffect, useState, type ComponentProps } from "react";
import { StyleSheet, View, type ColorValue } from "react-native";
import { needsOnboarding } from "../../src/lib/onboarding";
import { HouseLights } from "../../src/components/HouseLights";
import { useAuth } from "../../src/providers/AuthProvider";
import { useTheme } from "../../src/providers/ThemeProvider";
import { fonts } from "../../src/theme";

type IoniconName = ComponentProps<typeof Ionicons>["name"];
type IoniconColor = ComponentProps<typeof Ionicons>["color"];

const TAB_ICON_SIZE = 22;

/** Outline when idle, filled when selected. Color comes from the tab bar tint. */
function tabIcon(idle: IoniconName, active: IoniconName) {
  return function TabIcon({ focused, color }: { focused: boolean; color: ColorValue }) {
    return <Ionicons name={focused ? active : idle} size={TAB_ICON_SIZE} color={color as IoniconColor} />;
  };
}

function ThemedTabs() {
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        lazy: false,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily: fonts.uiMedium, fontWeight: "400" },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: {
          fontFamily: fonts.uiMedium,
          fontSize: 11,
          fontWeight: "400"
        },
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border
        }
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ headerShown: false, tabBarLabel: "Home", tabBarIcon: tabIcon("home-outline", "home") }}
      />
      <Tabs.Screen
        name="friends"
        options={{ headerShown: false, tabBarLabel: "Friends", tabBarIcon: tabIcon("people-outline", "people") }}
      />
      <Tabs.Screen
        name="search"
        options={{ headerShown: false, tabBarLabel: "Put Me On", tabBarIcon: tabIcon("film-outline", "film") }}
      />
      <Tabs.Screen
        name="send"
        options={{ headerShown: false, tabBarLabel: "Send", tabBarIcon: tabIcon("paper-plane-outline", "paper-plane") }}
      />
      <Tabs.Screen
        name="profile"
        options={{ headerShown: false, tabBarLabel: "Profile", tabBarIcon: tabIcon("person-outline", "person") }}
      />
    </Tabs>
  );
}

export default function TabsLayout() {
  const { loading, session, profile } = useAuth();
  const { colors } = useTheme();
  // If the profile never arrives (bad network), stop waiting after a few seconds rather than spin forever.
  const [gaveUpWaiting, setGaveUpWaiting] = useState(false);
  const waitingForProfile = Boolean(session) && !profile;
  useEffect(() => {
    if (!waitingForProfile) {
      return;
    }
    const timer = setTimeout(() => setGaveUpWaiting(true), 8000);
    return () => clearTimeout(timer);
  }, [waitingForProfile]);

  // Hold the tabs (which all load at once) until the profile is in and onboarding is done,
  // so a brand new account doesn't fire every tab's requests mid sign-up.
  if (loading || (waitingForProfile && !gaveUpWaiting)) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <HouseLights />
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/auth/sign-in" />;
  }

  if (needsOnboarding(profile)) {
    return <Redirect href="/onboarding" />;
  }

  return <ThemedTabs />;
}

const styles = StyleSheet.create({
  loading: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center"
  }
});
