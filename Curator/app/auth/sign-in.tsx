import { router } from "expo-router";
import { useState } from "react";
import { CommitButton } from "../../src/components/CommitButton";
import { TextField } from "../../src/components/TextField";
import { TheaterAuthFrame, TheaterAuthLink } from "../../src/components/TheaterAuthFrame";
import {
  clearAuthFailures,
  getAuthErrorMessage,
  getAuthLockRemainingMs,
  recordAuthFailure,
  requestPasswordReset,
  signInWithEmail
} from "../../src/lib/auth";
import { showError, showToast } from "../../src/components/Toast";

export default function SignInScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function signIn() {
    const lockedMs = await getAuthLockRemainingMs();
    if (lockedMs > 0) {
      showToast("Wait a moment", `Too many attempts. Try again in ${Math.ceil(lockedMs / 1000)} seconds.`);
      return;
    }

    setLoading(true);
    const { error } = await signInWithEmail(email, password);
    setLoading(false);

    if (error) {
      const wait = await recordAuthFailure();
      showError("Sign in failed", wait > 0
          ? `Too many attempts. Try again in ${Math.ceil(wait / 1000)} seconds.`
          : getAuthErrorMessage(error.message, "signin"));
      return;
    }

    await clearAuthFailures();
    router.replace("/(tabs)");
  }

  async function forgotPassword() {
    if (!email.trim()) {
      showToast("Enter your email", "Add it above, then try again.");
      return;
    }

    setLoading(true);
    const { error } = await requestPasswordReset(email);
    setLoading(false);

    if (error) {
      showError("Reset failed", getAuthErrorMessage(error.message, "signin"));
      return;
    }

    showToast("Check your email", "If that inbox has an account, you'll get a reset link.");
  }

  return (
    <TheaterAuthFrame kicker="Sign in">
      <TextField
        tone="line"
        label="Email"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="username"
        value={email}
        onChangeText={setEmail}
      />
      <TextField
        tone="line"
        label="Password"
        autoComplete="password"
        secureTextEntry
        textContentType="password"
        value={password}
        onChangeText={setPassword}
      />
      <CommitButton
        label={loading ? "Signing in" : "Sign in"}
        ready={!loading && Boolean(email.trim()) && Boolean(password)}
        onPress={() => void signIn()}
      />
      <TheaterAuthLink label="Forgot password" onPress={() => void forgotPassword()} />
      <TheaterAuthLink label="Create an account" onPress={() => router.push("/auth/sign-up")} />
    </TheaterAuthFrame>
  );
}
