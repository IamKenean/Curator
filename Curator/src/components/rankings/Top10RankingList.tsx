import { useCallback, useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import DraggableFlatList, { type RenderItemParams } from "react-native-draggable-flatlist";
import { useTheme } from "../../providers/ThemeProvider";
import type { ColorScheme } from "../../theme/colorSchemes";
import { spacing } from "../../theme";
import type { UserRanking } from "../../types";
import { Top10EmptySlotCard, Top10RankingRow } from "./Top10RankingRow";

type Top10RankingListProps = {
  items: UserRanking[];
  onReorder: (items: UserRanking[]) => void;
  onRemove: (item: UserRanking) => void;
  emptySlots?: number;
  readOnly?: boolean;
};

function rankingKey(item: UserRanking) {
  return `${item.media_type}-${item.tmdb_id}`;
}

export function Top10RankingList({
  items,
  onReorder,
  onRemove,
  emptySlots = 0,
  readOnly = false
}: Top10RankingListProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  // Remount after drop clears leftover cell transforms (blank gaps). Epoch keeps
  // identity stable during the drag itself so tiles don't flicker mid-move.
  const [listEpoch, setListEpoch] = useState(0);

  const handleDragEnd = useCallback(
    ({ data }: { data: UserRanking[] }) => {
      onReorder(data.map((item) => ({ ...item })));
      requestAnimationFrame(() => {
        setListEpoch((epoch) => epoch + 1);
      });
    },
    [onReorder]
  );

  const renderItem = useCallback(
    ({ item, drag, isActive, getIndex }: RenderItemParams<UserRanking>) => {
      const rankPosition = (getIndex() ?? 0) + 1;
      return (
        <View style={styles.cell}>
          <Top10RankingRow
            item={item}
            rankPosition={rankPosition}
            drag={readOnly ? undefined : drag}
            isActive={isActive}
            onRemove={readOnly ? undefined : () => onRemove(item)}
          />
        </View>
      );
    },
    [onRemove, readOnly, styles.cell]
  );

  const renderReadOnlyItem = useCallback(
    ({ item, index }: { item: UserRanking; index: number }) => (
      <View style={styles.cell}>
        <Top10RankingRow item={item} rankPosition={index + 1} />
      </View>
    ),
    [styles.cell]
  );

  const footer =
    emptySlots > 0 ? (
      <View style={styles.emptySlots}>
        {Array.from({ length: emptySlots }).map((_, index) => (
          <Top10EmptySlotCard
            key={`empty-${index}`}
            isFirstSlot={items.length === 0 && index === 0}
            readOnly={readOnly}
          />
        ))}
      </View>
    ) : null;

  if (readOnly) {
    return (
      <FlatList
        contentContainerStyle={styles.listContent}
        data={items}
        keyExtractor={rankingKey}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        renderItem={renderReadOnlyItem}
        showsVerticalScrollIndicator
        style={styles.list}
        ListFooterComponent={footer ?? undefined}
      />
    );
  }

  return (
    <DraggableFlatList
      key={`rankings-${listEpoch}`}
      activationDistance={8}
      // Unanimated scroll applies this every frame — keep it tiny or #1→#3 slingshots to #10.
      autoscrollSpeed={10}
      autoscrollThreshold={56}
      containerStyle={styles.listContainer}
      contentContainerStyle={styles.listContent}
      data={items}
      // Let the lifted card travel with the finger past the viewport edge so autoscroll can engage.
      dragItemOverflow
      keyExtractor={rankingKey}
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
      onDragEnd={handleDragEnd}
      renderItem={renderItem}
      showsVerticalScrollIndicator
      style={styles.list}
      ListFooterComponent={footer ?? undefined}
    />
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    list: {
      flex: 1
    },
    listContainer: {
      flex: 1
    },
    listContent: {
      paddingBottom: spacing.xl * 2,
      paddingHorizontal: spacing.sm,
      paddingTop: spacing.xs
    },
    cell: {
      paddingBottom: spacing.md
    },
    emptySlots: {
      gap: spacing.md,
      marginTop: spacing.xs
    }
  });
}
