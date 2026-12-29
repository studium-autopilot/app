import { StyleSheet, View } from "react-native";
import { ink } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { Hatch } from "./Hatch";
import type { DayPhase } from "./monthPhases";

/** The ground of a day in a phase of the semester: an exam period's red as a trace, a day without lectures hatched. */
export function PhaseGround({ phase }: { phase: DayPhase }) {
  const theme = useTheme();
  if (phase.kind === "examPeriod")
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: theme.tint(theme.eventKinds.exam, "row", theme.colors.card) },
        ]}
      />
    );
  return <Hatch colour={theme.colors.border} step={7} />;
}

/** A phase's name on that ground. */
export function usePhaseInk(): (phase: DayPhase) => string {
  const theme = useTheme();
  const exam = theme.tint(theme.eventKinds.exam, "row", theme.colors.card);
  return (phase) => (phase.kind === "examPeriod" ? ink(theme.look, theme.eventKinds.exam, exam) : theme.colors.muted);
}
