import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../AppText";
import type { FriendsLeaderboardRow, FriendsLeaderboardTab, FriendsLeaderboards } from "../../lib/friendsFeed";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme";
import { spacing, type } from "../../theme";
import { EmptyState } from "../EmptyState";
import { UserAvatar } from "../UserAvatar";

const METRIC_TABS: {
  id: FriendsLeaderboardTab;
  label: string;
  description: string;
}[] = [
  {
    id: "trust",
    label: "Trust",
    description: "Who nails your taste when they recommend."
  },
  {
    id: "taste",
    label: "Taste",
    description: "Whose ratings sit nearest yours."
  },
  {
    id: "active",
    label: "Active",
    description: "Who has been in the house lately."
  },
  {
    id: "hit_rate",
    label: "Hit rate",
    description: "Who lands the pictures you’d keep."
  }
];

type FriendsLeaderboardsPanelProps = {
  leaderboards: FriendsLeaderboards;
  onOpenProfile: (userId: string) => void;
};

function BillRow({
  row,
  onPress,
  styles
}: {
  row: FriendsLeaderboardRow;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  const first = row.rank === 1;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <Text style={[styles.rank, first && styles.rankFirst]}>No. {row.rank}</Text>
      <UserAvatar profile={row.friend} size={28} />
      <View style={styles.rowCopy}>
        <Text numberOfLines={1} style={styles.name}>
          @{row.friend.username ?? "unknown"}
        </Text>
        {row.badge ? (
          <Text numberOfLines={1} style={styles.badge}>
            {row.badge}
          </Text>
        ) : null}
      </View>
      <View style={styles.stats}>
        <Text style={styles.primary} numberOfLines={2}>
          {String(row.primaryValue ?? "")}
        </Text>
        {row.secondaryValue ? (
          <Text numberOfLines={1} style={styles.secondary}>
            {String(row.secondaryValue)}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function FriendsLeaderboardsPanel({ leaderboards, onOpenProfile }: FriendsLeaderboardsPanelProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [activeTab, setActiveTab] = useState<FriendsLeaderboardTab>("trust");
  const activeMetric = METRIC_TABS.find((tab) => tab.id === activeTab)!;
  const rows = leaderboards[activeTab].filter((row) => Boolean(row.friend?.id));

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text style={styles.kicker}>The house</Text>
        <Text style={styles.quote}>{activeMetric.description}</Text>
      </View>

      <View style={styles.tabs}>
        {METRIC_TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              style={[styles.tab, selected && styles.tabSelected]}
            >
              <Text style={[styles.tabText, selected && styles.tabTextSelected]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {rows.length === 0 ? (
        <EmptyState
          title="No seats yet"
          body={`Add friends and rate more to fill the ${activeMetric.label.toLowerCase()} bill.`}
        />
      ) : (
        <View style={styles.bill}>
          {rows.map((row) => (
            <BillRow
              key={`${row.rank}-${row.friend.id}`}
              row={row}
              onPress={() => onOpenProfile(row.friend.id)}
              styles={styles}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    wrap: {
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
    tabs: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.xs
    },
    tab: {
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.xs + 2
    },
    tabSelected: {
      backgroundColor: colors.text,
      borderColor: colors.text
    },
    tabText: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 12
    },
    tabTextSelected: {
      color: colors.background
    },
    bill: {
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth
    },
    row: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    rowPressed: {
      opacity: 0.88
    },
    rank: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11,
      width: 44
    },
    rankFirst: {
      ...type.display,
      color: colors.text,
      fontSize: 11,
      letterSpacing: 0.8
    },
    rowCopy: {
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
      gap: 2,
      maxWidth: 108
    },
    primary: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 13,
      textAlign: "right"
    },
    secondary: {
      ...type.ui,
      color: colors.muted,
      fontSize: 10,
      textAlign: "right"
    }
  });
}
