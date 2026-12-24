import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./AppText";
import { formatComparison, formatStarRating } from "../lib/ratings";
import { isFilmSwapRecommendation } from "../lib/filmSwaps";
import { isPmoRequestRecommendation, parsePmoInboxPrompt } from "../lib/putMeOnRequests";
import { getTmdbBackdropStill, getTmdbTitleDetail } from "../lib/tmdb";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme";
import { backdropBaseUrl, posterBaseUrl, spacing, type } from "../theme";
import type { Recommendation, TmdbSearchResult, TmdbTitleDetail } from "../types";
import { ReportButton } from "./ReportButton";
import { StarRatingPicker } from "./StarRatingPicker";
import { TextField } from "./TextField";
import { UserAvatar } from "./UserAvatar";

const SCREEN_HEIGHT = 168;
const SCREEN_HEIGHT_RATE = 112;

type RatingDraft = {
  stars: number;
  notes: string;
  isFavorite: boolean;
};

type RecommendationActionModalProps = {
  visible: boolean;
  recommendation: Recommendation | null;
  tmdb?: TmdbSearchResult;
  onClose: () => void;
  onBlocked: () => void;
  onWatchLater: () => void;
  onSubmitRating: (input: RatingDraft) => Promise<void>;
  onPosterPress?: () => void;
};

export function RecommendationActionModal({
  visible,
  recommendation,
  tmdb,
  onClose,
  onBlocked,
  onWatchLater,
  onSubmitRating,
  onPosterPress
}: RecommendationActionModalProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [detail, setDetail] = useState<TmdbTitleDetail | null>(null);
  const [backdropPath, setBackdropPath] = useState<string | null>(null);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [step, setStep] = useState<"actions" | "rate">("actions");
  const [stars, setStars] = useState(0);
  const [notes, setNotes] = useState("");
  const [isFavorite, setIsFavorite] = useState(false);
  const [showNote, setShowNote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const posterUri = tmdb?.poster_path ? `${posterBaseUrl}${tmdb.poster_path}` : undefined;
  const backdropUri = !backdropFailed && backdropPath ? `${backdropBaseUrl}${backdropPath}` : null;
  const stillUri = backdropUri ?? posterUri;
  const reason = recommendation?.reason?.trim();
  const fromPmo = recommendation ? isPmoRequestRecommendation(recommendation) : false;
  const fromSwap = recommendation ? isFilmSwapRecommendation(recommendation) : false;
  const pmoPrompt = fromPmo ? parsePmoInboxPrompt(reason) : null;
  const senderName = recommendation?.from_user?.username ?? "unknown";
  const rating = step === "rate";
  const comparison = stars ? formatComparison(recommendation?.estimated_rating, stars) : null;
  const kicker = rating
    ? "Your score"
    : fromPmo
      ? "From your request"
      : fromSwap
        ? "Film swap"
        : "Put on you";

  useEffect(() => {
    if (!visible) {
      return;
    }

    setStep("actions");
    setStars(0);
    setNotes("");
    setIsFavorite(false);
    setShowNote(false);
    setSubmitting(false);
  }, [recommendation?.id, visible]);

  useEffect(() => {
    if (!visible || !tmdb) {
      setDetail(null);
      setBackdropPath(null);
      setBackdropFailed(false);
      return;
    }

    setBackdropFailed(false);
    let cancelled = false;
    void getTmdbTitleDetail(tmdb.id, tmdb.media_type)
      .then((loaded) => {
        if (!cancelled) {
          setDetail(loaded);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDetail(null);
        }
      });
    void getTmdbBackdropStill(tmdb.id, tmdb.media_type)
      .then((path) => {
        if (!cancelled) {
          setBackdropPath(path);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBackdropPath(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [tmdb?.id, tmdb?.media_type, visible]);

  async function handleSaveRating() {
    if (!stars) {
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitRating({ stars, notes, isFavorite });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.keyboard}>
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
            <View style={styles.header}>
              <Text style={[styles.kicker, fromPmo && !rating ? styles.kickerPmo : null]}>{kicker}</Text>
              <View style={styles.headerActions}>
                {recommendation ? (
                  <ReportButton
                    userId={recommendation.from_user_id}
                    username={senderName}
                    contentType="recommendation"
                    contentId={recommendation.id}
                    excerpt={[tmdb?.title, reason].filter(Boolean).join(": ")}
                    noun="pick"
                    onBlocked={onBlocked}
                  />
                ) : null}
                <Pressable hitSlop={8} onPress={onClose}>
                  <Text style={styles.close}>Close</Text>
                </Pressable>
              </View>
            </View>

            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetBody}
            >
              <View style={styles.card}>
                <View style={styles.rankHeader}>
                  <Text numberOfLines={2} style={styles.cardTitle}>
                    {tmdb?.title ?? "Untitled"}
                  </Text>
                  {tmdb?.year ? <Text style={styles.cardYear}>{tmdb.year}</Text> : null}
                </View>

                <Pressable
                  disabled={!onPosterPress}
                  onPress={onPosterPress}
                  style={[styles.screen, rating && styles.screenRate]}
                >
                  {stillUri ? (
                    <Image
                      blurRadius={backdropUri ? 0 : 12}
                      onError={() => {
                        if (backdropUri) {
                          setBackdropFailed(true);
                        }
                      }}
                      contentFit="cover"
                      source={{ uri: stillUri }}
                      style={styles.still}
                      transition={220}
                    />
                  ) : (
                    <View style={[styles.still, styles.stillFallback]} />
                  )}
                  <View style={styles.screenShade} />
                </Pressable>

                {!rating ? (
                  <View style={styles.cardBody}>
                    {detail?.tagline ? (
                      <Text numberOfLines={1} style={styles.tagline}>
                        {detail.tagline}
                      </Text>
                    ) : null}
                    {detail?.overview ? (
                      <Text numberOfLines={3} style={styles.overview}>
                        {detail.overview}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>

              {fromPmo ? (
                <View style={styles.requestBlock}>
                  <Text style={styles.requestEyebrow}>Your Put Me On</Text>
                  <Text numberOfLines={rating ? 2 : 4} style={styles.requestPrompt}>
                    “{pmoPrompt ?? "Someone answered your request."}”
                  </Text>
                  <View style={styles.requestSender}>
                    <UserAvatar user={recommendation?.from_user} size={22} />
                    <Text style={styles.requestMeta}>@{senderName} put you on</Text>
                  </View>
                </View>
              ) : (
                <View style={styles.program}>
                  <UserAvatar user={recommendation?.from_user} size={28} />
                  <View style={styles.programCopy}>
                    <Text numberOfLines={1} style={styles.programName}>
                      @{senderName}
                    </Text>
                    {reason ? (
                      <Text numberOfLines={rating ? 2 : 4} style={styles.reason}>
                        “{reason}”
                      </Text>
                    ) : (
                      <Text style={styles.programMeta}>
                        {fromSwap ? "from your film swap" : "put this on you"}
                      </Text>
                    )}
                  </View>
                </View>
              )}

              {!rating && recommendation?.sender_rating ? (
                <Text style={styles.ratingLine}>
                  They rate it {formatStarRating(recommendation.sender_rating)}★
                </Text>
              ) : null}
              {!rating && recommendation?.estimated_rating ? (
                <Text style={styles.ratingLine}>
                  Their estimate for you {formatStarRating(recommendation.estimated_rating)}★
                </Text>
              ) : null}

              {rating ? (
                <View style={styles.rateBlock}>
                  <StarRatingPicker
                    compact
                    value={stars}
                    onChange={setStars}
                    isFavorite={isFavorite}
                    onFavoriteChange={setIsFavorite}
                  />
                  {comparison ? <Text style={styles.compare}>{comparison.diffText}</Text> : null}
                  <Pressable onPress={() => setShowNote((current) => !current)}>
                    <Text style={styles.noteToggle}>{showNote ? "Hide note" : "Add a note"}</Text>
                  </Pressable>
                  {showNote ? (
                    <TextField
                      multiline
                      maxLength={500}
                      value={notes}
                      onChangeText={setNotes}
                      placeholder="What stayed with you?"
                      style={styles.notes}
                    />
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    disabled={submitting || !stars}
                    onPress={() => void handleSaveRating()}
                    style={({ pressed }) => [
                      styles.btn,
                      styles.btnPrimary,
                      (submitting || !stars) && styles.btnDisabled,
                      pressed && stars > 0 && !submitting && styles.btnPressed
                    ]}
                  >
                    <Text style={styles.btnPrimaryText}>
                      {submitting ? "Saving…" : stars ? "Save rating" : "Pick stars first"}
                    </Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => setStep("actions")} style={styles.back}>
                    <Text style={styles.backText}>Back</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.actions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setStep("rate")}
                    style={({ pressed }) => [styles.btn, styles.btnPrimary, pressed && styles.btnPressed]}
                  >
                    <Text style={styles.btnPrimaryText}>Rate</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={onWatchLater}
                    style={({ pressed }) => [styles.btn, styles.btnSecondary, pressed && styles.btnPressed]}
                  >
                    <Text style={styles.btnSecondaryText}>Watch later</Text>
                  </Pressable>
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: "flex-end"
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.62)"
    },
    keyboard: {
      justifyContent: "flex-end",
      maxHeight: "92%"
    },
    sheet: {
      backgroundColor: colors.background,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm
    },
    sheetBody: {
      gap: spacing.md,
      paddingBottom: spacing.sm
    },
    header: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      paddingBottom: spacing.sm
    },
    headerActions: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    kickerPmo: {
      color: colors.accent
    },
    close: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13
    },
    card: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      overflow: "hidden"
    },
    requestBlock: {
      borderLeftColor: colors.accent,
      borderLeftWidth: 2,
      gap: 8,
      paddingLeft: spacing.sm
    },
    requestEyebrow: {
      ...type.display,
      color: colors.accent,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: "uppercase"
    },
    requestPrompt: {
      ...type.quote,
      color: colors.text,
      fontSize: 16,
      lineHeight: 22
    },
    requestMeta: {
      ...type.ui,
      color: colors.muted,
      flex: 1,
      fontSize: 13
    },
    requestSender: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.xs,
      marginTop: 2
    },
    rankHeader: {
      gap: 2,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    cardTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 16,
      lineHeight: 20
    },
    cardYear: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    screen: {
      height: SCREEN_HEIGHT,
      overflow: "hidden"
    },
    screenRate: {
      height: SCREEN_HEIGHT_RATE
    },
    still: {
      ...StyleSheet.absoluteFill
    },
    stillFallback: {
      backgroundColor: colors.border
    },
    screenShade: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.22)"
    },
    cardBody: {
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    tagline: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.2,
      textTransform: "uppercase"
    },
    overview: {
      ...type.ui,
      color: colors.text,
      fontSize: 13,
      lineHeight: 18
    },
    program: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: spacing.sm
    },
    programCopy: {
      flex: 1,
      gap: 4,
      minWidth: 0
    },
    programName: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15
    },
    programMeta: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    },
    reason: {
      ...type.quote,
      color: colors.text,
      fontSize: 16,
      lineHeight: 22
    },
    ratingLine: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    actions: {
      gap: 0
    },
    rateBlock: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      gap: spacing.md,
      paddingTop: spacing.md
    },
    compare: {
      ...type.quote,
      color: colors.text,
      fontSize: 15,
      lineHeight: 20,
      textAlign: "center"
    },
    noteToggle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13,
      textAlign: "center"
    },
    notes: {
      minHeight: 88,
      textAlignVertical: "top"
    },
    btn: {
      alignItems: "center",
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      justifyContent: "center",
      minHeight: 52,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    btnPrimary: {
      backgroundColor: "transparent"
    },
    btnSecondary: {
      backgroundColor: "transparent"
    },
    btnPressed: {
      opacity: 0.6
    },
    btnDisabled: {
      opacity: 0.4
    },
    btnPrimaryText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 15
    },
    btnSecondaryText: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15
    },
    back: {
      alignItems: "center",
      paddingVertical: spacing.xs
    },
    backText: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    }
  });
}
