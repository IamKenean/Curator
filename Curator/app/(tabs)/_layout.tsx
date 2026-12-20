import { Ionicons } from "@expo/vector-icons";
import { Redirect, Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { ActivityIndicator, StyleSheet, View, type ColorValue } from "react-native";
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
  const { loading, session } = useAuth();
  const { colors } = useTheme();

  if (loading) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/auth/sign-in" />;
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
