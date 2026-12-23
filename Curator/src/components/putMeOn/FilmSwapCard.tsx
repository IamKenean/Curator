import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Image } from "expo-image";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import { UserAvatar } from "../UserAvatar";
import {
  describeFilmSwapResponse,
  dismissFilmSwap,
  formatFilmSwapCountdown,
  needsInboxSelection,
  needsMyExtraPicks,
  needsMyFilmSwapResponse,
  newExtraPicks,
  type FilmSwap,
  type FilmSwapState
} from "../../lib/filmSwaps";
import { addFriend } from "../../lib/social";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import { POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../../theme";
import { showError } from "../Toast";

type FilmSwapCardProps = {
  state: FilmSwapState | null;
  userId: string;
  friendIds: Set<string>;
  onOpenSwap?: (swap: FilmSwap) => void;
  onChanged: () => void;
};

const MINI_WIDTH = 28;

/**
 * Compact PMO status strip. Selection / respond live on Home inbox.
 */
export function FilmSwapCard({
  state,
  userId,
  friendIds,
  onOpenSwap,
  onChanged
}: FilmSwapCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [busy, setBusy] = useState(false);
  const [addedFriend, setAddedFriend] = useState(false);

  if (!state || !state.backendReady) {
    return null;
  }

  const swap = state.swap;

  async function handleAddFriend(target: FilmSwap) {
    setBusy(true);
    try {
      await addFriend(userId, target.partner.id);
      setAddedFriend(true);
    } catch (error) {
      const message = (error as Error).message;
      if (message.includes("already friends")) {
        setAddedFriend(true);
      } else {
        showError("Could not add friend", message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDismiss(target: FilmSwap) {
    await dismissFilmSwap(userId, target.id);
    setAddedFriend(false);
    onChanged();
  }

  // Queued / finding-a-match lives on Home inbox — don't duplicate it here.
  if (!swap) {
    return null;
  }

  const handle = `@${swap.partner.username}`;
  const isFriend = friendIds.has(swap.partner.id) || addedFriend;
  const timer = swap.status !== "expired" ? formatFilmSwapCountdown(swap.expiresAt) : null;
  const posters = [...swap.partnerPicks, ...swap.partnerExtraPicks].slice(0, 3);
  const miniHeight = posterHeight(MINI_WIDTH);

  let statusLine = "This week";
  let cta: string | null = null;
  if (needsInboxSelection(swap)) {
    statusLine = "Pick films";
    cta = "Open";
  } else if (needsMyFilmSwapResponse(swap)) {
    statusLine = "Respond";
    cta = "Open";
  } else if (needsMyExtraPicks(swap)) {
    statusLine = "Add 2 more";
    cta = "Open";
  } else if (newExtraPicks(swap).length > 0) {
    statusLine = "New picks for you";
    cta = "Open";
  } else if (swap.status === "complete" && swap.partnerResponse) {
    statusLine = describeFilmSwapResponse(swap.partnerResponse);
  } else if (swap.status === "active" && swap.myResponse) {
    statusLine = "Waiting";
  } else if (swap.status === "active") {
    statusLine = "In inbox";
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Film swap with ${handle}. ${statusLine}`}
      onPress={() => onOpenSwap?.(swap)}
      style={({ pressed }) => [styles.strip, pressed && styles.pressed]}
    >
      <UserAvatar user={swap.partner} size={28} />
      <View style={styles.copy}>
        <Text numberOfLines={1} style={styles.kicker}>
          Film swap
        </Text>
        <Text numberOfLines={1} style={styles.line}>
          {handle} <Text style={styles.lineMuted}>· {statusLine}
          {timer ? ` · ${timer}` : ""}</Text>
        </Text>
      </View>

      {posters.length > 0 ? (
        <View style={styles.posters}>
          {posters.map((film, index) => {
            const uri = film.poster_path ? `${posterBaseUrl}${film.poster_path}` : null;
            return (
              <View
                key={`${film.media_type}-${film.id}`}
                style={[styles.posterWrap, index > 0 && styles.posterOverlap]}
              >
                {uri ? (
                  <Image source={{ uri }} style={[styles.miniPoster, { width: MINI_WIDTH, height: miniHeight }]} transition={220} />
                ) : (
                  <View style={[styles.miniPoster, styles.miniPosterFallback, { width: MINI_WIDTH, height: miniHeight }]} />
                )}
              </View>
            );
          })}
        </View>
      ) : null}

      {busy ? <ActivityIndicator color={colors.text} size="small" /> : null}

      {swap.status === "complete" && !isFriend ? (
        <Pressable
          onPress={(event) => {
            event.stopPropagation?.();
            void handleAddFriend(swap);
          }}
          style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
        >
          <Text style={styles.btnText}>Add</Text>
        </Pressable>
      ) : null}

      {swap.status === "complete" ? (
        <Pressable
          onPress={(event) => {
            event.stopPropagation?.();
            void handleDismiss(swap);
          }}
          style={({ pressed }) => [styles.btn, styles.btnFill, pressed && styles.pressed]}
        >
          <Text style={styles.btnFillText}>Done</Text>
        </Pressable>
      ) : cta ? (
        <Ionicons name="chevron-forward" size={16} color={colors.muted} />
      ) : null}
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    strip: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      paddingVertical: spacing.sm
    },
    copy: {
      flex: 1,
      gap: 1,
      minWidth: 0
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: "uppercase"
    },
    line: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13
    },
    lineMuted: {
      color: colors.muted
    },
    posters: {
      flexDirection: "row",
      marginRight: spacing.xs
    },
    posterWrap: {
      borderColor: colors.background,
      borderRadius: POSTER_RADIUS,
      borderWidth: 1
    },
    posterOverlap: {
      marginLeft: -8
    },
    miniPoster: {
      borderRadius: POSTER_RADIUS
    },
    miniPosterFallback: {
      backgroundColor: colors.border
    },
    btn: {
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4
    },
    btnFill: {
      backgroundColor: "transparent",
      borderColor: "transparent"
    },
    btnText: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 11
    },
    btnFillText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 12
    },
    pressed: {
      opacity: 0.86
    }
  });
}
