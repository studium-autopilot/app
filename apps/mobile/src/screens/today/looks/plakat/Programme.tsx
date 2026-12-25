import { StyleSheet, View } from "react-native";
import { ON_FIELD, SPACE, TAP, Txt } from "../../../../ui";
import { Press } from "../parts";
import { Serif } from "../Serif";
import { lineOn, paleOn } from "./onField";
import type { ProgrammeRow } from "./programmeRows";
import { usePoster } from "./usePoster";

/** Classes as a poster lists its programme: the time in the serif, the name, what is different about it, the room. */
export function Programme({ rows, field }: { rows: readonly ProgrammeRow[]; field: string }) {
  const { large } = usePoster();
  if (!rows.length) return null;
  return (
    <View>
      {rows.map(({ block, time, notes, changed, room, building }) => (
        <Press
          key={block.key}
          onPress={block.open}
          label={block.spoken}
          style={[styles.row, large ? styles.stacked : null, { borderColor: lineOn(field) }]}
        >
          <Serif size={20} colour={ON_FIELD.ink} leading={1.2}>
            {time}
          </Serif>
          <View style={large ? null : styles.grow}>
            <Txt variant="denseTitle" strike={block.off} style={{ color: ON_FIELD.ink }}>
              {block.name}
            </Txt>
            {notes.length ? (
              <Txt variant="meta" style={{ color: changed ? ON_FIELD.amber : paleOn(field) }}>
                {notes.join(", ")}
              </Txt>
            ) : null}
          </View>
          {room ? (
            <View style={large ? null : styles.room}>
              <Txt variant="denseTitle" style={[large ? null : styles.right, { color: ON_FIELD.ink }]}>
                {room}
              </Txt>
              {building ? (
                <Txt variant="meta" style={[large ? null : styles.right, { color: paleOn(field) }]}>
                  {building}
                </Txt>
              ) : null}
            </View>
          ) : null}
        </Press>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.m,
    minHeight: TAP,
    paddingVertical: SPACE.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  stacked: { flexDirection: "column", alignItems: "flex-start", gap: 0, paddingVertical: SPACE.s },
  grow: { flex: 1, minWidth: 0 },
  room: { flexShrink: 1, maxWidth: "45%" },
  right: { textAlign: "right" },
});
