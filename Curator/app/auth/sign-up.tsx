import { router } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { CommitButton } from "../../src/components/CommitButton";
import { TextField } from "../../src/components/TextField";
import { TheaterAuthFrame, TheaterAuthLink } from "../../src/components/TheaterAuthFrame";
import {
  MIN_PASSWORD_LENGTH,
  MIN_USERNAME_LENGTH,
  cleanUsername,
  getAuthErrorMessage,
  signUpWithUsername
} from "../../src/lib/auth";
import { showError } from "../../src/components/Toast";

export default function SignUpScreen() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const cleaned = cleanUsername(username);
  const canSubmit =
    cleaned.length >= MIN_USERNAME_LENGTH && email.trim().includes("@") && password.length >= MIN_PASSWORD_LENGTH;

  async function signUp() {
    setLoading(true);
    const { data, error } = await signUpWithUsername({ username, email, password });
    setLoading(false);

    if (error) {
      showError("Could not create account", getAuthErrorMessage(error.message, "signup"));
      return;
    }

    if (!data.session) {
      Alert.alert("Check your email", "Confirm your account, then sign in.", [
        { text: "OK", onPress: () => router.replace("/auth/sign-in") }
      ]);
      return;
    }

    router.replace("/(tabs)");
  }

  return (
    <TheaterAuthFrame>
      <TextField
        label="Username"
        autoCapitalize="none"
        autoComplete="username"
        autoCorrect={false}
        textContentType="username"
        value={username}
        onChangeText={setUsername}
        placeholder="yourname"
      />
      <TextField
        label="Email"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        value={email}
        onChangeText={setEmail}
      />
      <TextField
        label="Password"
        autoComplete="new-password"
        secureTextEntry
        textContentType="newPassword"
        value={password}
        onChangeText={setPassword}
      />
      <CommitButton
        label={loading ? "Creating" : "Create account"}
        ready={!loading && canSubmit}
        onPress={() => void signUp()}
      />
      <TheaterAuthLink label="Sign in" onPress={() => router.replace("/auth/sign-in")} />
    </TheaterAuthFrame>
  );
}
