import { StyleSheet, View } from "react-native";
import { RADIUS } from "../tokens/radius";

/** One cell: filled, or an outline. */
export interface StripCell {
  key: string;
  fill?: string;
  /** Opt-in: the outline's colour. */
  edge?: string;
  /** Opt-in: the fill covers only this share from the left (a chapter with some of its sub-chapters ticked), `rest` the others. */
  share?: number;
  rest?: string;
}

/** Things in order as a strip of equal cells sharing the width (a module's chapters): the fill or the outline says what each is. */
export function CellStrip({
  cells,
  height = 22,
  gap = 3,
}: {
  cells: readonly StripCell[];
  height?: number;
  gap?: number;
}) {
  return (
    <View style={[styles.strip, { height, gap }]} accessible={false}>
      {cells.map((cell) => {
        const share = cell.share !== undefined && cell.share < 1 ? Math.max(0, cell.share) : null;
        return (
          <View
            key={cell.key}
            style={[
              styles.cell,
              { backgroundColor: share === null ? cell.fill : cell.rest },
              cell.edge ? [styles.outline, { borderColor: cell.edge }] : null,
            ]}
          >
            {share !== null && cell.fill ? (
              <View style={[styles.part, { width: `${share * 100}%`, backgroundColor: cell.fill }]} />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row" },
  cell: { flex: 1, borderRadius: RADIUS.cell, overflow: "hidden" },
  part: { position: "absolute", left: 0, top: 0, bottom: 0 },
  outline: { borderWidth: 1.5 },
});
