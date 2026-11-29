import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Linking from "expo-linking";
import { supabase } from "./supabase";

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
    redirectTo: Linking.createURL("/auth/reset")
  });

  if (error && error.message.toLowerCase().includes("network")) {
    return { error };
  }

  return { error: null };
}

export async function updatePassword(password: string) {
  return supabase.auth.updateUser({ password });
}

export function getAuthErrorMessage(message: string, flow: "signin" | "signup" | "reset" = "signin") {
  const lower = message.toLowerCase();

  if (lower.includes("network request failed")) {
    return "Can't reach the server. Check your internet and try again.";
  }

  if (flow === "signup") {
    return "Couldn't create that account. Try a different username, or sign in if you already have one.";
  }

  if (flow === "reset") {
    return "Couldn't update the password. Request a new reset link and try again.";
  }

  return "Can't sign in with those details. If you just created an account, check your email.";
}
