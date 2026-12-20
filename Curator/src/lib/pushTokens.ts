import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { supabase } from "./supabase";

/** The token this phone last registered, so sign-out can remove exactly that one. */
const TOKEN_KEY = "@curator/push_token";

function expoProjectId(): string | undefined {
  const fromConfig = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  return fromConfig ?? Constants.easConfig?.projectId;
}

/**
 * Registers this phone for server pushes (recommendations, Put Me On, new friends).
 * Does nothing without notification permission, on a simulator, or before push-notifications.sql has run.
 */
export async function registerPushToken(): Promise<void> {
  if (Platform.OS === "web" || !Device.isDevice) {
    return;
  }

  try {
    const settings = await Notifications.getPermissionsAsync();
    const allowed = settings.granted || settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
    if (!allowed) {
      return;
    }

    const projectId = expoProjectId();
    if (!projectId) {
      console.warn("Push registration skipped: no EAS project id");
      return;
    }

    const value = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    const { error } = await supabase.rpc("register_push_token", { p_token: value, p_platform: Platform.OS });
    if (error) {
      console.warn("Push registration skipped:", error.message);
      return;
    }

    await AsyncStorage.setItem(TOKEN_KEY, value);
  } catch (error) {
    console.warn("Push registration skipped:", (error as Error).message);
  }
}

/** Stops pushes to this phone. Call while still signed in. */
export async function unregisterPushToken(): Promise<void> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) {
    return;
  }

  try {
    await supabase.rpc("unregister_push_token", { p_token: token });
  } catch {
    // Signed out or offline: the server prunes the token once Expo reports it gone.
  }
  await AsyncStorage.removeItem(TOKEN_KEY);
}
