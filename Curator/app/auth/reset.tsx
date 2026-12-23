import { router, type Href } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { CommitButton } from "../../src/components/CommitButton";
import { TextField } from "../../src/components/TextField";
import { TheaterAuthFrame, TheaterAuthLink } from "../../src/components/TheaterAuthFrame";
import { MIN_PASSWORD_LENGTH, getAuthErrorMessage, updatePassword } from "../../src/lib/auth";
import { showError, showToast } from "../../src/components/Toast";

export default function ResetPasswordScreen() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  async function save() {
    if (password !== confirm) {
      showToast("Passwords don't match", "Enter the same password twice.");
      return;
    }

    setLoading(true);
    const { error } = await updatePassword(password);
    setLoading(false);

    if (error) {
      showError("Could not update password", getAuthErrorMessage(error.message, "reset"));
      return;
    }

    Alert.alert("Password updated", "Sign in with your new password next time.", [
      { text: "OK", onPress: () => router.replace("/(tabs)" as Href) }
    ]);
  }

  return (
    <TheaterAuthFrame kicker="New password">
      <TextField
        tone="line"
        label="New password"
        autoComplete="new-password"
        secureTextEntry
        textContentType="newPassword"
        value={password}
        onChangeText={setPassword}
      />
      <TextField
        tone="line"
        label="Confirm"
        autoComplete="new-password"
        secureTextEntry
        textContentType="newPassword"
        value={confirm}
        onChangeText={setConfirm}
      />
      <CommitButton
        label={loading ? "Saving" : "Save password"}
        ready={!loading && password.length >= MIN_PASSWORD_LENGTH && confirm.length >= MIN_PASSWORD_LENGTH}
        onPress={() => void save()}
      />
      <TheaterAuthLink label="Sign in" onPress={() => router.replace("/auth/sign-in")} />
    </TheaterAuthFrame>
  );
}
