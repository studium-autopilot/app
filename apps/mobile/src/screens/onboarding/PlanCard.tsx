import {
  isOtherProgramme,
  profileInCatalog,
  semesterOfDate,
  studySemesterNumber,
  unitOf,
} from "@studium-autopilot/core";
import { useMemo, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { amount, count, SPACE, Txt } from "../../ui";
import { useNow } from "../model/useNow";
import type { Flow } from "./flow";
import { programmeName } from "./OnboardingSummary";
import { numbersRow, PlanChart } from "./PlanChart";
import { draftPlan, namesFit, pastPlan, semesterLine } from "./planModel";
import { Marks, MarkTiles, StageCard } from "./StageCards";

/** The strip on a phone's programme step: the whole plan at a glance, and the list keeps the page. */
const STRIP = 52;

/** For a programme the app has no catalog for: the one thing it can't show, said once. */
const NO_PLAN = "Für deinen Studiengang gibt es hier noch keinen Musterstudienplan.";
const NO_TRACK_PLAN = "Für deine Variante gibt es hier noch keinen Musterstudienplan.";

export type PlanSize =
  /** A phone's programme step. */
  | "strip"
  /** A phone: the semesters by number, the student's own in words under them. */
  | "card"
  /** An iPad: each module by its name. */
  | "named";

/** The programme's model plan, drawn the moment it is picked; the student's own semester ringed once the study start is known. */
export function PlanCard({ flow, size }: { flow: Flow; size: PlanSize }) {
  const study = useSnapshotSelector((s) => s.study);
  const { today } = useNow();
  const { fontScale } = useWindowDimensions();
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const { draft, unanswered, started } = flow;
  const other = !unanswered && isOtherProgramme(study.profile);
  const known = !unanswered && !other;
  const start = started ? draft.studyStart : null;
  // Where the study start decides the plan, the one the student has just picked.
  const { track } = profileInCatalog(study.catalog, {
    ...study.profile,
    studyStart: draft.studyStart,
    track: draft.track,
  });
  const plan = useMemo(
    () => (known ? draftPlan(study.profile, start, track) : null),
    [known, study.profile, start, track],
  );
  const unit = unitOf(study.catalog);
  const now = started
    ? studySemesterNumber(
        { ...study.profile, studyStart: draft.studyStart, leaveSemesters: [] },
        today,
        semesterOfDate(today),
      )
    : null;
  const id = known ? `${study.catalog.id} ${typeof track === "string" ? track : ""}` : "none";
  const empty = other ? NO_PLAN : known ? NO_TRACK_PLAN : "Hier entsteht dein Musterstudienplan.";
  if (size === "strip")
    return (
      <StageCard>
        <PlanChart
          plan={plan}
          id={id}
          now={null}
          height={STRIP}
          names={false}
          numbered={false}
          empty={empty}
          unit={unit}
        />
      </StageCard>
    );
  const name = unanswered ? undefined : (programmeName(study.profile, draft.missingName) ?? undefined);
  if (other)
    return (
      <StageCard label={name} style={[styles.middle, styles.fill]}>
        {size === "named" ? <MarkTiles /> : <Marks />}
        <Txt variant={size === "named" ? "body" : "small"} tone="muted" center hyphens={false}>
          {empty}
        </Txt>
      </StageCard>
    );
  const total = plan?.reduce((sum, s) => sum + s.blocks.reduce((of, block) => of + block.ects, 0), 0) ?? 0;
  const wide = size === "named";
  const area = { width: room.width, height: room.height - numbersRow(fontScale) };
  const named = wide && (!plan || !room.width || namesFit(plan, area, unit, fontScale));
  const line = plan && (!named || pastPlan(plan, now)) ? semesterLine(plan, now ?? 1) : null;
  return (
    <StageCard
      label={name}
      end={
        plan
          ? wide
            ? `${count(plan.length, "Semester", "Semester")}, ${amount(total, unit)}`
            : amount(total, unit)
          : undefined
      }
      style={styles.fill}
    >
      <View
        style={styles.chart}
        onLayout={({ nativeEvent: { layout } }) => setRoom({ width: layout.width, height: layout.height })}
      >
        {room.height ? (
          <PlanChart
            plan={plan}
            id={id}
            now={now}
            height={room.height}
            names={named}
            numbered={plan !== null || unanswered}
            empty={empty}
            unit={unit}
          />
        ) : null}
      </View>
      {line ? (
        <Txt variant="small" hyphens={false}>
          {line}
        </Txt>
      ) : null}
    </StageCard>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  middle: { justifyContent: "center", gap: SPACE.m },
  // Its height is the card's, never the chart's: a chart measured by what it drew could only grow.
  chart: { flex: 1, minHeight: 0, overflow: "hidden" },
});
