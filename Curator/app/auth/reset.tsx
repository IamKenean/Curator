import { useLinkingURL } from "expo-linking";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Text } from "../../src/components/AppText";
import { CommitButton } from "../../src/components/CommitButton";
import { TextField } from "../../src/components/TextField";
import { TheaterAuthFrame, TheaterAuthLink } from "../../src/components/TheaterAuthFrame";
import { MIN_PASSWORD_LENGTH, getAuthErrorMessage, readResetLink, resetPassword } from "../../src/lib/auth";
import { showError, showToast } from "../../src/components/Toast";
import { useTheme } from "../../src/providers/ThemeProvider";
import { type } from "../../src/theme";

export default function ResetPasswordScreen() {
  const { colors } = useTheme();
  const url = useLinkingURL();
  const tokens = useMemo(() => readResetLink(url), [url]);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  async function save() {
    if (!tokens) {
      return;
    }

    if (password !== confirm) {
      showToast("Passwords don't match", "Enter the same password twice.");
      return;
    }

    setLoading(true);
    const { error } = await resetPassword(tokens, password);
    setLoading(false);

    if (error) {
      showError("Could not update password", getAuthErrorMessage(error.message, "reset"));
      return;
    }

    showToast("Password saved", "Sign in with your new password.");
    router.replace("/auth/sign-in");
  }

  if (!tokens) {
    return (
      <TheaterAuthFrame kicker="Link expired">
        <Text style={{ ...type.ui, color: colors.muted, fontSize: 15, lineHeight: 22 }}>
          Reset links work once and don&apos;t last long. On the sign-in screen, enter your email and tap Forgot password
          to get a new one.
        </Text>
        <CommitButton label="Go to sign in" ready onPress={() => router.replace("/auth/sign-in")} />
      </TheaterAuthFrame>
    );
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
