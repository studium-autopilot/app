import { StyleSheet, useWindowDimensions, View } from "react-native";
import { textLine, textScale, Txt } from "../primitives/Text";
import { time } from "../text/format";
import { TYPE } from "../tokens/theme";
import { chipLines, chipText, linesHold } from "./chipText";
import { chipHeight, EventChip } from "./EventChip";
import { lanesHeight, weekLanes, type LanePiece, type MonthEntry } from "./monthLanes";

const GAP = 2;
/** What a chip's text loses to the slot's and its own padding, its frame and its mark. */
const INSET = 20;
/** Cells this wide put a date's time in front of its name. */
const TIMED = 100;

/** The height of a lane of periods, a line each, with the gap under it. A deadline's frame is taller, and never a period. */
export function laneHeight(fontScale: number): number {
  return Math.ceil(textLine("small", fontScale)) + 2 + GAP;
}

type EntryPiece = Extract<LanePiece, { kind: "entry" }>;

/** A piece's label in at most `lines` lines of its cells, and how many it takes. */
function chipLabel({ entry, span }: EntryPiece, cell: number, lines: number, scale: number) {
  const timed = entry.minute !== undefined && entry.last === entry.first && cell >= TIMED;
  const room = { width: cell * span - INSET, size: TYPE.small * scale };
  const label = chipText(entry, timed && entry.minute !== undefined ? time(entry.minute) : null, (text) =>
    linesHold(text, room, lines),
  );
  return { label, lines: Math.min(lines, chipLines(label, room)) };
}

/**
 * As many lanes of a week as stand in `height`, each as tall as its longest name in two lines (`lines`); a fuller day's rest is
 * "+n". Names take one line where two leave a day nothing but its "+2", which named neither date (an 11-inch iPad's November),
 * and where not even one lane stands at large text in a low window: the second line stood cut in half.
 */
export function lanesIn(
  monday: string,
  entries: readonly MonthEntry[],
  { cell, height, fontScale }: { cell: number; height: number; fontScale: number },
): { rows: LanePiece[][]; lines: number } {
  const scale = textScale("small", fontScale);
  const fitting = (lines: number) => {
    const sizes = {
      chip: (piece: EntryPiece) =>
        chipHeight(
          piece.entry.kind,
          chipLabel(piece, cell, lines, scale).lines * textLine("small", fontScale),
          piece.entry.unsure,
        ),
      least: laneHeight(fontScale) - GAP,
      gap: GAP,
    };
    for (let lanes = MOST_LANES; lanes > 0; lanes--) {
      const { rows } = weekLanes(monday, entries, lanes);
      if (lanesHeight(rows, sizes) <= height) return { rows, lines };
    }
    return null;
  };
  const whole = fitting(2);
  if (whole && !whole.rows[0]?.some((piece) => piece.kind === "more")) return whole;
  return fitting(1) ?? { rows: weekLanes(monday, entries, 1).rows, lines: 1 };
}

const MOST_LANES = 8;

/**
 * A week's dates in lanes over its seven days, up to `lines` lines each: a period as a bar across its days, a single date as a chip in its
 * day, "+n" where a day has more. The month and the week's head draw them alike; taps go through to the day.
 */
export function LaneRows({ rows, cell, lines = 1 }: { rows: readonly LanePiece[][]; cell: number; lines?: number }) {
  const { fontScale } = useWindowDimensions();
  const height = laneHeight(fontScale) - GAP;
  const scale = textScale("small", fontScale);
  return (
    <View style={styles.rows} pointerEvents="none">
      {rows.map((row, i) => (
        <View key={i} style={[styles.row, { minHeight: height }]}>
          {row.map((piece) =>
            piece.kind === "gap" ? (
              <View key={piece.from} style={{ width: cell * piece.span }} />
            ) : piece.kind === "more" ? (
              <View key={piece.from} style={[styles.slot, { width: cell }]}>
                <Txt variant="small" tone="muted" style={styles.more}>
                  {`+${piece.count}`}
                </Txt>
              </View>
            ) : (
              <View key={piece.from} style={[styles.slot, { width: cell * piece.span }]}>
                <EventChip
                  kind={piece.entry.kind}
                  label={chipLabel(piece, cell, lines, scale).label}
                  lines={lines}
                  bar={piece.entry.last > piece.entry.first}
                  unsure={piece.entry.unsure}
                  continuesLeft={piece.continuesLeft}
                  continuesRight={piece.continuesRight}
                />
              </View>
            ),
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: GAP },
  row: { flexDirection: "row", alignItems: "flex-start" },
  slot: { paddingHorizontal: GAP },
  more: { paddingLeft: 4 },
});
