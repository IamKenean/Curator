import { router } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { Button } from "../../src/components/Button";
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

export default function SignInScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function signIn() {
    const lockedMs = await getAuthLockRemainingMs();
    if (lockedMs > 0) {
      Alert.alert("Wait a moment", `Too many attempts. Try again in ${Math.ceil(lockedMs / 1000)} seconds.`);
      return;
    }

    setLoading(true);
    const { error } = await signInWithEmail(email, password);
    setLoading(false);

    if (error) {
      const wait = await recordAuthFailure();
      Alert.alert(
        "Sign in failed",
        wait > 0
          ? `Too many attempts. Try again in ${Math.ceil(wait / 1000)} seconds.`
          : getAuthErrorMessage(error.message, "signin")
      );
      return;
    }

    await clearAuthFailures();
    router.replace("/(tabs)");
  }

  async function forgotPassword() {
    if (!email.trim()) {
      Alert.alert("Enter your email", "Add it above, then try again.");
      return;
    }

    setLoading(true);
    const { error } = await requestPasswordReset(email);
    setLoading(false);

    if (error) {
      Alert.alert("Reset failed", getAuthErrorMessage(error.message, "signin"));
      return;
    }

    Alert.alert("Check your email", "If that inbox has an account, you'll get a reset link.");
  }

  return (
    <TheaterAuthFrame>
      <TextField
        label="Email"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="username"
        value={email}
        onChangeText={setEmail}
      />
      <TextField
        label="Password"
        autoComplete="password"
        secureTextEntry
        textContentType="password"
        value={password}
        onChangeText={setPassword}
      />
      <Button
        title={loading ? "Signing in..." : "Sign in"}
        disabled={loading || !email.trim() || !password}
        onPress={() => void signIn()}
      />
      <TheaterAuthLink label="Forgot password" onPress={() => void forgotPassword()} />
      <TheaterAuthLink label="Create an account" onPress={() => router.push("/auth/sign-up")} />
    </TheaterAuthFrame>
  );
}
