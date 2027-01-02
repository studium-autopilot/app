import { Children, isValidElement, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { SPACE } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";

/** How many tiles a row takes: the columns asked for, half as many at the accessibility text sizes. */
export function tileColumns(asked: number, largeText: boolean): number {
  return largeText ? Math.ceil(asked / 2) : asked;
}

/**
 * Tiles in rows of `columns`, equal in height per row and in width. At accessibility text sizes half as many per row:
 * "Bewerbun-gsschluss" broke inside the word in a phone's half.
 */
export function TileGrid({ columns: asked, children }: { columns: number; children: ReactNode }) {
  const { largeText, regular } = useLayout();
  // A phone's tiles 8 pt apart, as Obsidian's; an iPad's 12.
  const gap = regular ? SPACE.m : SPACE.s;
  const columns = tileColumns(asked, largeText);
  const tiles = Children.toArray(children).filter(isValidElement);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < tiles.length; i += columns) rows.push(tiles.slice(i, i + columns));
  return (
    <View style={{ gap }}>
      {rows.map((row, r) => (
        <View key={r} style={[styles.row, { gap }]}>
          {row.map((tile, c) => (
            <View key={c} style={styles.cell}>
              {tile}
            </View>
          ))}
          {Array.from({ length: columns - row.length }, (_, i) => (
            <View key={`gap${i}`} style={styles.cell} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "stretch" },
  cell: { flex: 1, minWidth: 0 },
});
