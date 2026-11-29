import { router, useSegments, type Href } from "expo-router";
import { useEffect, useRef } from "react";
import { needsOnboarding } from "../lib/onboarding";
import { supabase } from "../lib/supabase";
import { useAuth } from "../providers/AuthProvider";

const PUBLIC_ROOTS = new Set(["auth", "index"]);
const RESET_HREF = "/auth/reset" as Href;
const ONBOARDING_HREF = "/onboarding" as Href;

export function AuthRouteGuard() {
  const { session, profile, loading } = useAuth();
  const segments = useSegments();
  const recovering = useRef(false);

  useEffect(() => {
    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        recovering.current = true;
        router.replace(RESET_HREF);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (loading) {
      return;
    }

    const root = String(segments[0] ?? "");
    if (!root) {
      return;
    }

    const inAuth = root === "auth";
    const inReset = inAuth && String(segments[1] ?? "") === "reset";
    const inOnboarding = root === "onboarding";
    const mustOnboard = needsOnboarding(profile);

    if (!session && !PUBLIC_ROOTS.has(root)) {
      router.replace("/auth/sign-in");
      return;
    }

    if (session && inAuth && !inReset && !recovering.current) {
      router.replace(mustOnboard ? ONBOARDING_HREF : "/(tabs)");
      return;
    }

    if (session && mustOnboard && !inAuth && !inOnboarding && root !== "index") {
      router.replace(ONBOARDING_HREF);
    }
  }, [loading, profile, segments, session]);

  return null;
}
