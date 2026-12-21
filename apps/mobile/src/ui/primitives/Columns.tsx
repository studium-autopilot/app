import { Children, isValidElement, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { balanceColumns, evenColumns } from "./columnBalance";
import { SPACE } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";

/**
 * Cards or groups of different heights side by side on an iPad, each at its own height, in columns of about equal length
 * (`heights`: an estimate per child, in lines). Unlike `TileGrid` no row stretches a short card and no last card stands beside
 * empty cells. `measured`: once every card has laid out, the split follows their measured heights, the columns ending as close
 * together as the cards allow (Kontakte's offices: an estimate in lines left them 200 pt apart, review o3); until then the
 * cards lay out unseen in the estimate's split, so none jumps to another column in view. The columns are equally wide, so a
 * card is as tall in any of them. At accessibility text sizes half as many columns, as `TileGrid`.
 */
export function Columns({
  columns: asked,
  heights,
  measured = false,
  children,
}: {
  columns: number;
  heights: readonly number[];
  measured?: boolean;
  children: ReactNode;
}) {
  const { largeText, regular } = useLayout();
  const gap = regular ? SPACE.m : SPACE.s;
  const columns = largeText ? Math.ceil(asked / 2) : asked;
  const items = Children.toArray(children).filter(isValidElement);
  const keys = items.map((item, i) => String(item.key ?? i));
  const [sizes, setSizes] = useState<Readonly<Record<string, number>>>({});
  const known = measured ? keys.map((key) => sizes[key]) : [];
  const ready = known.length > 0 && known.every((h) => h !== undefined);
  const split = ready
    ? evenColumns(
        known.map((h) => (h as number) + gap),
        columns,
      )
    : balanceColumns(
        items.map((_, i) => heights[i] ?? 1),
        columns,
      );
  const record = (key: string, height: number) =>
    setSizes((old) => (old[key] === Math.round(height) ? old : { ...old, [key]: Math.round(height) }));
  return (
    <View style={[styles.row, { gap }, measured && !ready ? styles.unseen : null]}>
      {split.map((indices, c) => (
        <View key={c} style={[styles.column, { gap }]}>
          {indices.map((i) =>
            measured ? (
              <View key={keys[i]} onLayout={(e) => record(keys[i] as string, e.nativeEvent.layout.height)}>
                {items[i]}
              </View>
            ) : (
              items[i]
            ),
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start" },
  column: { flex: 1, minWidth: 0 },
  unseen: { opacity: 0 },
});
