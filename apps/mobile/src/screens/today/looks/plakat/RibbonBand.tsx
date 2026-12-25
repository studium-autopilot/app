import { Pressable, StyleSheet, View } from "react-native";
import { ON_FIELD, PRESSED_OPACITY, RADIUS, TAP, Txt } from "../../../../ui";
import { lineOn, paleOn, paperOf, pastOf } from "./onField";
import { CELL, type Cell, type Ribbon } from "./ribbon";

const DOT = 11;

/** The day at the poster's foot: the class above in white like its door, what is over sunk into the field, the times under it. */
export function RibbonBand({ ribbon, field }: { ribbon: Ribbon; field: string }) {
  const pale = paleOn(field);
  return (
    <View>
      {ribbon.unsure.length ? (
        // Each cell says it to VoiceOver itself.
        <View style={styles.unsure} aria-hidden>
          <Txt variant="small"> </Txt>
          {ribbon.unsure.map((item) => (
            <View
              key={item.left}
              style={[styles.bracket, { left: item.left, width: item.width, borderColor: lineOn(field) }]}
            >
              <Txt variant="small" style={{ color: pale }}>
                je nach Gruppe
              </Txt>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ height: ribbon.height }}>
        {ribbon.cells.map((cell) => (
          <RibbonCell key={cell.block.key} cell={cell} field={field} />
        ))}
        {ribbon.cells
          .filter((cell) => cell.aside)
          .map((cell) => (
            <View
              key={cell.block.key}
              aria-hidden
              style={[styles.aside, { left: cell.left + cell.width + CELL.pad, top: cell.top, height: cell.height }]}
            >
              <Txt variant="small" style={{ color: pale }}>
                je nach Gruppe
              </Txt>
            </View>
          ))}
      </View>
      <View style={[styles.rail, { backgroundColor: lineOn(field) }]}>
        {ribbon.now !== null ? <View style={[styles.now, { left: ribbon.now - DOT / 2, borderColor: field }]} /> : null}
      </View>
      <View aria-hidden>
        <Txt variant="small"> </Txt>
        {ribbon.times.map((item) => (
          <View key={item.left} style={[styles.time, { left: item.left }]}>
            <Txt variant="small" tabular numberOfLines={1} style={{ color: pale }}>
              {item.text}
            </Txt>
          </View>
        ))}
        {ribbon.ends ? (
          <View style={[styles.time, { right: ribbon.ends.right }]}>
            <Txt variant="small" tabular numberOfLines={1} style={{ color: pale }}>
              {ribbon.ends.text}
            </Txt>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function RibbonCell({ cell, field }: { cell: Cell; field: string }) {
  const { block, lead, past, name, second } = cell;
  const hollow = !lead && !past && (block.off || block.unsure);
  const ink = block.off && !lead ? ON_FIELD.amber : past || hollow ? ON_FIELD.ink : ON_FIELD.print;
  const slop = Math.max(0, (TAP - cell.height) / 2);
  return (
    <Pressable
      onPress={block.open}
      accessibilityRole="button"
      accessibilityLabel={block.spoken}
      hitSlop={{ top: slop, bottom: slop }}
      style={({ pressed }) => [
        styles.cell,
        { left: cell.left, top: cell.top, width: cell.width, height: cell.height },
        hollow
          ? { borderWidth: CELL.border, borderColor: ink, borderStyle: block.off ? "dashed" : "solid" }
          : {
              backgroundColor: lead ? ON_FIELD.paper : past ? pastOf(block.colour, field) : paperOf(block.colour),
            },
        pressed ? { opacity: PRESSED_OPACITY } : null,
      ]}
    >
      {name ? (
        <Txt
          variant="meta"
          weight="semibold"
          numberOfLines={1}
          hyphens={false}
          strike={block.off}
          style={[styles.first, { color: ink }]}
        >
          {name}
        </Txt>
      ) : null}
      {second ? (
        <Txt variant="small" tabular numberOfLines={1} hyphens={false} style={[styles.second, { color: ink }]}>
          {second}
        </Txt>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  unsure: { marginBottom: 3 },
  bracket: { position: "absolute", top: 0, bottom: 0, borderBottomWidth: 1 },
  cell: {
    position: "absolute",
    borderRadius: RADIUS.box,
    justifyContent: "center",
    overflow: "hidden",
    paddingHorizontal: CELL.pad,
  },
  aside: { position: "absolute", justifyContent: "center" },
  first: { lineHeight: CELL.name },
  second: { lineHeight: CELL.second },
  rail: { height: 1.5, marginTop: 5, marginBottom: 6 },
  now: {
    position: "absolute",
    top: (1.5 - DOT) / 2,
    width: DOT,
    height: DOT,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    backgroundColor: ON_FIELD.paper,
  },
  time: { position: "absolute", top: 0 },
});
