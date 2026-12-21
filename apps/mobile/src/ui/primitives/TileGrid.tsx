import { Children, isValidElement, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { SPACE } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";

/** How many tiles a row takes: the columns asked for, half as many at the accessibility text sizes. */
export function tileColumns(asked: number, largeText: boolean): number {
  return largeText ? Math.ceil(asked / 2) : asked;
}

/**
 * Tiles in rows of `columns`, equal height per row, or with `fit` each as tall as its own content (Heute: a stretched tile beside
 * a taller one stood half empty, review o3); equal width unless `weights` gives each column its share. At accessibility text
 * sizes half as many per row, equal width: "Bewerbun-gsschluss" broke inside the word in a phone's half.
 */
export function TileGrid({
  columns: asked,
  weights: askedWeights,
  fit = false,
  children,
}: {
  columns: number;
  weights?: readonly number[];
  fit?: boolean;
  children: ReactNode;
}) {
  const { largeText, regular } = useLayout();
  // A phone's tiles 8 pt apart, as Obsidian's; an iPad's 12.
  const gap = regular ? SPACE.m : SPACE.s;
  const columns = tileColumns(asked, largeText);
  const weights = largeText ? undefined : askedWeights;
  const tiles = Children.toArray(children).filter(isValidElement);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < tiles.length; i += columns) rows.push(tiles.slice(i, i + columns));
  return (
    <View style={{ gap }}>
      {rows.map((row, r) => (
        <View key={r} style={[styles.row, fit ? styles.fit : null, { gap }]}>
          {row.map((tile, c) => (
            <View key={c} style={[styles.cell, weights?.[c] !== undefined ? { flex: weights[c] } : null]}>
              {tile}
            </View>
          ))}
          {Array.from({ length: columns - row.length }, (_, i) => (
            <View
              key={`gap${i}`}
              style={[styles.cell, weights?.[row.length + i] !== undefined ? { flex: weights[row.length + i] } : null]}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "stretch" },
  fit: { alignItems: "flex-start" },
  cell: { flex: 1, minWidth: 0 },
});
