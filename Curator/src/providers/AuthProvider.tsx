import type { Session, User } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import { supabase } from "../lib/supabase";
import { deleteMyAccount } from "../lib/account";
import { clearNotificationStateForSignOut } from "../lib/notifications";
import { preloadUserRankings } from "../lib/rankingsPreload";
import { clearSavedState } from "../lib/savedState";
import { clearPutMeOnNotificationStateForSignOut } from "../lib/putMeOnNotifications";
import { unregisterPushToken } from "../lib/pushTokens";
import type { UserProfile } from "../types";

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Permanently deletes the account and its data, then signs out on this device. */
  deleteAccount: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** Runs before the Supabase sign-out, while the session can still remove this phone's push token. */
async function clearLocalUserState(userId: string | undefined) {
  await unregisterPushToken();
  await clearNotificationStateForSignOut();
  if (userId) {
    await clearPutMeOnNotificationStateForSignOut(userId);
  }
  await clearSavedState();
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadProfile(userId: string) {
    const { data, error } = await supabase.from("users").select("*").eq("id", userId).single();

    if (error) {
      setProfile(null);
      return;
    }

    setProfile(data);
  }

  const refreshProfile = useCallback(async () => {
    if (session?.user.id) {
      await loadProfile(session.user.id);
    }
  }, [session?.user.id]);

  useEffect(() => {
    let active = true;

    async function initAuth() {
      try {
        const { data } = await Promise.race([
          supabase.auth.getSession(),
          new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error("Auth session check timed out")), 10000);
          })
        ]);

        if (!active) {
          return;
        }

        setSession(data.session);
        if (data.session?.user.id) {
          void loadProfile(data.session.user.id);
          void preloadUserRankings(data.session.user.id);
        }
      } catch (error) {
        console.warn("Auth init failed:", error);
        if (active) {
          setSession(null);
          setProfile(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void initAuth();

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user.id) {
        void loadProfile(nextSession.user.id);
        void preloadUserRankings(nextSession.user.id);
      } else {
        setProfile(null);
        void clearSavedState();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      refreshProfile,
      signOut: async () => {
        const userId = session?.user.id;
        await clearLocalUserState(userId);
        await supabase.auth.signOut({ scope: "global" });
      },
      deleteAccount: async () => {
        const userId = session?.user.id;
        if (!userId) {
          throw new Error("You're not signed in.");
        }
        await deleteMyAccount(userId);
        await clearLocalUserState(userId);
        // The user no longer exists on the server, so only drop the session stored here.
        await supabase.auth.signOut({ scope: "local" });
      }
    }),
    [loading, profile, refreshProfile, session]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used within AuthProvider");
  }

  return value;
}
