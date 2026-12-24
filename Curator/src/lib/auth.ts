import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import { env } from "./env";
import { supabase } from "./supabase";
import { weakPasswordMessage } from "./weakPassword";

export const MIN_PASSWORD_LENGTH = 8;
export const MIN_USERNAME_LENGTH = 2;

const FAIL_LOCK_KEY = "curator.auth.failLock.v1";
const MAX_FAILURES = 5;
const LOCK_MS = 60_000;

type FailLock = {
  count: number;
  lockedUntil: number;
};

async function readFailLock(): Promise<FailLock> {
  try {
    const raw = await AsyncStorage.getItem(FAIL_LOCK_KEY);
    if (!raw) {
      return { count: 0, lockedUntil: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<FailLock>;
    return {
      count: typeof parsed.count === "number" ? parsed.count : 0,
      lockedUntil: typeof parsed.lockedUntil === "number" ? parsed.lockedUntil : 0
    };
  } catch {
    return { count: 0, lockedUntil: 0 };
  }
}

async function writeFailLock(lock: FailLock) {
  await AsyncStorage.setItem(FAIL_LOCK_KEY, JSON.stringify(lock));
}

export async function getAuthLockRemainingMs(): Promise<number> {
  const lock = await readFailLock();
  return Math.max(0, lock.lockedUntil - Date.now());
}

export async function recordAuthFailure(): Promise<number> {
  const lock = await readFailLock();
  const count = lock.count + 1;
  const lockedUntil = count >= MAX_FAILURES ? Date.now() + LOCK_MS : 0;
  await writeFailLock({ count: count >= MAX_FAILURES ? 0 : count, lockedUntil });
  return Math.max(0, lockedUntil - Date.now());
}

export async function clearAuthFailures() {
  await AsyncStorage.removeItem(FAIL_LOCK_KEY);
}

export function cleanUsername(username: string) {
  return username.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
}

export async function signUpWithUsername(input: {
  email: string;
  password: string;
  username: string;
}) {
  const username = cleanUsername(input.username);
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      data: { username }
    }
  });

  return { data, error, username };
}

export async function signInWithEmail(email: string, password: string) {
  return supabase.auth.signInWithPassword({
    email: email.trim(),
    password
  });
}

export async function requestPasswordReset(email: string) {
  const trimmed = email.trim();
  const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
    // No leading slash: "/auth/reset" becomes curator:///auth/reset, which the redirect list doesn't match.
    redirectTo: Linking.createURL("auth/reset")
  });

  if (error && error.message.toLowerCase().includes("network")) {
    return { error };
  }

  return { error: null };
}

export type ResetTokens = { access_token: string; refresh_token: string };

/** The tokens in an emailed reset link, or null if it expired, was already used, or isn't a reset link. */
export function readResetLink(url: string | null): ResetTokens | null {
  const params = new URLSearchParams(url?.split("#")[1] ?? "");
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  return params.get("type") === "recovery" && access_token && refresh_token ? { access_token, refresh_token } : null;
}

/** Uses its own client, so opening a link never changes who is signed in on this phone. */
export async function resetPassword(tokens: ResetTokens, password: string) {
  const client = createClient(env.supabaseUrl.replace(/\/$/, ""), env.supabaseAnonKey, {
    auth: { storageKey: "curator-reset", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const { error: linkError } = await client.auth.setSession(tokens);
  if (linkError) {
    return { error: linkError };
  }

  const { error } = await client.auth.updateUser({ password });
  if (!error) {
    await clearAuthFailures();
    await client.auth.signOut({ scope: "local" });
  }
  return { error };
}

export function getAuthErrorMessage(message: string, flow: "signin" | "signup" | "reset" = "signin") {
  const lower = message.toLowerCase();

  if (lower.includes("network request failed")) {
    return "Can't reach the server. Check your internet and try again.";
  }

  const weak = flow === "signin" ? null : weakPasswordMessage(message);
  if (weak) {
    return weak;
  }

  if (flow === "signup") {
    return "Couldn't create that account. Try a different username, or sign in if you already have one.";
  }

  if (flow === "reset") {
    if (lower.includes("different from the old")) {
      return "That's already your password. Sign in with it, or choose a different one.";
    }
    return "Couldn't update the password. Request a new reset link and try again.";
  }

  if (lower.includes("email not confirmed")) {
    return "Confirm your account first. Check your email for the link.";
  }

  return "That email and password don't match an account. Try again, or tap Forgot password.";
}
