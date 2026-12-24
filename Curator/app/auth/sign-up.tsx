import { router } from "expo-router";
import { useState } from "react";
import { Linking } from "react-native";
import { Text } from "../../src/components/AppText";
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
import { PRIVACY_URL, WHO_CAN_SEE_YOU } from "../../src/lib/social";
import { useTheme } from "../../src/providers/ThemeProvider";
import { showError, showToast } from "../../src/components/Toast";

export default function SignUpScreen() {
  const { colors } = useTheme();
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
      showToast("Check your email", "Confirm your account, then sign in.");
      router.replace("/auth/sign-in");
      return;
    }

    router.replace("/(tabs)");
  }

  return (
    <TheaterAuthFrame>
      <TextField
        tone="line"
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
        tone="line"
        label="Email"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        value={email}
        onChangeText={setEmail}
      />
      <TextField
        tone="line"
        label="Password"
        autoComplete="new-password"
        secureTextEntry
        textContentType="newPassword"
        value={password}
        onChangeText={setPassword}
      />
      <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }}>{WHO_CAN_SEE_YOU}</Text>
      <CommitButton
        label={loading ? "Creating" : "Create account"}
        ready={!loading && canSubmit}
        onPress={() => void signUp()}
      />
      <TheaterAuthLink label="Sign in" onPress={() => router.replace("/auth/sign-in")} />
      <TheaterAuthLink label="Privacy policy" onPress={() => void Linking.openURL(PRIVACY_URL).catch(() => undefined)} />
    </TheaterAuthFrame>
  );
}
