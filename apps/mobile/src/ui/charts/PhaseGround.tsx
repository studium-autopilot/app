import { StyleSheet, View } from "react-native";
import { withAlpha } from "../tokens/colour";
import { ink } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { hatchBackground, dashedHatchBackground } from "./hatchBackground";
import type { DayPhase } from "./monthPhases";

const STEP = 7;
/** An estimate is the quieter ground: its dashes stand further apart, and the day's number reads over them. */
const DASHED_STEP = 10;

/**
 * The ground of a day in a phase of the semester: an exam period's red as a trace, a day without lectures striped. An estimated
 * phase is dashes alone, as an estimate's edge is dashed everywhere else: on a phone, which writes no name into its cells, a
 * guess looked published.
 */
export function PhaseGround({ phase }: { phase: DayPhase }) {
  const theme = useTheme();
  const { card, border, borderStrong } = theme.colors;
  const exam = theme.eventKinds.exam;
  const ground =
    phase.kind === "examPeriod"
      ? phase.estimated
        ? dashedHatchBackground(withAlpha(exam, 0.4), card, DASHED_STEP)
        : { backgroundColor: theme.tint(exam, "row", card) }
      : phase.estimated
        ? dashedHatchBackground(borderStrong, card, DASHED_STEP)
        : hatchBackground(border, STEP);
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, ground]} />;
}

/** A phase's name on that ground. */
export function usePhaseInk(): (phase: DayPhase) => string {
  const theme = useTheme();
  const exam = theme.tint(theme.eventKinds.exam, "row", theme.colors.card);
  return (phase) => (phase.kind === "examPeriod" ? ink(theme.look, theme.eventKinds.exam, exam) : theme.colors.muted);
}
