import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import {
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from "react-native";
import { Text } from "../AppText";
import type { RecOfWeekBoard, RecOfWeekEntry } from "../../lib/recOfWeek";
import { formatRecOfWeekCountdown, REC_OF_WEEK_PREVIEW_COUNT, setRecOfWeekStill } from "../../lib/recOfWeek";
import { getTmdbTitleDetail } from "../../lib/tmdb";
import { getTitleStill } from "../../lib/titleStills";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { fonts, backdropBaseUrl, POSTER_RADIUS, posterBaseUrl, posterHeight, spacing, type } from "../../theme";
import type { TmdbSearchResult, TmdbTitleDetail } from "../../types";
import { UserAvatar } from "../UserAvatar";
import { BackdropStillSheet } from "../BackdropStillSheet";
import { HouseLights } from "../HouseLights";
import { RankNumber } from "../RankNumber";
import { Reveal } from "../Reveal";
import { ReportButton } from "../ReportButton";
import { showError, showToast } from "../Toast";

function isRecOfWeekLeader(entry: RecOfWeekEntry): boolean {
  return entry.rank === 1;
}

const REC_OF_WEEK_CARD_WIDTH = Dimensions.get("window").width - spacing.sm * 2;
const REC_OF_WEEK_LEADER_HERO_HEIGHT = Math.round((REC_OF_WEEK_CARD_WIDTH * 9) / 16);
const REC_OF_WEEK_POSTER_OVERHANG = 32;
const REC_OF_WEEK_POSTER_WIDTH = 72;
const REC_OF_WEEK_POSTER_HEIGHT = posterHeight(REC_OF_WEEK_POSTER_WIDTH);
const REC_OF_WEEK_ROW_POSTER_WIDTH = 32;

type RecOfWeekLeaderboardProps = {
  board: RecOfWeekBoard | null;
  loading?: boolean;
  voting?: boolean;
  onVote: (submissionId: string) => Promise<void>;
  onPostPick: () => void;
  onOpenFilm: (tmdb: TmdbSearchResult) => void;
  /** Called after the viewer blocks someone from a report. */
  onBlocked: () => void;
};

export function RecOfWeekLeaderboard({
  board,
  loading,
  voting,
  onVote,
  onPostPick,
  onOpenFilm,
  onBlocked
}: RecOfWeekLeaderboardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [viewAllOpen, setViewAllOpen] = useState(false);
  const [countdown, setCountdown] = useState("");

  useEffect(() => {
    if (!board) {
      return;
    }

    const tick = () => setCountdown(formatRecOfWeekCountdown(board.endsAt));
    tick();
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
  }, [board]);

  if (loading && !board) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Rec of the week</Text>
        <HouseLights />
      </View>
    );
  }

  if (!board) {
    return null;
  }

  const preview = board.entries.slice(0, REC_OF_WEEK_PREVIEW_COUNT);
  const hasMore = board.entries.length > REC_OF_WEEK_PREVIEW_COUNT;

  function handlePostPress() {
    if (!board?.submissionsEnabled) {
      showError("Posting unavailable", "Run supabase/rec-of-week.sql in Supabase SQL Editor to enable the board.");
      return;
    }
    onPostPick();
  }

  return (
    <>
      <Reveal index={1} style={styles.section}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.sectionLabel}>Rec of the week</Text>
            <Text style={styles.countdown}>
              One film, voted by friends · {countdown || board.countdownLabel} left
            </Text>
          </View>
          <View style={styles.headerActions}>
            {hasMore ? (
              <Pressable onPress={() => setViewAllOpen(true)}>
                <Text style={styles.viewAll}>View all</Text>
              </Pressable>
            ) : null}
            {board.canSubmit || board.canChangePick ? (
              <Pressable onPress={handlePostPress} style={styles.postButton}>
                <Ionicons name={board.canChangePick ? "swap-horizontal" : "add"} size={14} color={colors.accent} />
                <Text style={styles.postButtonText}>{board.canChangePick ? "Change pick" : "Post pick"}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {board.entries.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Nothing on the bill yet</Text>
            <Text style={styles.emptyBody}>
              One pick a week. Friends vote. The top {REC_OF_WEEK_PREVIEW_COUNT} sit here.
            </Text>
            {board.canSubmit ? (
              <Pressable onPress={handlePostPress} style={styles.emptyPostButton}>
                <Text style={styles.emptyPostButtonText}>Post your pick</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={styles.list}>
            {preview.map((entry) =>
              isRecOfWeekLeader(entry) ? (
                <RecOfWeekLeaderCard
                  key={entry.submissionId}
                  entry={entry}
                  selected={board.userVoteSubmissionId === entry.submissionId}
                  voting={voting}
                  votingEnabled={board.votingEnabled}
                  onVote={() => void onVote(entry.submissionId)}
                  onOpenFilm={() => onOpenFilm(entry.tmdb)}
                  onBlocked={onBlocked}
                  styles={styles}
                  colors={colors}
                />
              ) : (
                <RecOfWeekRow
                  key={entry.submissionId}
                  entry={entry}
                  selected={board.userVoteSubmissionId === entry.submissionId}
                  voting={voting}
                  votingEnabled={board.votingEnabled}
                  onVote={() => void onVote(entry.submissionId)}
                  onOpenFilm={() => onOpenFilm(entry.tmdb)}
                  onBlocked={onBlocked}
                  styles={styles}
                  colors={colors}
                />
              )
            )}
          </View>
        )}
      </Reveal>

      <RecOfWeekViewAllModal
        visible={viewAllOpen}
        board={board}
        countdown={countdown || board.countdownLabel}
        voting={voting}
        onClose={() => setViewAllOpen(false)}
        onVote={onVote}
        onOpenFilm={onOpenFilm}
        onBlocked={onBlocked}
      />
    </>
  );
}

function RecOfWeekLeaderCard({
  entry,
  selected,
  voting,
  votingEnabled,
  onVote,
  onOpenFilm,
  onBlocked,
  styles,
  colors
}: {
  entry: RecOfWeekEntry;
  selected: boolean;
  voting?: boolean;
  votingEnabled: boolean;
  onVote: () => void;
  onOpenFilm: () => void;
  onBlocked: () => void;
  styles: ReturnType<typeof createStyles>;
  colors: ColorScheme;
}) {
  const [detail, setDetail] = useState<TmdbTitleDetail | null>(null);
  const [chosenStill, setChosenStill] = useState<string | null>(null);
  const [stillPickerOpen, setStillPickerOpen] = useState(false);
  const [heroWidth, setHeroWidth] = useState(0);
  const heroHeight =
    heroWidth > 0 ? Math.round((heroWidth * 9) / 16) : REC_OF_WEEK_LEADER_HERO_HEIGHT;
  const display = detail ?? entry.tmdb;
  const posterUri = display?.poster_path ? `${posterBaseUrl}${display.poster_path}` : null;
  const yearLabel = display?.year && display.year !== "Unknown" ? display.year : null;

  useEffect(() => {
    let cancelled = false;
    void getTmdbTitleDetail(entry.tmdb.id, entry.tmdb.media_type)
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

    return () => {
      cancelled = true;
    };
  }, [entry.tmdb.id, entry.tmdb.media_type]);

  useEffect(() => {
    if (entry.backdropPath) {
      setChosenStill(entry.backdropPath);
      return;
    }

    let cancelled = false;
    void getTitleStill(entry.user.id, entry.tmdb.id, entry.tmdb.media_type).then((path) => {
      if (!cancelled) {
        setChosenStill(path);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [entry.backdropPath, entry.tmdb.id, entry.tmdb.media_type, entry.user.id]);

  const backdropUri = chosenStill
    ? `${backdropBaseUrl}${chosenStill}`
    : detail?.backdrop_path
      ? `${backdropBaseUrl}${detail.backdrop_path}`
      : null;
  const canEditStill = entry.isOwnSubmission && !entry.isDailyDefault;

  async function handleChooseStill(path: string) {
    setChosenStill(path);
    setStillPickerOpen(false);
    try {
      await setRecOfWeekStill({
        submissionId: entry.submissionId,
        userId: entry.user.id,
        tmdbId: entry.tmdb.id,
        mediaType: entry.tmdb.media_type,
        backdropPath: path
      });
    } catch (error) {
      showError("Could not save still", (error as Error).message);
    }
  }

  function handleVote() {
    if (!votingEnabled) {
      showError("Voting unavailable", "Run supabase/rec-of-week.sql in Supabase SQL Editor to enable weekly voting.");
      return;
    }
    if (entry.isOwnSubmission) {
      showToast("Can't vote for yourself", "Vote for a friend's pick instead.");
      return;
    }
    onVote();
  }

  return (
    <View style={styles.leaderCard}>
      <Pressable
        accessibilityRole="button"
        delayLongPress={420}
        onPress={onOpenFilm}
        onLongPress={canEditStill ? () => setStillPickerOpen(true) : undefined}
        style={({ pressed }) => [pressed && styles.cardPressed]}
      >
        <View style={styles.leaderHeader}>
          <View style={styles.leaderHeaderMain}>
            <RankNumber rank={1} />
            <View style={styles.leaderTitleGroup}>
              <Text numberOfLines={2} style={styles.leaderTitle}>
                {display?.title ?? "Unknown title"}
              </Text>
              {yearLabel ? <Text style={styles.leaderYear}>{yearLabel}</Text> : null}
            </View>
          </View>
          <View style={styles.leaderVoteBlock}>
            {entry.voteCount === 0 || entry.isDailyDefault ? (
              <Text style={styles.leaderPickLabel}>This week's pick</Text>
            ) : (
              <>
                <Text style={styles.leaderVoteCount}>{entry.voteCount}</Text>
                <Text style={styles.leaderVoteLabel}>votes</Text>
              </>
            )}
          </View>
        </View>

        <View
          onLayout={(event) => {
            const width = event.nativeEvent.layout.width;
            if (width > 0 && width !== heroWidth) {
              setHeroWidth(width);
            }
          }}
          style={[styles.leaderHero, { height: heroHeight }]}
        >
          <View style={styles.leaderBannerClip} pointerEvents="none">
            {backdropUri ? (
              <Image contentFit="cover" source={{ uri: backdropUri }} style={styles.leaderBanner} transition={220} />
            ) : posterUri ? (
              <Image contentFit="cover" source={{ uri: posterUri }} style={styles.leaderBanner} blurRadius={10} transition={220} />
            ) : (
              <View style={[styles.leaderBanner, styles.leaderBannerFallback]} />
            )}
            <View style={styles.leaderBannerShade} />
          </View>

          {posterUri ? (
            <View style={styles.leaderPosterFrame}>
              <Image source={{ uri: posterUri }} style={styles.leaderPoster} transition={220} />
            </View>
          ) : null}
        </View>

        <View style={[styles.leaderSummaryBody, { paddingTop: REC_OF_WEEK_POSTER_OVERHANG + spacing.sm }]}>
          {detail?.tagline ? (
            <Text numberOfLines={2} style={styles.leaderTagline}>
              {detail.tagline}
            </Text>
          ) : null}
          {display?.overview ? (
            <Text numberOfLines={2} style={styles.leaderOverview}>
              {display.overview}
            </Text>
          ) : (
            <Text style={styles.leaderOverviewMuted}>No summary available yet.</Text>
          )}
        </View>
      </Pressable>

      <View style={styles.leaderBody}>
        <View style={styles.leaderSenderRow}>
          <UserAvatar profile={entry.user} size={22} />
          <Text numberOfLines={1} style={styles.leaderSenderMeta}>
            {entry.isOwnSubmission ? "Your pick" : `@${entry.user.username}`}
          </Text>
          {entry.isDailyDefault ? null : (
            <ReportButton
              userId={entry.user.id}
              username={entry.user.username}
              contentType="weekly_pick"
              contentId={entry.submissionId}
              excerpt={[entry.tmdb.title, entry.pitch].filter(Boolean).join(": ")}
              noun="pick"
              onBlocked={onBlocked}
            />
          )}
        </View>
        {entry.pitch ? (
          <Text numberOfLines={2} style={styles.leaderPitch}>
            "{entry.pitch}"
          </Text>
        ) : null}
        {entry.isDailyDefault ? (
          <Text style={styles.leaderOwnNote}>No votes yet. Post a pick to start this week&apos;s vote.</Text>
        ) : !entry.isOwnSubmission ? (
          <Pressable
            disabled={voting}
            onPress={handleVote}
            style={[styles.leaderVoteButton, selected && styles.leaderVoteButtonSelected]}
          >
            <Ionicons
              name={selected ? "checkmark" : "heart-outline"}
              size={15}
              color={selected ? colors.accent : colors.text}
            />
            <Text style={[styles.leaderVoteButtonText, selected && styles.leaderVoteButtonTextSelected]}>
              {selected ? "Voted" : "Vote for this pick"}
            </Text>
          </Pressable>
        ) : (
          <Text style={styles.leaderOwnNote}>Leading the board — friends can vote for your pick.</Text>
        )}
      </View>

      <BackdropStillSheet
        visible={stillPickerOpen}
        title={display?.title ?? "Untitled"}
        tmdbId={entry.tmdb.id}
        mediaType={entry.tmdb.media_type}
        selectedPath={chosenStill ?? detail?.backdrop_path ?? null}
        onClose={() => setStillPickerOpen(false)}
        onSelect={(path) => void handleChooseStill(path)}
      />
    </View>
  );
}

function RecOfWeekRow({
  entry,
  selected,
  voting,
  votingEnabled,
  onVote,
  onOpenFilm,
  onBlocked,
  styles,
  colors
}: {
  entry: RecOfWeekEntry;
  selected: boolean;
  voting?: boolean;
  votingEnabled: boolean;
  onVote: () => void;
  onOpenFilm: () => void;
  onBlocked: () => void;
  styles: ReturnType<typeof createStyles>;
  colors: ColorScheme;
}) {
  const posterUri = entry.tmdb.poster_path ? `${posterBaseUrl}${entry.tmdb.poster_path}` : null;

  function handleVote() {
    if (!votingEnabled) {
      showError("Voting unavailable", "Run supabase/rec-of-week.sql in Supabase SQL Editor to enable weekly voting.");
      return;
    }
    if (entry.isOwnSubmission) {
      showToast("Can't vote for yourself", "Vote for a friend's pick instead.");
      return;
    }
    onVote();
  }

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        onPress={onOpenFilm}
        style={({ pressed }) => [styles.rowMain, pressed && styles.cardPressed]}
      >
        <View style={styles.rank}>
          <RankNumber rank={entry.rank} />
        </View>
        {posterUri ? (
          <Image source={{ uri: posterUri }} style={styles.poster} transition={220} />
        ) : (
          <View style={[styles.poster, styles.posterFallback]}>
            <Ionicons name="film-outline" size={14} color={colors.muted} />
          </View>
        )}
        <View style={styles.copy}>
          <Text numberOfLines={1} style={styles.title}>
            {entry.tmdb.title}
          </Text>
          <View style={styles.senderRow}>
            <UserAvatar profile={entry.user} size={18} />
            <Text numberOfLines={1} style={styles.senderMeta}>
              {entry.isOwnSubmission ? "Your pick" : entry.user.username}
            </Text>
          </View>
          {entry.pitch ? (
            <Text numberOfLines={1} style={styles.pitch}>
              "{entry.pitch}"
            </Text>
          ) : null}
        </View>
      </Pressable>
      {entry.isDailyDefault ? null : (
        <ReportButton
          userId={entry.user.id}
          username={entry.user.username}
          contentType="weekly_pick"
          contentId={entry.submissionId}
          excerpt={[entry.tmdb.title, entry.pitch].filter(Boolean).join(": ")}
          noun="pick"
          onBlocked={onBlocked}
        />
      )}
      <View style={styles.voteBlock}>
        {entry.voteCount === 0 || entry.isDailyDefault ? null : (
          <Text style={styles.voteCount}>{entry.voteCount}</Text>
        )}
        {!entry.isOwnSubmission && !entry.isDailyDefault ? (
          <Pressable
            disabled={voting}
            onPress={handleVote}
            style={[styles.voteButton, selected && styles.voteButtonSelected]}
          >
            <Ionicons
              name={selected ? "checkmark" : "heart-outline"}
              size={14}
              color={selected ? colors.accent : colors.text}
            />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function RecOfWeekViewAllModal({
  visible,
  board,
  countdown,
  voting,
  onClose,
  onVote,
  onOpenFilm,
  onBlocked
}: {
  visible: boolean;
  board: RecOfWeekBoard;
  countdown: string;
  voting?: boolean;
  onClose: () => void;
  onVote: (submissionId: string) => Promise<void>;
  onOpenFilm: (tmdb: TmdbSearchResult) => void;
  onBlocked: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <Pressable style={styles.modalBackdrop} onPress={onClose} />
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalTitle}>Rec of the week</Text>
              <Text style={styles.countdown}>
                {board.usingDailyDefaults ? "Resets in" : "Ends in"} {countdown}
              </Text>
            </View>
            <Pressable onPress={onClose}>
              <Text style={styles.modalClose}>Close</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalList}>
            {board.entries.map((entry) =>
              isRecOfWeekLeader(entry) ? (
                <RecOfWeekLeaderCard
                  key={entry.submissionId}
                  entry={entry}
                  selected={board.userVoteSubmissionId === entry.submissionId}
                  voting={voting}
                  votingEnabled={board.votingEnabled}
                  onVote={() => void onVote(entry.submissionId)}
                  onOpenFilm={() => onOpenFilm(entry.tmdb)}
                  onBlocked={onBlocked}
                  styles={styles}
                  colors={colors}
                />
              ) : (
                <RecOfWeekRow
                  key={entry.submissionId}
                  entry={entry}
                  selected={board.userVoteSubmissionId === entry.submissionId}
                  voting={voting}
                  votingEnabled={board.votingEnabled}
                  onVote={() => void onVote(entry.submissionId)}
                  onOpenFilm={() => onOpenFilm(entry.tmdb)}
                  onBlocked={onBlocked}
                  styles={styles}
                  colors={colors}
                />
              )
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    section: {
      gap: spacing.sm
    },
    header: {
      alignItems: "flex-start",
      flexDirection: "row",
      justifyContent: "space-between"
    },
    headerCopy: {
      flex: 1,
      gap: 2
    },
    headerActions: {
      alignItems: "flex-end",
      gap: spacing.xs
    },
    sectionLabel: {
      ...type.display,
      color: colors.text,
      fontSize: 12,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    countdown: {
      ...type.quote,
      color: colors.muted,
      fontSize: 14,
      lineHeight: 19
    },
    viewAll: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    postButton: {
      alignItems: "center",
      flexDirection: "row",
      gap: 4
    },
    postButtonText: {
      color: colors.accent,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    list: {
      gap: 0
    },
    leaderCard: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      overflow: "visible"
    },
    leaderHeader: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm,
      justifyContent: "space-between",
      paddingVertical: spacing.sm + 2
    },
    leaderHeaderMain: {
      alignItems: "center",
      flex: 1,
      flexDirection: "row",
      gap: spacing.sm,
      minWidth: 0
    },
    leaderTitleGroup: {
      flex: 1,
      gap: 1,
      minWidth: 0
    },
    leaderTitle: {
      color: colors.text,
      fontSize: 17,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 20
    },
    leaderYear: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    leaderVoteBlock: {
      alignItems: "flex-end",
      gap: 1,
      maxWidth: 92
    },
    leaderPickLabel: {
      color: colors.muted,
      fontSize: 10,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 13,
      textAlign: "right",
    },
    leaderVoteCount: {
      color: colors.text,
      fontSize: 20,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 22
    },
    leaderVoteLabel: {
      color: colors.muted,
      fontSize: 9,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    leaderHero: {
      overflow: "visible",
      position: "relative"
    },
    leaderBannerClip: {
      ...StyleSheet.absoluteFill,
      overflow: "hidden"
    },
    leaderBanner: {
      ...StyleSheet.absoluteFill
    },
    leaderBannerFallback: {
      backgroundColor: colors.border
    },
    leaderBannerShade: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.066)"
    },
    leaderPosterFrame: {
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: 1,
      bottom: -REC_OF_WEEK_POSTER_OVERHANG,
      height: REC_OF_WEEK_POSTER_HEIGHT,
      overflow: "hidden",
      position: "absolute",
      right: spacing.md,
      width: REC_OF_WEEK_POSTER_WIDTH,
      zIndex: 2
    },
    leaderPoster: {
      height: "100%",
      width: "100%"
    },
    leaderSummaryBody: {
      gap: spacing.xs,
      paddingBottom: spacing.xs
    },
    leaderTagline: {
      ...type.quote,
      color: colors.text,
      fontSize: 15,
      lineHeight: 21
    },
    leaderOverview: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 17
    },
    leaderOverviewMuted: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 17
    },
    leaderBody: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      gap: spacing.sm,
      paddingBottom: spacing.md,
      paddingTop: spacing.sm
    },
    leaderSenderRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm
    },
    leaderSenderMeta: {
      color: colors.text,
      flex: 1,
      fontSize: 13,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    leaderPitch: {
      color: colors.muted,
      fontSize: 12,
      fontStyle: "italic",
      lineHeight: 17
    },
    leaderVoteButton: {
      alignItems: "center",
      alignSelf: "flex-start",
      borderColor: colors.text,
      borderWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.xs,
      minHeight: 40,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    leaderVoteButtonSelected: {
      borderColor: colors.accent
    },
    leaderVoteButtonText: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13
    },
    leaderVoteButtonTextSelected: {
      color: colors.accent
    },
    leaderOwnNote: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      lineHeight: 15
    },
    row: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      paddingVertical: spacing.sm
    },
    rowMain: {
      alignItems: "center",
      flex: 1,
      flexDirection: "row",
      gap: spacing.sm,
      minWidth: 0
    },
    cardPressed: {
      opacity: 0.88
    },
    rank: {
      width: 28
    },
    poster: {
      borderRadius: POSTER_RADIUS,
      height: posterHeight(REC_OF_WEEK_ROW_POSTER_WIDTH),
      width: REC_OF_WEEK_ROW_POSTER_WIDTH
    },
    posterFallback: {
      backgroundColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    copy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    title: {
      color: colors.text,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    senderRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.xs
    },
    senderMeta: {
      color: colors.muted,
      flex: 1,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    pitch: {
      color: colors.muted,
      fontSize: 10,
      fontStyle: "italic"
    },
    voteBlock: {
      alignItems: "center",
      gap: 2,
      minWidth: 28
    },
    voteCount: {
      color: colors.text,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    voteButton: {
      alignItems: "center",
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      height: 28,
      justifyContent: "center",
      width: 28
    },
    voteButtonSelected: {
      borderColor: colors.accent
    },
    emptyCard: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      gap: spacing.sm,
      paddingVertical: spacing.md
    },
    emptyTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15
    },
    emptyBody: {
      ...type.quote,
      color: colors.text,
      fontSize: 15,
      lineHeight: 21
    },
    emptyPostButton: {
      alignSelf: "flex-start",
      justifyContent: "center",
      marginTop: spacing.xs,
      minHeight: 44
    },
    emptyPostButtonText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 15
    },
    modalOverlay: {
      flex: 1,
      justifyContent: "flex-end"
    },
    modalBackdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.72)"
    },
    modalSheet: {
      backgroundColor: colors.background,
      maxHeight: "80%",
      paddingBottom: spacing.xl
    },
    modalHeader: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg
    },
    modalTitle: {
      color: colors.text,
      fontSize: 18,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    modalClose: {
      color: colors.accent,
      fontSize: 14,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    modalList: {
      gap: spacing.xs,
      padding: spacing.lg,
      paddingTop: spacing.md
    }
  });
}
