import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import type { PutMeOnSort } from "../../lib/putMeOnFeed";
import type { PutMeOnRequest } from "../../lib/putMeOnRequests";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { fonts, spacing } from "../../theme";
import type { TmdbSearchResult } from "../../types";
import { BackdropMosaic } from "./BackdropMosaic";
import { PutMeOnRequestCard } from "./PutMeOnRequestCard";

const SORT_LABELS: Record<PutMeOnSort, string> = {
  most_responses: "Most responses",
  ending_soon: "Ending soon"
};

type PutMeOnRequestsPanelProps = {
  openRequests: PutMeOnRequest[];
  sortBy: PutMeOnSort;
  mosaicPool?: string[];
  mosaicSeed?: number;
  hideHeader?: boolean;
  onPutThemOn: (ownerId: string, requestId: string) => void;
  onCycleSort: () => void;
  onOpenFilm?: (film: TmdbSearchResult) => void;
};

export function PutMeOnRequestsPanel({
  openRequests,
  sortBy,
  mosaicPool = [],
  mosaicSeed = 0,
  hideHeader = false,
  onPutThemOn,
  onCycleSort,
  onOpenFilm
}: PutMeOnRequestsPanelProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  // Owners blocked from a card's report flow drop out right away; the next feed load filters them server-side.
  const [blockedOwnerIds, setBlockedOwnerIds] = useState<Set<string>>(() => new Set());

  const sortedOpen = useMemo(() => {
    const copy = openRequests.filter((request) => !blockedOwnerIds.has(request.user.id));
    if (sortBy === "most_responses") {
      copy.sort((a, b) => b.responseCount - a.responseCount);
      return copy;
    }
    if (sortBy === "ending_soon") {
      copy.sort((a, b) => a.daysLeft - b.daysLeft);
      return copy;
    }
    return copy;
  }, [blockedOwnerIds, openRequests, sortBy]);

  return (
    <View style={styles.section}>
      {hideHeader ? null : (
        <View style={styles.header}>
          <Text style={styles.sectionLabel}>Open requests</Text>
          <Pressable onPress={onCycleSort} style={styles.sortButton}>
            <Text style={styles.sortText}>{SORT_LABELS[sortBy]}</Text>
            <Ionicons name="chevron-down" size={12} color={colors.text} />
          </Pressable>
        </View>
      )}

      {sortedOpen.length === 0 ? (
        <View style={styles.emptyCard}>
          <BackdropMosaic pool={mosaicPool} salt="open-empty" seed={mosaicSeed} />
          <View style={styles.emptyCopy}>
            <Ionicons name="people-outline" size={22} color={colors.muted} />
            <Text style={styles.emptyTitle}>No open requests</Text>
            <Text style={styles.emptyBody}>When friends ask for recs, they'll show up here.</Text>
          </View>
        </View>
      ) : (
        <View style={styles.panelBody}>
          {sortedOpen.map((request) => (
            <PutMeOnRequestCard
              key={request.id}
              mosaicPool={mosaicPool}
              mosaicSeed={mosaicSeed}
              request={request}
              onOpenFilm={onOpenFilm}
              onPutThemOn={onPutThemOn}
              onOwnerBlocked={(ownerId) => setBlockedOwnerIds((prev) => new Set(prev).add(ownerId))}
            />
          ))}
        </View>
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
      justifyContent: "space-between",
      minHeight: 24
    },
    sectionLabel: {
      color: colors.text,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
    },
    sortButton: {
      alignItems: "center",
      flexDirection: "row",
      gap: 2
    },
    sortText: {
      color: colors.text,
      fontSize: 11,
      fontFamily: fonts.uiMedium,
      fontWeight: "400"
    },
    panelBody: {
      gap: spacing.sm
    },
    emptyCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 14,
      borderWidth: 1,
      overflow: "hidden"
    },
    emptyCopy: {
      alignItems: "center",
      gap: spacing.xs,
      padding: spacing.lg
    },
    emptyTitle: {
      color: colors.text,
      fontSize: 16,
      fontFamily: fonts.uiMedium,
      fontWeight: "400",
      marginTop: spacing.xs
    },
    emptyBody: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18,
      textAlign: "center"
    }
  });
}
