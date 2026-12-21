import { StyleSheet, View, type ViewStyle } from "react-native";
import { Hatch } from "./Hatch";
import type { PhaseKind } from "../text/labels";
import { phaseColours } from "../tokens/phaseColours";
import { RADIUS } from "../tokens/radius";
import { Txt } from "../primitives/Text";
import { useTheme } from "../tokens/useTheme";

/** A band's edge, as Prüfungen' period band. */
const EDGE = 1;
/** A phone's rail: thin enough to sit under the day's dots, a band of its own beside a dot. */
export const PHASE_RAIL = 5;
/** Stripes of a band and of a rail; the rail's closer, so a short one still shows its texture. */
const BAND_STEP = 6;
const RAIL_STEP = 3;

interface PhaseShapeProps {
  kind: PhaseKind;
  estimated: boolean;
  continuesLeft?: boolean;
  continuesRight?: boolean;
}

/**
 * A phase's fill and edge. The edge is dashed while the phase is estimated, a lecture-free one as an exam period (review 22.11.:
 * an estimated break looked published). A phone's lecture-free rail is its stripes alone; an estimated one is drawn as the band,
 * its faint stripes in a dashed frame: in the edge's colour its stripes ran into the dash and read as a zig-zag (review 22.11.).
 */
function useShape({ kind, estimated, continuesLeft, continuesRight }: PhaseShapeProps, rail: boolean) {
  const { look } = useTheme();
  const colours = phaseColours(look);
  const exam = kind === "examPeriod";
  const { fill, edge } = exam ? colours.examPeriod : colours.lectureFree;
  const striped = rail && !estimated;
  // Each side's width on its own: react-native-web let an inline `borderWidth` win over a side's, which closed the open sides.
  const frame: ViewStyle =
    exam || !striped
      ? {
          backgroundColor: fill,
          borderColor: edge,
          borderStyle: estimated ? "dashed" : "solid",
          borderTopWidth: EDGE,
          borderBottomWidth: EDGE,
          borderLeftWidth: continuesLeft ? 0 : EDGE,
          borderRightWidth: continuesRight ? 0 : EDGE,
        }
      : {};
  const open = [continuesLeft ? styles.openLeft : null, continuesRight ? styles.openRight : null];
  const hatch = exam ? null : (
    <Hatch colour={striped ? edge : colours.lectureFree.hatch} step={striped ? RAIL_STEP : BAND_STEP} />
  );
  return { frame, open, hatch, text: exam ? colours.examPeriod.text : colours.lectureFree.text };
}

/**
 * A phase of the semester across its days in an iPad's month (`monthPhases`): an exam period as Prüfungen' band, a time without
 * lectures hatched, each edge dashed while estimated. The label is the phase's whole name in up to two lines, or none
 * (`bandLabel`); the selected day's head or list names it whole. Open on a side where it goes on past the week, as a period's
 * chip is.
 */
export function PhaseBand({ label, ...shape }: PhaseShapeProps & { label?: string }) {
  const { frame, open, hatch, text } = useShape(shape, false);
  return (
    <View style={[styles.band, frame, open]}>
      {hatch}
      {label ? (
        <Txt variant="small" style={[styles.label, { color: text }]}>
          {label}
        </Txt>
      ) : null}
    </View>
  );
}

/** The same phase on a phone, under the day's dots: a thin rail without a label, the selected day's head or list names it. */
export function PhaseRail(shape: PhaseShapeProps) {
  const { frame, open, hatch } = useShape(shape, true);
  return <View style={[styles.rail, frame, open]}>{hatch}</View>;
}

/** A legend's sample of a phase, drawn as the month draws it: a band beside the chips, a rail beside the dots. */
export function PhaseSwatch({ kind, estimated, thin }: { kind: PhaseKind; estimated: boolean; thin: boolean }) {
  return (
    <View style={thin ? styles.railSwatch : styles.bandSwatch}>
      {thin ? <PhaseRail kind={kind} estimated={estimated} /> : <PhaseBand kind={kind} estimated={estimated} />}
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    borderRadius: RADIUS.chip,
    paddingHorizontal: 4,
    paddingVertical: 1,
    minHeight: 18,
    overflow: "hidden",
    justifyContent: "center",
  },
  label: { flexShrink: 1 },
  rail: { height: PHASE_RAIL, borderRadius: RADIUS.pill, overflow: "hidden" },
  openLeft: { borderTopLeftRadius: 0, borderBottomLeftRadius: 0, paddingLeft: 6 },
  openRight: { borderTopRightRadius: 0, borderBottomRightRadius: 0 },
  bandSwatch: { width: 22 },
  railSwatch: { width: 16 },
});
