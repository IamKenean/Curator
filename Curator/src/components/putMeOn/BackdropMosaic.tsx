import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { pickMosaicTiles } from "../../lib/putMeOnMosaics";
import { Text } from "../AppText";
import { fonts } from "../../theme";

const EMPTY_HEIGHT = 112;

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
  /** Shown dimmed while nobody has put them on yet (the "in the vein of" posters). */
  emptyUris?: string[];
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

  const image = (
    <Image cachePolicy="memory-disk" contentFit="cover" source={{ uri }} style={styles.image} transition={180} />
  );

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
  emptyUris = [],
  onPressSlot
}: {
  uris: string[];
  emptyUris?: string[];
  onPressSlot?: (index: number) => void;
}) {
  const count = Math.min(uris.length, 4);
  if (count === 0) {
    // A dim strip of what they asked about, until the first film comes in.
    return (
      <View style={styles.emptyStrip}>
        {emptyUris.slice(0, 3).map((uri) => (
          <Image
            key={uri}
            cachePolicy="memory-disk"
            contentFit="cover"
            source={{ uri }}
            style={styles.emptyPoster}
            transition={180}
          />
        ))}
        <View pointerEvents="none" style={styles.emptyShade}>
          <Text style={styles.emptyLabel}>Fills as people put you on</Text>
        </View>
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
  onPressSlot,
  emptyUris
}: BackdropMosaicProps) {
  const progressive =
    fillUris ??
    (fillSlots ? fillSlots.filter((uri): uri is string => Boolean(uri)) : undefined);

  const inFillMode = progressive != null || fillExpectedCount != null;

  if (inFillMode) {
    const empty = (progressive ?? []).length === 0;
    return (
      <View style={[styles.wrap, empty && styles.wrapEmpty]}>
        <ProgressiveFill uris={progressive ?? []} emptyUris={emptyUris} onPressSlot={onPressSlot} />
        {empty ? null : <View pointerEvents="none" style={styles.shade} />}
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
              <Image
                key={`${uri}-${columnIndex}`}
                cachePolicy="memory-disk"
                contentFit="cover"
                source={{ uri }}
                style={styles.legacyTile}
                transition={180}
              />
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
    backgroundColor: "#111",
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
  wrapEmpty: {
    height: EMPTY_HEIGHT
  },
  emptyStrip: {
    flexDirection: "row",
    height: EMPTY_HEIGHT,
    width: "100%"
  },
  emptyPoster: {
    flex: 1,
    height: EMPTY_HEIGHT,
    opacity: 0.35
  },
  emptyShade: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.62)",
    justifyContent: "center"
  },
  emptyLabel: {
    color: "#fff",
    fontFamily: fonts.display,
    fontSize: 10,
    letterSpacing: 1.2,
    textTransform: "uppercase"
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
    backgroundColor: "#111",
    flex: 1
  },
  shade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.18)"
  }
});
