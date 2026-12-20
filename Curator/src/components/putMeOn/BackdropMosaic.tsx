import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { pickMosaicTiles } from "../../lib/putMeOnMosaics";
import { Text } from "../AppText";
import { fonts } from "../../theme";

const MOSAIC_COLUMNS = 2;
const MOSAIC_ROWS = 2;
const MOSAIC_ROW_HEIGHT = 88;
export const MOSAIC_HEIGHT = MOSAIC_ROW_HEIGHT * MOSAIC_ROWS;
const SLOT_COUNT = MOSAIC_COLUMNS * MOSAIC_ROWS;

type BackdropMosaicProps = {
  pool: string[];
  seed: number;
  salt: string;
  /**
   * Adaptive put-on fill: 1 = full bleed, 2 = halves, 3 = thirds, 4 = 2×2.
   * Pass only the filled film URIs (length 0–4).
   */
  fillUris?: string[];
  /** Expected film count while art is still resolving (shows idle black, not decorative pool). */
  fillExpectedCount?: number;
  /** @deprecated Use fillUris */
  fillSlots?: (string | null)[];
  onPressSlot?: (index: number) => void;
};

function Tile({
  uri,
  onPress,
  widthPct,
  height
}: {
  uri: string;
  onPress?: () => void;
  widthPct: `${number}%`;
  height: number;
}) {
  const frameStyle = { width: widthPct as `${number}%`, height };

  const image = <Image contentFit="cover" source={{ uri }} style={styles.image} />;

  if (!onPress) {
    return <View style={[styles.tileFrame, frameStyle]}>{image}</View>;
  }

  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.tileFrame, frameStyle]}>
      {image}
    </Pressable>
  );
}

function ProgressiveFill({
  uris,
  onPressSlot
}: {
  uris: string[];
  onPressSlot?: (index: number) => void;
}) {
  const count = Math.min(uris.length, 4);

  if (count === 0) {
    // Empty seats for the four picks, so a new request doesn't read as a broken black box.
    return (
      <View style={styles.emptySlots}>
        {Array.from({ length: SLOT_COUNT }, (_, index) => (
          <View key={`open-${index}`} style={styles.emptySlot}>
            <Text style={styles.emptySlotNumber}>{index + 1}</Text>
          </View>
        ))}
      </View>
    );
  }

  if (count === 1) {
    return (
      <Tile uri={uris[0]!} height={MOSAIC_HEIGHT} widthPct="100%" onPress={onPressSlot ? () => onPressSlot(0) : undefined} />
    );
  }

  if (count === 2) {
    return (
      <View style={styles.rowFill}>
        {uris.slice(0, 2).map((uri, index) => (
          <Tile
            key={`half-${index}-${uri}`}
            uri={uri}
            height={MOSAIC_HEIGHT}
            widthPct="50%"
            onPress={onPressSlot ? () => onPressSlot(index) : undefined}
          />
        ))}
      </View>
    );
  }

  if (count === 3) {
    return (
      <View style={styles.rowFill}>
        {uris.slice(0, 3).map((uri, index) => (
          <Tile
            key={`third-${index}-${uri}`}
            uri={uri}
            height={MOSAIC_HEIGHT}
            widthPct="33.333%"
            onPress={onPressSlot ? () => onPressSlot(index) : undefined}
          />
        ))}
      </View>
    );
  }

  return (
    <View style={styles.quad}>
      <View style={styles.quadRow}>
        {uris.slice(0, 2).map((uri, index) => (
          <Tile
            key={`q-top-${index}-${uri}`}
            uri={uri}
            height={MOSAIC_ROW_HEIGHT}
            widthPct="50%"
            onPress={onPressSlot ? () => onPressSlot(index) : undefined}
          />
        ))}
      </View>
      <View style={styles.quadRow}>
        {uris.slice(2, 4).map((uri, index) => (
          <Tile
            key={`q-bot-${index}-${uri}`}
            uri={uri}
            height={MOSAIC_ROW_HEIGHT}
            widthPct="50%"
            onPress={onPressSlot ? () => onPressSlot(index + 2) : undefined}
          />
        ))}
      </View>
    </View>
  );
}

export function BackdropMosaic({
  pool,
  seed,
  salt,
  fillUris,
  fillExpectedCount,
  fillSlots,
  onPressSlot
}: BackdropMosaicProps) {
  const progressive =
    fillUris ??
    (fillSlots ? fillSlots.filter((uri): uri is string => Boolean(uri)) : undefined);

  const inFillMode = progressive != null || fillExpectedCount != null;

  if (inFillMode) {
    return (
      <View style={styles.wrap}>
        <ProgressiveFill uris={progressive ?? []} onPressSlot={onPressSlot} />
        <View pointerEvents="none" style={styles.shade} />
      </View>
    );
  }

  const tiles = pickMosaicTiles(pool, seed, salt).slice(0, SLOT_COUNT);
  const rows: string[][] = [];
  for (let index = 0; index < tiles.length; index += MOSAIC_COLUMNS) {
    rows.push(tiles.slice(index, index + MOSAIC_COLUMNS));
  }

  return (
    <View style={styles.wrap}>
      {rows.length > 0 ? (
        rows.map((row, rowIndex) => (
          <View key={`row-${rowIndex}`} style={styles.row}>
            {row.map((uri, columnIndex) => (
              <Image key={`${uri}-${columnIndex}`} contentFit="cover" source={{ uri }} style={styles.legacyTile} />
            ))}
            {row.length === 1 ? <View style={styles.legacyTile} /> : null}
          </View>
        ))
      ) : (
        <View style={styles.placeholder} />
      )}
      <View pointerEvents="none" style={styles.shade} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: "#000",
    height: MOSAIC_HEIGHT,
    overflow: "hidden",
    position: "relative",
    width: "100%"
  },
  row: {
    flexDirection: "row",
    height: MOSAIC_ROW_HEIGHT
  },
  legacyTile: {
    flex: 1,
    height: MOSAIC_ROW_HEIGHT
  },
  tileFrame: {
    backgroundColor: "#111",
    overflow: "hidden"
  },
  image: {
    height: "100%",
    width: "100%"
  },
  emptySlots: {
    flexDirection: "row",
    gap: 8,
    height: MOSAIC_HEIGHT,
    padding: 12,
    width: "100%"
  },
  emptySlot: {
    alignItems: "center",
    borderColor: "rgba(255,255,255,0.22)",
    borderRadius: 2,
    borderStyle: "dashed",
    borderWidth: 1,
    flex: 1,
    justifyContent: "center"
  },
  emptySlotNumber: {
    color: "rgba(255,255,255,0.4)",
    fontFamily: fonts.display,
    fontSize: 18
  },
  rowFill: {
    flexDirection: "row",
    height: MOSAIC_HEIGHT,
    width: "100%"
  },
  quad: {
    height: MOSAIC_HEIGHT,
    width: "100%"
  },
  quadRow: {
    flexDirection: "row",
    height: MOSAIC_ROW_HEIGHT,
    width: "100%"
  },
  placeholder: {
    backgroundColor: "rgba(0,0,0,0.18)",
    flex: 1
  },
  shade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.18)"
  }
});
