import { Ionicons } from "@expo/vector-icons";
import { Pressable } from "react-native";
import { openReportFlow, type ReportContentType } from "../lib/moderation";
import { useAuth } from "../providers/AuthProvider";
import { useTheme } from "../providers/ThemeProvider";

type ReportButtonProps = {
  /** Who wrote it. The button hides itself on your own posts. */
  userId: string;
  username: string;
  contentType: ReportContentType;
  contentId: string;
  /** What it said, so a report still makes sense if the post is deleted. */
  excerpt?: string | null;
  /** As in "Report this ranking". */
  noun: string;
  onBlocked?: () => void;
};

export function ReportButton({ userId, username, contentType, contentId, excerpt, noun, onBlocked }: ReportButtonProps) {
  const { colors } = useTheme();
  const { user } = useAuth();

  if (user?.id === userId) {
    return null;
  }

  return (
    <Pressable
      accessibilityLabel={`Report this ${noun}`}
      accessibilityRole="button"
      hitSlop={12}
      onPress={() =>
        openReportFlow({
          reportedUserId: userId,
          username,
          contentType,
          contentId,
          excerpt: excerpt ?? undefined,
          title: `Report this ${noun}`,
          onBlocked
        })
      }
    >
      <Ionicons name="ellipsis-horizontal" size={18} color={colors.muted} />
    </Pressable>
  );
}
