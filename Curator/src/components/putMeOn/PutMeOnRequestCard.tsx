import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import type { PutMeOnRequest } from "../../lib/putMeOnRequests";
import { MAX_PUT_ME_ON_RESPONSES } from "../../lib/putMeOnRequests";
import { openReportFlow } from "../../lib/moderation";
import { useAuth } from "../../providers/AuthProvider";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { fonts, spacing, type } from "../../theme";
import { TextAction } from "../TextAction";
import type { TmdbSearchResult } from "../../types";
import { UserAvatar } from "../UserAvatar";
import { BackdropMosaic } from "./BackdropMosaic";
import { PutMeOnExampleFilms } from "./PutMeOnExampleFilms";
import { PutMeOnGenreTags } from "./PutMeOnGenreTags";

type PutMeOnRequestCardProps = {
  request: PutMeOnRequest;
  mosaicPool?: string[];
  mosaicSeed?: number;
  onPutThemOn: (ownerId: string, requestId: string) => void;
  onOpenFilm?: (film: TmdbSearchResult) => void;
  /** Called after the viewer blocks the request's owner, so the list can drop it. */
  onOwnerBlocked?: (ownerId: string) => void;
};

export function PutMeOnRequestCard({
  request,
  mosaicPool = [],
  mosaicSeed = 0,
  onPutThemOn,
  onOpenFilm,
  onOwnerBlocked
}: PutMeOnRequestCardProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const isOwn = user?.id === request.user.id;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const timerLabel = request.daysLeft <= 0 ? "Ends today" : `${request.daysLeft}d left`;

  function handlePutThemOn() {
    onPutThemOn(request.user.id, request.id);
  }

  function handleReport() {
    openReportFlow({
      reportedUserId: request.user.id,
      username: request.user.username,
      contentType: "put_me_on_request",
      contentId: request.id,
      excerpt: request.prompt,
      title: "Report this request",
      onBlocked: () => onOwnerBlocked?.(request.user.id)
    });
  }

  return (
    <View style={styles.card}>
      <BackdropMosaic pool={mosaicPool} salt={request.id} seed={mosaicSeed} />
      <View style={styles.cardBody}>
      <View style={styles.header}>
        <UserAvatar profile={request.user} size={36} />
        <View style={styles.headerCopy}>
          <Text style={styles.name}>{request.user.username}</Text>
          <Text style={styles.looking}>
            is looking for · <Text style={styles.timerText}>{timerLabel}</Text>
          </Text>
        </View>
        {isOwn ? null : (
          <Pressable
            accessibilityLabel="Report request"
            accessibilityRole="button"
            hitSlop={8}
            onPress={handleReport}
          >
            <Ionicons name="ellipsis-horizontal" size={18} color={colors.muted} />
          </Pressable>
        )}
      </View>

      <Text style={styles.prompt}>“{request.prompt}”</Text>
      <PutMeOnGenreTags genres={request.genres} />
      <Text style={styles.meta}>
        {request.responseCount} {request.responseCount === 1 ? "person" : "people"} put them on · {request.filmCount}/
        {MAX_PUT_ME_ON_RESPONSES} films
      </Text>

      <PutMeOnExampleFilms
        films={request.exampleFilms}
        responseExtraCount={request.extraCount}
        responseFilms={request.hiddenPosters}
        onOpenFilm={onOpenFilm}
      />

      <TextAction label="Put them on" onPress={handlePutThemOn} />
      </View>
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    card: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      paddingBottom: spacing.sm
    },
    cardBody: {
      gap: spacing.sm,
      paddingTop: spacing.md
    },
    header: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm
    },
    headerCopy: {
      flex: 1,
      gap: 1,
      minWidth: 0
    },
    name: {
      color: colors.text,
      fontSize: 15,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    looking: {
      color: colors.muted,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    prompt: {
      ...type.quote,
      color: colors.text,
      fontSize: 18,
      lineHeight: 26
    },
    meta: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    timerText: {
      color: colors.accent
    }
  });
}
