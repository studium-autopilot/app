import { StyleSheet, useWindowDimensions, View, type ViewStyle } from "react-native";
import { chipColours, unsureExamChip, type ChipKind, type ChipShape } from "../tokens/chipColours";
import type { DateKind } from "../text/labels";
import { Txt } from "../primitives/Text";
import { useTheme } from "../tokens/useTheme";
import { CLEAR_COLOUR } from "../tokens/colour";
import { RADIUS } from "../tokens/radius";

export type { ChipKind } from "../tokens/chipColours";

/**
 * A kind's colour for its symbol and date block: an exam period the exam's red, as Prüfungen colours its band; a lecture-free
 * entry the neutral slate, a day on which nothing is due (in the teaching colour it read as a lecture).
 */
export function useKindColour(): (kind: DateKind) => string {
  const { colors, eventKinds, categories } = useTheme();
  return (kind) =>
    kind === "deadline"
      ? colors.warn
      : kind === "examPeriod"
        ? eventKinds.exam
        : kind === "lectureFree"
          ? categories.neutral
          : eventKinds[kind];
}

/** A frame's and an edge's width. */
const FRAME = 1.5;
const EDGE = 3;
const PAD_Y = 1;
const LEAST = 18;

/** A chip's height with `text` points of label: a frame comes on top of it. */
export function chipHeight(kind: ChipKind, text: number, unsure = false): number {
  const framed = kind === "deadline" || (kind === "exam" && unsure);
  return Math.max(LEAST, text + 2 * PAD_Y + (framed ? 2 * FRAME : 0));
}

/** The event's diamond in a chip, centred on the label's first line (small text: 16 pt, growing up to 1.6 times). */
const CHIP_DOT = 6;
/** A diamond's side: its diagonal fills the box. */
const side = (box: number) => Math.round((box / Math.SQRT2) * 2) / 2;
const LINE = 16;

/**
 * An event in an iPad's month grid and its legend, shaped by its kind (`chipColours`): an exam solid, a deadline framed,
 * teaching with an edge, a single event, mostly optional, as plain text after a small diamond, so what the student must do stands
 * out. The label fits its lines (`chipText`). A period's bar that goes on past the week's edge (or past a "+n") is drawn open on
 * that side: no frame or edge, no rounding.
 */
export function EventChip({
  kind,
  label,
  lines = 1,
  bar,
  unsure,
  continuesLeft,
  continuesRight,
}: {
  kind: ChipKind;
  label?: string;
  /** The label's lines at most. */
  lines?: number;
  /** A period across its days: filled, so it reads as one bar. */
  bar?: boolean;
  /** Not published yet (`MonthEntry`). */
  unsure?: boolean;
  continuesLeft?: boolean;
  continuesRight?: boolean;
}) {
  const { look } = useTheme();
  const { shape, fill, mark, text } = kind === "exam" && unsure ? unsureExamChip(look) : chipColours(look, kind);
  const { fontScale } = useWindowDimensions();
  const dotTop = (Math.round(LINE * Math.min(fontScale, 1.6)) - CHIP_DOT) / 2;
  const open = [continuesLeft ? styles.openLeft : null, continuesRight ? styles.openRight : null];
  return (
    <View
      style={[
        styles.chip,
        { backgroundColor: shape === "diamond" && !bar ? CLEAR_COLOUR : fill },
        SHAPE_STYLE[shape],
        { borderColor: mark, borderStyle: unsure && shape === "frame" ? "dashed" : "solid" },
        open,
      ]}
    >
      {shape === "diamond" ? (
        <View style={[styles.dot, { marginTop: dotTop }]}>
          <View style={[DOT_STYLE.diamond, { width: side(CHIP_DOT), height: side(CHIP_DOT), backgroundColor: mark }]} />
        </View>
      ) : null}
      {label ? (
        <Txt
          variant="small"
          weight={shape === "diamond" ? undefined : "medium"}
          numberOfLines={lines}
          style={[styles.label, { color: text }]}
        >
          {label}
        </Txt>
      ) : null}
    </View>
  );
}

const SHAPE_STYLE: Readonly<Record<ChipShape, ViewStyle | null>> = {
  solid: null,
  frame: { borderWidth: FRAME },
  edge: { borderLeftWidth: EDGE },
  diamond: null,
};

/** A phone's mark for a kind in a box of `KIND_DOT`: exam a filled dot, deadline a ring, teaching a square, event a diamond. */
export const KIND_DOT = 7;

export function KindDot({ kind }: { kind: ChipKind }) {
  const { look } = useTheme();
  const { shape, mark } = chipColours(look, kind);
  return (
    <View style={styles.dotBox}>
      <View style={[DOT_STYLE[shape], shape === "frame" ? { borderColor: mark } : { backgroundColor: mark }]} />
    </View>
  );
}

const DOT_STYLE: Readonly<Record<ChipShape, ViewStyle>> = {
  solid: { width: KIND_DOT, height: KIND_DOT, borderRadius: KIND_DOT / 2 },
  frame: { width: KIND_DOT, height: KIND_DOT, borderRadius: KIND_DOT / 2, borderWidth: FRAME },
  edge: { width: KIND_DOT - 1, height: KIND_DOT - 1, borderRadius: RADIUS.hair },
  diamond: { width: side(KIND_DOT), height: side(KIND_DOT), transform: [{ rotate: "45deg" }] },
};

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "flex-start",
    borderRadius: RADIUS.chip,
    paddingHorizontal: 4,
    paddingVertical: PAD_Y,
    minHeight: LEAST,
    overflow: "hidden",
  },
  label: { flexShrink: 1 },
  dot: { width: CHIP_DOT, height: CHIP_DOT, marginRight: 4, alignItems: "center", justifyContent: "center" },
  openLeft: { borderLeftWidth: 0, borderTopLeftRadius: 0, borderBottomLeftRadius: 0, paddingLeft: 6 },
  openRight: { borderRightWidth: 0, borderTopRightRadius: 0, borderBottomRightRadius: 0 },
  dotBox: { width: KIND_DOT, height: KIND_DOT, alignItems: "center", justifyContent: "center" },
});
