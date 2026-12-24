import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import {
  formatRecAccuracy,
  formatRelativeRatedAt,
  formatTrustDelta
} from "../lib/calibrationEvents";
import { formatComparison, formatStarRating } from "../lib/ratings";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../theme";
import type { CalibrationEvent } from "../types";
import { ReportButton } from "./ReportButton";

type CalibrationEventCardProps = {
  event: CalibrationEvent;
  onPress?: () => void;
};

const POSTER_WIDTH = 56;

/** One Journal entry: a ledger line, not a boxed card. Rows are separated by hairlines. */
export function CalibrationEventCard({ event, onPress }: CalibrationEventCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const friendUsername = event.friend?.username ?? "friend";
  const title = event.tmdb?.title ?? `TMDB #${event.tmdb_id}`;
  const year = event.tmdb?.year && event.tmdb.year !== "Unknown" ? event.tmdb.year : "";
  const posterUri = event.tmdb?.poster_path ? `${posterBaseUrl}${event.tmdb.poster_path}` : undefined;
  const comparison = formatComparison(event.estimated_rating, event.actual_rating);
  const trust = formatTrustDelta({
    trustBefore: event.trust_before,
    trustAfter: event.trust_after,
    trustDeltaPercent: event.trust_delta_percent
  });
  const trustToneColor =
    trust.deltaTone === "up"
      ? colors.success
      : trust.deltaTone === "down"
        ? colors.accent
        : trust.deltaTone === "new"
          ? colors.star
          : colors.muted;

  const received = event.event_type === "received";
  const friendWrote = received ? event.reason : event.notes;
  const kicker = `${received ? `From @${friendUsername}` : `To @${friendUsername}`} · ${formatRelativeRatedAt(event.rated_at)}`;

  const ratingLine = comparison
    ? `You gave ${formatStarRating(comparison.actual)}★ · predicted ${formatStarRating(comparison.estimated)}★ · ${comparison.diffText.toLowerCase()}`
    : `You gave ${formatStarRating(event.actual_rating)}★`;
  const accuracy = event.rec_accuracy > 0 ? ` · ${formatRecAccuracy(event.rec_accuracy)}` : "";

  const trustSubject = received ? `Your trust in @${friendUsername}` : `@${friendUsername}'s trust in you`;
  const trustLine = trust.beforeLabel
    ? `${trustSubject} ${trust.beforeLabel} → ${trust.afterLabel} (${trust.deltaLabel})`
    : `${trustSubject} ${trust.deltaLabel}`;

  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.entry, pressed && onPress && styles.entryPressed]}
    >
      {posterUri ? (
        <Image source={{ uri: posterUri }} style={styles.poster} transition={220} />
      ) : (
        <View style={[styles.poster, styles.posterFallback]}>
          <Ionicons name="film-outline" size={16} color={colors.muted} />
        </View>
      )}

      <View style={styles.copy}>
        <View style={styles.kickerRow}>
          <Text numberOfLines={1} style={styles.kicker}>
            {kicker}
          </Text>
          {friendWrote ? (
            <ReportButton
              userId={event.friend_user_id}
              username={friendUsername}
              contentType={received ? "recommendation" : "review"}
              contentId={event.recommendation_id}
              excerpt={friendWrote}
              noun="note"
            />
          ) : null}
        </View>
        <Text numberOfLines={2} style={styles.title}>
          {title}
          {year ? <Text style={styles.year}>  {year}</Text> : null}
        </Text>

        {event.reason ? <Text style={styles.quote}>“{event.reason}”</Text> : null}

        <Text style={styles.rating}>
          {ratingLine}
          {accuracy}
        </Text>
        <Text style={[styles.trust, { color: trustToneColor }]}>{trustLine}</Text>

        {event.notes || event.is_favorite ? (
          <View style={styles.noteRow}>
            {event.is_favorite ? (
              <Ionicons accessibilityLabel="Favorite" name="heart" size={13} color={colors.star} style={styles.heart} />
            ) : null}
            {event.notes ? <Text style={[styles.quote, styles.note]}>“{event.notes}”</Text> : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    entry: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.md,
      paddingVertical: spacing.md
    },
    entryPressed: {
      opacity: 0.7
    },
    poster: {
      borderRadius: POSTER_RADIUS,
      height: posterHeight(POSTER_WIDTH),
      width: POSTER_WIDTH
    },
    posterFallback: {
      backgroundColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    copy: {
      flex: 1,
      gap: spacing.xs,
      minWidth: 0
    },
    kickerRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      flex: 1,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    title: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 16,
      lineHeight: 21
    },
    year: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    },
    quote: {
      ...type.quote,
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20
    },
    rating: {
      ...type.ui,
      color: colors.text,
      fontSize: 13,
      lineHeight: 18
    },
    trust: {
      ...type.ui,
      fontSize: 12,
      lineHeight: 17
    },
    noteRow: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: spacing.xs
    },
    heart: {
      marginTop: 3
    },
    note: {
      color: colors.text,
      flex: 1
    }
  });
}
