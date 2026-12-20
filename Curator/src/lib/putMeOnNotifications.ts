import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "./supabase";

// Put Me On request pushes are sent by the server (supabase/push-notifications.sql) to the
// friends a request is aimed at. This file only holds the on/off setting, which lives on the
// user's row (users.push_put_me_on) so the server can respect it.

const PREF_KEY_PREFIX = "curator.settings.putMeOnRequestNotifs";
// Left over from the old on-device queue; cleared on sign-out.
const LEGACY_KEY_PREFIXES = ["curator.putMeOnNotifs.pending", "curator.putMeOnNotifs.delivered"];

function prefKey(userId: string) {
  return `${PREF_KEY_PREFIX}:${userId}`;
}

export async function getPutMeOnRequestNotificationsEnabled(userId: string) {
  const { data, error } = await supabase.from("users").select("push_put_me_on").eq("id", userId).maybeSingle();
  if (!error && data && typeof data.push_put_me_on === "boolean") {
    return data.push_put_me_on;
  }

  // Before push-notifications.sql has run: fall back to the setting saved on this phone.
  const raw = await AsyncStorage.getItem(prefKey(userId));
  return raw === null ? true : raw === "true";
}

export async function setPutMeOnRequestNotificationsEnabled(userId: string, enabled: boolean) {
  await AsyncStorage.setItem(prefKey(userId), enabled ? "true" : "false");
  const { error } = await supabase.from("users").update({ push_put_me_on: enabled }).eq("id", userId);
  if (error) {
    console.warn("Put Me On notification setting not saved to account:", error.message);
  }
}

export async function clearPutMeOnNotificationStateForSignOut(userId: string) {
  await Promise.all([
    AsyncStorage.removeItem(prefKey(userId)),
    ...LEGACY_KEY_PREFIXES.map((prefix) => AsyncStorage.removeItem(`${prefix}:${userId}`))
  ]);
}
