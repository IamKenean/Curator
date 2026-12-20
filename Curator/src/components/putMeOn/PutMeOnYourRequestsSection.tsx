import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import type { ActivePutMeOnRequest } from "../../lib/putMeOnRequests";
import { MAX_USER_PUT_ME_ON_REQUESTS } from "../../lib/putMeOnRequests";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { fonts, spacing } from "../../theme";
import type { TmdbSearchResult } from "../../types";
import { BackdropMosaic } from "./BackdropMosaic";
import { PutMeOnActiveRequestCard } from "./PutMeOnActiveRequestCard";

type PutMeOnYourRequestsSectionProps = {
  requests: ActivePutMeOnRequest[];
  mosaicPool?: string[];
  mosaicSeed?: number;
  hideHeader?: boolean;
  onCreatePress: () => void;
  onDeleteRequest: (requestId: string) => void;
  onOpenFilm?: (film: TmdbSearchResult) => void;
};

export function PutMeOnYourRequestsSection({
  requests,
  mosaicPool = [],
  mosaicSeed = 0,
  hideHeader = false,
  onCreatePress,
  onDeleteRequest,
  onOpenFilm
}: PutMeOnYourRequestsSectionProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const canCreate = requests.length < MAX_USER_PUT_ME_ON_REQUESTS;

  return (
    <View style={styles.section}>
      {hideHeader ? null : (
        <View style={styles.header}>
          <Text style={styles.sectionLabel}>Your requests</Text>
          {canCreate ? (
            <Pressable onPress={onCreatePress} style={styles.createButton}>
              <Ionicons name="add" size={16} color={colors.accent} />
              <Text style={styles.createText}>Create request</Text>
            </Pressable>
          ) : (
            <Text style={styles.fullHint}>2/2 active</Text>
          )}
        </View>
      )}

      {requests.length === 0 ? (
        <View style={styles.emptyCard}>
          <BackdropMosaic pool={mosaicPool} salt="your-empty" seed={mosaicSeed} />
          <Text style={styles.emptyHint}>Ask friends to put you on.</Text>
        </View>
      ) : (
        requests.map((request) => (
          <PutMeOnActiveRequestCard
            key={request.id}
            mosaicPool={mosaicPool}
            mosaicSeed={mosaicSeed}
            request={request}
            onLongPress={() => onDeleteRequest(request.id)}
            onOpenFilm={onOpenFilm}
          />
        ))
      )}
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    section: {
      gap: spacing.sm
    },
    header: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between"
    },
    sectionLabel: {
      color: colors.text,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    createButton: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.xs
    },
    createText: {
      color: colors.accent,
      fontSize: 12,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    fullHint: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    emptyCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 14,
      borderWidth: 1,
      overflow: "hidden"
    },
    emptyHint: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18,
      padding: spacing.md
    }
  });
}
