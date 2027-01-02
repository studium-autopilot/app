import type { IsoDate, MilestoneKind } from "@studium-autopilot/core";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { PRESSED_OPACITY, RADIUS, SPACE, Txt, useTheme } from "../../ui";
import { Diamond, GoalMark, HERE, StationMark } from "./JourneyMarks";
import { journeySteps, type JourneyStep } from "./journeySteps";
import { spokenDetail, type JourneyView } from "./journeyModel";

/**
 * The Studienreise stacked, for the accessibility text sizes (Philip, 23.12.): on the winding path two stations' names ran into
 * each other and the milestones lost theirs. The same stations, milestones, "Du bist hier" and goal in one column from top to
 * bottom (`journeySteps`), each name beside its mark with all the room it needs; the line walked so far full, the rest pale. A
 * tap on a station selects its semester; a tap on a milestone says when it is and selects its semester, as on the path.
 */
export function JourneyList({
  view,
  today,
  selected,
  onSelect,
}: {
  view: JourneyView;
  today: IsoDate;
  selected: string | null;
  onSelect: (semester: string) => void;
}) {
  const [opened, setOpened] = useState<MilestoneKind | null>(null);
  const steps = journeySteps(view, today);
  return (
    <View>
      {steps.map((step, index) => (
        <Step key={step.key} step={step} first={index === 0} last={index === steps.length - 1}>
          {content(step)}
        </Step>
      ))}
    </View>
  );

  function content(step: JourneyStep): ReactNode {
    if (step.kind === "here") return <Here />;
    if (step.kind === "goal") {
      const { goal } = view;
      return (
        <View style={styles.row} accessible accessibilityLabel={goal.accessibilityLabel}>
          <Rail>
            <GoalMark reached={goal.reached} late={goal.late} />
          </Rail>
          <Names lines={goal.lines} tone={goal.late ? "warn" : goal.reached ? "good" : "accentText"} />
        </View>
      );
    }
    if (step.kind === "station") {
      const { station } = step;
      const chosen = selected === station.key;
      return (
        <Pressable
          onPress={() => {
            setOpened(null);
            onSelect(station.key);
          }}
          accessibilityRole="button"
          accessibilityState={{ selected: chosen }}
          accessibilityLabel={station.accessibilityLabel}
          style={({ pressed }) => [styles.row, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <Rail>
            <StationMark station={station} selected={chosen} />
          </Rail>
          <Names lines={station.lines} tone={station.extra ? "warn" : chosen ? "accentText" : "text"} />
        </Pressable>
      );
    }
    const { milestone } = step;
    const open = opened === milestone.kind;
    return (
      <Pressable
        onPress={() => {
          setOpened(open ? null : milestone.kind);
          if (milestone.semester) onSelect(milestone.semester);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${milestone.title}, ${spokenDetail(milestone)}`}
        style={({ pressed }) => [styles.row, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <Rail>
          <Diamond state={milestone.state} open={open} />
        </Rail>
        <View style={styles.names}>
          <Txt variant="meta">{milestone.title}</Txt>
          {open ? (
            <Txt variant="meta" tone="muted">
              {spokenDetail(milestone)}
            </Txt>
          ) : null}
        </View>
      </Pressable>
    );
  }
}

const RAIL = 44;

/** A step with the piece of the line it stands on: from the row's top edge to its bottom, none beyond the first and the last. */
function Step({
  step,
  first,
  last,
  children,
}: {
  step: JourneyStep;
  first: boolean;
  last: boolean;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const look = (walked: boolean) =>
    walked
      ? { width: 3.5, backgroundColor: colors.progress }
      : { width: 2, marginHorizontal: 0.75, backgroundColor: colors.border };
  return (
    <View>
      <View pointerEvents="none" style={styles.line}>
        <View style={[styles.half, first ? null : look(step.walkedTo)]} />
        <View style={[styles.half, last ? null : look(step.walkedFrom)]} />
      </View>
      {children}
    </View>
  );
}

function Rail({ children }: { children: ReactNode }) {
  return <View style={styles.rail}>{children}</View>;
}

function Names({ lines, tone }: { lines: readonly [string, string]; tone: "text" | "accentText" | "warn" | "good" }) {
  return (
    <View style={styles.names}>
      <Txt variant="meta" weight="semibold" tone={tone}>
        {lines[0]}
      </Txt>
      <Txt variant="meta" tone="muted" tabular>
        {lines[1]}
      </Txt>
    </View>
  );
}

function Here() {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Rail>
        <View style={[styles.spot, { backgroundColor: colors.progress, borderColor: colors.accentSoft }]} />
      </Rail>
      <View style={[styles.pill, { backgroundColor: colors.accent }]}>
        <Txt variant="label" tone="onAccent">
          {HERE}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.s, minHeight: 44, paddingVertical: SPACE.xs },
  rail: { width: RAIL, minHeight: 36, alignItems: "center", justifyContent: "center" },
  names: { flex: 1 },
  line: { position: "absolute", top: 0, bottom: 0, left: 0, width: RAIL, alignItems: "center" },
  half: { flex: 1 },
  spot: { width: 16, height: 16, borderRadius: RADIUS.pill, borderWidth: 3 },
  pill: { paddingHorizontal: SPACE.s, paddingVertical: 2, borderRadius: RADIUS.pill, flexShrink: 1 },
});
