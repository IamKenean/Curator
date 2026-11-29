import { router, type Href } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { Button } from "../../src/components/Button";
import { TextField } from "../../src/components/TextField";
import { TheaterAuthFrame, TheaterAuthLink } from "../../src/components/TheaterAuthFrame";
import { MIN_PASSWORD_LENGTH, getAuthErrorMessage, updatePassword } from "../../src/lib/auth";

export default function ResetPasswordScreen() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  async function save() {
    if (password !== confirm) {
      Alert.alert("Passwords don't match", "Enter the same password twice.");
      return;
    }

    setLoading(true);
    const { error } = await updatePassword(password);
    setLoading(false);

    if (error) {
      Alert.alert("Could not update password", getAuthErrorMessage(error.message, "reset"));
      return;
    }

    Alert.alert("Password updated", "Sign in with your new password next time.", [
      { text: "OK", onPress: () => router.replace("/(tabs)" as Href) }
    ]);
  }

  return (
    <TheaterAuthFrame>
      <TextField
        label="New password"
        autoComplete="new-password"
        secureTextEntry
        textContentType="newPassword"
        value={password}
        onChangeText={setPassword}
      />
      <TextField
        label="Confirm"
        autoComplete="new-password"
        secureTextEntry
        textContentType="newPassword"
        value={confirm}
        onChangeText={setConfirm}
      />
      <Button
        title={loading ? "Saving..." : "Save password"}
        disabled={loading || password.length < MIN_PASSWORD_LENGTH || confirm.length < MIN_PASSWORD_LENGTH}
        onPress={() => void save()}
      />
      <TheaterAuthLink label="Sign in" onPress={() => router.replace("/auth/sign-in")} />
    </TheaterAuthFrame>
  );
}
