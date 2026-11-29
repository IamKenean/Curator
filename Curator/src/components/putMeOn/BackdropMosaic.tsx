import { Image, StyleSheet, View } from "react-native";
import { pickMosaicTiles } from "../../lib/putMeOnMosaics";

const MOSAIC_COLUMNS = 2;
const MOSAIC_ROWS = 2;
const MOSAIC_ROW_HEIGHT = 88;
export const MOSAIC_HEIGHT = MOSAIC_ROW_HEIGHT * MOSAIC_ROWS;

type BackdropMosaicProps = {
  pool: string[];
  seed: number;
  salt: string;
};

export function BackdropMosaic({ pool, seed, salt }: BackdropMosaicProps) {
  const tiles = pickMosaicTiles(pool, seed, salt).slice(0, MOSAIC_COLUMNS * MOSAIC_ROWS);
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
              <Image key={`${uri}-${columnIndex}`} resizeMode="cover" source={{ uri }} style={styles.tile} />
            ))}
            {row.length === 1 ? <View style={styles.tile} /> : null}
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
    height: MOSAIC_HEIGHT,
    overflow: "hidden",
    position: "relative",
    width: "100%"
  },
  row: {
    flexDirection: "row",
    height: MOSAIC_ROW_HEIGHT
  },
  tile: {
    flex: 1,
    height: MOSAIC_ROW_HEIGHT
  },
  placeholder: {
    backgroundColor: "rgba(0,0,0,0.18)",
    flex: 1
  },
  shade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.22)"
  }
});
