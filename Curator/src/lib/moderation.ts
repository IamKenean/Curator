import { ActionSheetIOS, Alert } from "react-native";
import { supabase } from "./supabase";
import { showError } from "../components/Toast";
import type { UserProfile } from "../types";

export type ReportContentType =
  | "user"
  | "put_me_on_request"
  | "review"
  | "recommendation"
  | "list"
  | "ranking"
  | "weekly_pick"
  | "swap";
export type ReportReason = "spam" | "harassment" | "hate" | "sexual" | "violence" | "other";

const REASONS: { reason: ReportReason; label: string }[] = [
  { reason: "spam", label: "Spam or scam" },
  { reason: "harassment", label: "Harassment or bullying" },
  { reason: "hate", label: "Hate speech" },
  { reason: "sexual", label: "Sexual content" },
  { reason: "violence", label: "Violence or threats" },
  { reason: "other", label: "Something else" }
];

export async function blockUser(userId: string) {
  const { error } = await supabase.rpc("block_user", { p_user_id: userId });
  if (error) {
    throw new Error(error.message);
  }
}

export async function unblockUser(userId: string) {
  const { error } = await supabase.rpc("unblock_user", { p_user_id: userId });
  if (error) {
    throw new Error(error.message);
  }
}

/** Ids the current user has blocked. Empty when moderation.sql has not been applied yet. */
export async function getBlockedUserIds(currentUserId: string): Promise<Set<string>> {
  const { data, error } = await supabase.from("user_blocks").select("blocked_id").eq("blocker_id", currentUserId);
  if (error) {
    return new Set();
  }
  return new Set((data ?? []).map((row) => row.blocked_id as string));
}

/** The people the current user has blocked, newest first. */
export async function getBlockedPeople(currentUserId: string): Promise<UserProfile[]> {
  const { data, error } = await supabase
    .from("user_blocks")
    .select("person:users!user_blocks_blocked_id_fkey(id, username, avatar_url, created_at)")
    .eq("blocker_id", currentUserId)
    .order("created_at", { ascending: false })
    .returns<{ person: UserProfile | null }[]>();
  if (error) {
    throw new Error(error.message);
  }
  return data.flatMap((row) => row.person ?? []);
}

export async function reportContent(input: {
  reportedUserId: string;
  contentType: ReportContentType;
  contentId?: string;
  excerpt?: string;
  reason: ReportReason;
}) {
  const { error } = await supabase.from("content_reports").insert({
    reported_user_id: input.reportedUserId,
    content_type: input.contentType,
    content_id: input.contentId ?? null,
    content_excerpt: input.excerpt ? input.excerpt.slice(0, 500) : null,
    reason: input.reason
  });
  if (error) {
    throw new Error(error.message);
  }
}

/** Ask for a reason, file the report, then offer to block the person too. */
export function openReportFlow(input: {
  reportedUserId: string;
  username: string;
  contentType: ReportContentType;
  contentId?: string;
  excerpt?: string;
  title?: string;
  onBlocked?: () => void;
}) {
  const options = [...REASONS.map((r) => r.label), "Cancel"];

  ActionSheetIOS.showActionSheetWithOptions(
    {
      title: input.title ?? "Why are you reporting this?",
      options,
      cancelButtonIndex: options.length - 1
    },
    (index) => {
      const picked = REASONS[index];
      if (!picked) {
        return;
      }

      void (async () => {
        try {
          await reportContent({ ...input, reason: picked.reason });
        } catch (error) {
          showError("Could not send report", (error as Error).message);
          return;
        }

        Alert.alert("Report sent", "We review reports within 24 hours. Want to block them too?", [
          { text: "Not now", style: "cancel" },
          {
            text: `Block @${input.username}`,
            style: "destructive",
            onPress: () => {
              void blockUser(input.reportedUserId)
                .then(() => input.onBlocked?.())
                .catch((error: Error) => Alert.alert("Could not block", error.message));
            }
          }
        ]);
      })();
    }
  );
}

/** Confirm, then block. Resolves true when the block went through. */
export function confirmBlockUser(userId: string, username: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      `Block @${username}?`,
      "You won't be friends anymore, and neither of you can send the other picks or answer each other's requests. They aren't told.",
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        {
          text: "Block",
          style: "destructive",
          onPress: () => {
            blockUser(userId)
              .then(() => resolve(true))
              .catch((error: Error) => {
                Alert.alert("Could not block", error.message);
                resolve(false);
              });
          }
        }
      ]
    );
  });
}
