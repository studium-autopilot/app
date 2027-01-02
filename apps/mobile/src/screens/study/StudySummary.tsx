import {
  overallGrade,
  trackRules,
  unitOf,
  type AmountUnit,
  type OrientationStatus,
  type StudyData,
  type StudyProgress,
} from "@studium-autopilot/core";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import {
  amount,
  Card,
  decimal,
  joinParts,
  ORIENTATION_LABEL,
  RangeBar,
  SlotMeter,
  SPACE,
  Txt,
  unitName,
  useLayout,
} from "../../ui";
import { gradeTile } from "../today/gradeTile";
import { DegreeBalance } from "./DegreeBalance";
import type { ForecastView } from "./journeyModel";
import { gradeParts, gradeProvisional } from "./gradeParts";
import { orientationSlots } from "./studyModel";

/** A fact of the summary as a block of its own: its name in capitals, its value, a line under it; `grow` is its share of the row. */
function Fact({
  label,
  spoken,
  grow = 1,
  children,
}: {
  label: string;
  spoken: string;
  grow?: number;
  children: ReactNode;
}) {
  const { largeText } = useLayout();
  return (
    <View
      style={[styles.fact, largeText ? null : { flexGrow: grow, flexBasis: 0 }]}
      accessible
      accessibilityLabel={spoken}
    >
      <Txt variant="caps" tone="muted">
        {label}
      </Txt>
      {children}
    </View>
  );
}

/** A fact on a phone's full line: its name, what draws it, and its value at the line's end. */
function Line({ label, spoken, children }: { label: string; spoken: string; grow?: number; children: ReactNode }) {
  return (
    <View style={styles.line} accessible accessibilityLabel={spoken}>
      <Txt variant="label" tone="muted">
        {label}
      </Txt>
      {children}
    </View>
  );
}

const FORECAST_TONE = { late: "warn", onTrack: "text", done: "good" } as const;

/**
 * "How am I doing?", the first thing on Studium (Philip, 23.12.): the Gesamtnote, the ECTS done and planned on one bar, the
 * Orientierungsprüfung (or Fristmodule) in slots and how long the study takes. Each stands here and nowhere else on the page:
 * what makes up the grade is `GradeCard`'s, the way there the Studienverlauf's. On a phone grade and ECTS lead side by side as
 * Heute's tiles do, the other two follow on a line each; on an iPad the four stand in one row; at the accessibility sizes they
 * stack. A fact the programme or the student doesn't have (no Orientierungsprüfung, no Gesamtnote in Zahnmedizin, nothing yet to
 * forecast from) is left out.
 * A further exam with a deadline (a Staatsexamen's Zwischenprüfung) has its own line after the Orientierungsprüfung.
 * A degree made of parts has each part's ECTS and Orientierungsprüfung under them (`DegreeBalance`).
 */
export function StudySummary({
  study,
  progress,
  plannedEcts,
  forecast,
}: {
  study: StudyData;
  progress: StudyProgress;
  plannedEcts: number;
  forecast: ForecastView | null;
}) {
  const { regular, largeText } = useLayout();
  const { catalog, modules, profile, courses } = study;
  const { earned, total, additional } = progress.ects;
  const composed = catalog.composition !== undefined && progress.ects.parts !== undefined;
  const orientation = composed ? null : progress.ects.orientation;
  const rules = trackRules(catalog, profile.track);
  const exams = [
    ...(orientation ? [{ status: orientation, rule: rules.orientation }] : []),
    ...(progress.ects.furtherDeadlines ?? []).map((status, index) => ({
      status,
      rule: rules.furtherDeadlines?.[index],
    })),
  ].flatMap(({ status, rule }) => {
    const slots = orientationSlots(study, status, rule);
    return slots ? [{ status, slots }] : [];
  });
  const unit = unitOf(catalog);
  const planned = Math.min(total, Math.max(earned, plannedEcts));
  const overall = overallGrade(catalog, modules, profile.track, courses);
  // In Heute's words, without the Zielnote: that is `GradeCard`'s.
  const grade = gradeTile(overall, null, catalog.grades);
  const gradeNote = grade.sub ?? (!grade.words && gradeProvisional(gradeParts(study), catalog) ? "vorläufig" : null);
  const columns = regular && !largeText;
  const ectsNote = joinParts(
    planned > earned ? `${decimal(planned)} geplant` : null,
    additional ? `+ ${decimal(additional)} Zusatz` : null,
    // No ordinance names a number of Leistungen: the total is the app's own count.
    unit === "proof" ? "App-Zählung" : null,
  );
  const Rest = columns ? Fact : Line;
  const forecastName = forecast?.state === "done" ? "Abschluss" : "Prognose";
  return (
    <Card>
      <View style={[styles.facts, largeText ? styles.stacked : null]}>
        {overall.none ? null : (
          <Fact label="Gesamtnote" spoken={["Gesamtnote", grade.value, gradeNote].filter(Boolean).join(", ")}>
            <Txt variant={grade.words ? "title500" : "metric"} tabular>
              {grade.value}
            </Txt>
            {gradeNote ? (
              <Txt variant="meta" tone="muted">
                {gradeNote}
              </Txt>
            ) : null}
          </Fact>
        )}
        <Fact
          label={unitName(unit)}
          grow={columns ? 1.4 : 1}
          spoken={`${unitName(unit)}: ${decimal(earned)} von ${total} bestanden, ${decimal(planned)} geplant${additional ? `, ${decimal(additional)} Zusatz` : ""}`}
        >
          <Txt variant="metric" tabular>
            {decimal(earned)}
            <Txt variant="meta" tone="muted" tabular>
              {` / ${total}`}
            </Txt>
          </Txt>
          <RangeBar done={earned} planned={planned} min={total} max={total} height={8} />
          {ectsNote ? (
            <Txt variant="meta" tone="muted" tabular>
              {ectsNote}
            </Txt>
          ) : null}
        </Fact>
        {columns ? rest() : null}
      </View>
      {composed ? <DegreeBalance study={study} ects={progress.ects} /> : null}
      {columns ? null : rest()}
    </Card>
  );

  function rest() {
    return (
      <>
        {exams.map(({ status, slots }) => (
          <Rest
            key={status.kind}
            label={ORIENTATION_LABEL[status.kind].name}
            grow={1.3}
            spoken={orientationSpoken(status, unit)}
          >
            <View style={styles.slots}>
              <SlotMeter slots={slots} accessibilityLabel="" />
            </View>
            <Txt variant="meta" tone={status.met ? "good" : "text"} tabular style={columns ? null : styles.end}>
              {status.met ? ORIENTATION_LABEL[status.kind].done : `${decimal(status.ects)} / ${status.required}`}
            </Txt>
          </Rest>
        ))}
        {forecast ? (
          <Rest label={forecastName} spoken={`${forecastName}: ${forecast.text}`}>
            <Txt
              variant={columns ? "title500" : "meta"}
              tone={FORECAST_TONE[forecast.state]}
              style={columns ? null : styles.end}
            >
              {forecast.text}
            </Txt>
          </Rest>
        ) : null}
      </>
    );
  }
}

function orientationSpoken(orientation: OrientationStatus, unit: AmountUnit): string {
  const { name } = ORIENTATION_LABEL[orientation.kind];
  const passed = orientation.passed.length ? `, ${orientation.passed.join(", ")}` : "";
  return `${name}: ${decimal(orientation.ects)} von ${amount(orientation.required, unit)}${passed}`;
}

const styles = StyleSheet.create({
  facts: { flexDirection: "row", columnGap: SPACE.xl, rowGap: SPACE.m },
  stacked: { flexDirection: "column" },
  fact: { gap: SPACE.xs, minWidth: 0 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: SPACE.s,
    rowGap: SPACE.xs,
    minHeight: 20,
  },
  slots: { minHeight: 22, justifyContent: "center" },
  end: { marginLeft: "auto" },
});
