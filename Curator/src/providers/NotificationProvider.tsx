import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { createContext, useContext, useEffect, type PropsWithChildren } from "react";
import { AppState } from "react-native";
import {
  configureNotifications,
  ensureNotificationPermissions,
  syncInboxNotifications,
  type InboxNotificationItem
} from "../lib/notifications";
import { registerPushToken } from "../lib/pushTokens";
import { getIncomingPendingRecommendations } from "../lib/recommendations";
import { supabase } from "../lib/supabase";
import { useAuth } from "./AuthProvider";

async function attachSenderProfile(recommendation: InboxNotificationItem): Promise<InboxNotificationItem> {
  if (recommendation.from_user?.username) {
    return recommendation;
  }

  const { data } = await supabase.from("users").select("*").eq("id", recommendation.from_user_id).maybeSingle();
  return {
    ...recommendation,
    from_user: data ?? recommendation.from_user
  };
}

async function syncPendingInboxNotifications(userId: string) {
  try {
    const pending = await getIncomingPendingRecommendations(userId);
    const withSenders = await Promise.all(pending.map((item) => attachSenderProfile(item)));
    await syncInboxNotifications(withSenders);
  } catch (error) {
    console.warn("Notification sync skipped:", (error as Error).message);
  }
}

const NotificationContext = createContext({ ready: false });

export function NotificationProvider({ children }: PropsWithChildren) {
  const router = useRouter();
  const { user } = useAuth();

  useEffect(() => {
    void configureNotifications();
  }, []);

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as
        | { type?: string; fromUserId?: string }
        | undefined;
      const type = data?.type;
      if (type === "put_me_on_request" || type === "put_me_on_response") {
        router.push("/(tabs)/search");
        return;
      }

      if ((type === "new_friend" || type === "report") && data?.fromUserId) {
        router.push({ pathname: "/user/[id]", params: { id: data.fromUserId } });
        return;
      }

      router.push("/(tabs)");
    });

    return () => subscription.remove();
  }, [router]);

  useEffect(() => {
    if (!user) {
      return;
    }

    let active = true;

    // Pushes for new recommendations, Put Me On and friends come from the server
    // (supabase/push-notifications.sql). Here: permission, this phone's token, and reminders.
    void ensureNotificationPermissions().then((granted) => {
      if (granted && active) {
        void registerPushToken();
      }
    });

    // Expo can rotate the token; register the new one.
    const tokenSubscription = Notifications.addPushTokenListener(() => {
      if (active) {
        void registerPushToken();
      }
    });

    const syncTimer = setTimeout(() => {
      if (active) {
        void syncPendingInboxNotifications(user.id);
      }
    }, 2000);

    const appStateSubscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && active) {
        void syncPendingInboxNotifications(user.id);
      }
    });

    return () => {
      active = false;
      clearTimeout(syncTimer);
      tokenSubscription.remove();
      appStateSubscription.remove();
    };
  }, [user]);

  return <NotificationContext.Provider value={{ ready: true }}>{children}</NotificationContext.Provider>;
}

export function useNotificationsReady() {
  return useContext(NotificationContext).ready;
}
