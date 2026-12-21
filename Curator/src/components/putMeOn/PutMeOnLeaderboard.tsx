import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import { ContentSubTabs } from "../ContentSubTabs";
import type { LeaderboardEntry } from "../../lib/putMeOnFeed";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { spacing, type } from "../../theme";
import { UserAvatar } from "../UserAvatar";

type LeaderboardTab = "trust" | "responses" | "for_you";

const TABS: { id: LeaderboardTab; label: string; hint: string }[] = [
  { id: "trust", label: "Trust", hint: "Who you believe." },
  { id: "responses", label: "Responses", hint: "Who keeps answering." },
  { id: "for_you", label: "For you", hint: "Who answered your asks." }
];

const TAB_LABELS = TABS.map((tab) => tab.label);

type PutMeOnLeaderboardProps = {
  entries: LeaderboardEntry[];
};

function sortEntries(entries: LeaderboardEntry[], tab: LeaderboardTab) {
  const sorted = [...entries].sort((a, b) => {
    if (tab === "trust") {
      return b.trustPercent - a.trustPercent;
    }
    if (tab === "responses") {
      return b.responseCount - a.responseCount;
    }
    return b.responsesToYou - a.responsesToYou;
  });

  return sorted.map((entry, index) => ({
    ...entry,
    rank: index + 1
  }));
}

function statValue(entry: LeaderboardEntry, tab: LeaderboardTab) {
  if (tab === "trust") {
    return {
      primary: `${entry.trustPercent}%`,
      secondary: `${entry.responseCount} responses`
    };
  }
  if (tab === "responses") {
    return {
      primary: String(entry.responseCount),
      secondary: `${entry.trustPercent}% trust`
    };
  }
  return {
    primary: String(entry.responsesToYou),
    secondary: `${entry.responseCount} total`
  };
}

export function PutMeOnLeaderboard({ entries }: PutMeOnLeaderboardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [activeTab, setActiveTab] = useState<LeaderboardTab>("trust");
  const visibleEntries = useMemo(() => sortEntries(entries, activeTab), [entries, activeTab]);
  const active = TABS.find((tab) => tab.id === activeTab)!;

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.kicker}>Among friends</Text>
        <Text style={styles.quote}>{active.hint}</Text>
      </View>

      <ContentSubTabs
        align="start"
        tabs={TAB_LABELS}
        activeTab={active.label}
        onTabPress={(label) => setActiveTab(TABS.find((tab) => tab.label === label)?.id ?? "trust")}
        tone="quiet"
      />

      <View style={styles.bill}>
        {visibleEntries.map((entry) => {
          const stats = statValue(entry, activeTab);
          const first = entry.rank === 1;
          return (
            <View key={entry.user.id} style={styles.row}>
              <Text style={[styles.rank, first && styles.rankFirst]}>{entry.rank}</Text>
              <UserAvatar profile={entry.user} size={28} />
              <View style={styles.copy}>
                <Text numberOfLines={1} style={styles.name}>
                  @{entry.user.username}
                </Text>
                {entry.badge ? (
                  <Text numberOfLines={1} style={styles.badge}>
                    {entry.badge}
                  </Text>
                ) : null}
              </View>
              <View style={styles.stats}>
                <Text style={styles.primary}>{stats.primary}</Text>
                <Text style={styles.secondary}>{stats.secondary}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    section: {
      gap: spacing.md
    },
    header: {
      gap: spacing.xs
    },
    kicker: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    quote: {
      ...type.quote,
      color: colors.text,
      fontSize: 16,
      lineHeight: 22
    },
    bill: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth
    },
    row: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      paddingVertical: spacing.sm
    },
    rank: {
      ...type.display,
      color: colors.muted,
      fontSize: 18,
      fontVariant: ["tabular-nums"],
      lineHeight: 20,
      width: 28
    },
    rankFirst: {
      color: colors.accent,
      fontSize: 24,
      lineHeight: 26
    },
    copy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    name: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 14
    },
    badge: {
      ...type.quote,
      color: colors.text,
      fontSize: 13,
      lineHeight: 17
    },
    stats: {
      alignItems: "flex-end",
      gap: 2
    },
    primary: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13
    },
    secondary: {
      ...type.ui,
      color: colors.muted,
      fontSize: 10
    }
  });
}
