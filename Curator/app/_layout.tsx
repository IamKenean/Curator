import "react-native-gesture-handler";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthRouteGuard } from "../src/components/AuthRouteGuard";
import { ConfigErrorScreen } from "../src/components/ConfigErrorScreen";
import { SplashGate } from "../src/components/SplashGate";
import { ToastHost } from "../src/components/Toast";
import { getBlockingEnvIssues } from "../src/lib/env";
import { AuthProvider } from "../src/providers/AuthProvider";
import { FontProvider } from "../src/providers/FontProvider";
import { MockDataProvider } from "../src/providers/MockDataProvider";
import { NotificationProvider } from "../src/providers/NotificationProvider";
import { ThemeProvider, useTheme } from "../src/providers/ThemeProvider";
import { luminance } from "../src/lib/colorUtils";
import { fonts } from "../src/theme";

function ThemedStack() {
  const { colors } = useTheme();
  const statusBarStyle = luminance(colors.background) > 0.45 ? "dark" : "light";

  return (
    <>
      <StatusBar style={statusBarStyle} />
      <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily: fonts.uiMedium, fontWeight: "400" },
        contentStyle: { backgroundColor: colors.background }
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="auth/sign-in" options={{ headerShown: false }} />
      <Stack.Screen name="auth/sign-up" options={{ headerShown: false }} />
      <Stack.Screen name="auth/reset" options={{ headerShown: false }} />
      <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="sent" options={{ headerShown: false }} />
      <Stack.Screen name="rated" options={{ headerShown: false }} />
      <Stack.Screen name="lines" options={{ headerShown: false }} />
      <Stack.Screen name="credits" options={{ headerShown: false }} />
      <Stack.Screen name="blocked" options={{ headerShown: false }} />
      <Stack.Screen name="responses" options={{ headerShown: false }} />
      <Stack.Screen name="category/[slug]" options={{ headerShown: false }} />
      <Stack.Screen name="list/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="user/[id]" options={{ headerShown: false }} />
    </Stack>
    </>
  );
}

export default function RootLayout() {
  const configIssues = getBlockingEnvIssues();

  if (configIssues.length > 0) {
    return (
      <GestureHandlerRootView style={styles.root}>
        <StatusBar style="light" />
        <ConfigErrorScreen />
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <FontProvider>
          <ThemeProvider>
            <AuthProvider>
              <AuthRouteGuard />
              <SplashGate>
                <MockDataProvider>
                  <NotificationProvider>
                    <ThemedStack />
                    <ToastHost />
                  </NotificationProvider>
                </MockDataProvider>
              </SplashGate>
            </AuthProvider>
          </ThemeProvider>
        </FontProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  }
});
