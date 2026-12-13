import { bestGrade, overallGrade, passLimit, targetOn, targetOutlook, type GradeScale as Scale, type StudyData, type TargetOutlook } from "@studium-autopilot/core";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Card } from "../../ui/Card";
import { averageGrade, decimal, joinParts, percent } from "../../ui/format";
import { averageOn, typedGrade } from "../../ui/gradeText";
import { GradeScale, Mark, type GradeMark, type GradeMarkKind } from "../../ui/GradeScale";
import { ProgressBar } from "../../ui/ProgressBar";
import { Row } from "../../ui/Row";
import { RowGroup } from "../../ui/RowGroup";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { PART_MISSING, PART_SLOT_LABEL } from "../settings/profileChoices";
import { gradeParts, type GradePart } from "./studyModel";

const OUTLOOK: Readonly<Record<Exclude<TargetOutlook["kind"], "needs" | "done" | "unreachable">, string>> = {
  none: "Ab der ersten Note steht hier der nötige Schnitt",
  safe: "Sicher: Bestehen reicht",
  // Parts on two scales (a Nebenfach in Punkten): one mean exists only once one of them is graded.
  mixed: "Der nötige Schnitt steht hier, sobald ein Fach fertig benotet ist",
};

/**
 * The scale bar's ticks: the whole German grades; on the points scale where the Notenstufen of a single exam begin (sehr gut
 * from 16, gut 13, vollbefriedigend 10, befriedigend 7, ausreichend 4; AT Nebenfach Rechtswissenschaft § 18 (1)).
 */
function ticksOf(scale: Scale): number[] {
  if (scale.kind === "points") return [16, 13, 10, 7, 4];
  const ticks: number[] = [];
  for (let value = Math.ceil(bestGrade(scale)); value <= passLimit(scale); value++) ticks.push(value);
  return ticks;
}

/** What the grades to come need, on the degree's scale or, where the outlook names a part, on that part's. */
function outlookText(outlook: TargetOutlook, scale: Scale, parts: readonly GradePart[]): string {
  if (outlook.kind === "needs") {
    const part = outlook.part === undefined ? undefined : parts[outlook.part];
    if (part?.own) return `Im Schnitt ${averageOn(outlook.average, part.own.scale)} in den übrigen Modulen von ${part.name} nötig`;
    return `Im Schnitt ${averageOn(outlook.average, scale)} in den übrigen Modulen nötig`;
  }
  if (outlook.kind === "done") return outlook.reached ? "Erreicht" : "Nicht erreicht";
  if (outlook.kind === "unreachable") {
    if (scale.kind === "points") return `Nicht mehr erreichbar, auch nicht mit lauter ${scale.max} Punkten`;
    return parts.some((part) => part.own) ? "Nicht mehr erreichbar" : "Nicht mehr erreichbar, auch nicht mit lauter 1,0";
  }
  return OUTLOOK[outlook.kind];
}

function Legend({ items }: { items: readonly { kind: GradeMarkKind; text: string }[] }) {
  return (
    <View style={styles.legend}>
      {items.map((item) => (
        <View key={item.kind} style={styles.legendItem}>
          <View style={styles.legendMark}>
            <Mark kind={item.kind} />
          </View>
          <Txt variant="meta" tone="text" tabular>
            {item.text}
          </Txt>
        </View>
      ))}
    </View>
  );
}

/**
 * Gesamtnote: the grade in the display serif, then on the scale from the best grade to the pass limit, with its weighted parts, the Zielnote and the mean
 * the open modules still need; under it each part with its mean and how much of it is graded, which is how far the open
 * modules can still move the grade. Then the Zielnote row (→ Deine Angaben). Shown once there is a grade or a Zielnote. A degree
 * made of parts lists its parts' Fachnoten with their shares (`gradeParts`), a slot the app has no catalog for under them; its
 * Gesamtnote stays provisional until every part is there. Everything is on the degree's scale (Punkte from 18 down to 4 for a
 * Nebenfach Rechtswissenschaft on its own); a part on its own scale shows its Fachnote in Punkten and the grade it counts as.
 */
export function GradeCard({ study }: { study: StudyData }) {
  const { catalog, modules, profile, courses } = study;
  const overall = overallGrade(catalog, modules, profile.track, courses);
  const scale = catalog.grades;
  const target = targetOn(scale, profile.targetGrade);
  if (overall.grade === null && target === undefined) return null;
  const outlook = targetOutlook(catalog, modules, profile.track, target, courses);
  // Every average here cut after the scale's decimals, never rounded (BRPO 2021 § 19 Abs. 3 Satz 3): the parts' means stay
  // uncut in the sum (BT § 13), so `grade` would show 1,77 beside a Gesamtnote of 1,76.
  const decimals = scale.decimals;
  const parts = gradeParts(study);
  const average = (value: number) => averageOn(value, scale, decimals);
  // A mean on a part's own scale has no place on the degree's bar.
  const needed = outlook.kind === "needs" && outlook.part === undefined ? outlook.average : null;
  const said = outlookText(outlook, scale, parts);
  const weighted = parts.length > 1;
  const missing = catalog.composition?.missing ?? [];
  const provisional = (weighted && parts.some((part) => part.mean === null)) || missing.length > 0;
  const marks: GradeMark[] = [
    ...(weighted ? parts.flatMap((part) => (part.mean === null ? [] : [{ value: part.mean, kind: "part" as const }])) : []),
    ...(target !== undefined ? [{ value: target, kind: "target" as const }] : []),
    ...(needed !== null ? [{ value: needed, kind: "needed" as const }] : []),
    ...(overall.grade !== null ? [{ value: overall.grade, kind: "overall" as const }] : []),
  ];
  const legend = [
    ...(overall.grade !== null ? [{ kind: "overall" as const, text: "Gesamtnote" }] : []),
    ...(target !== undefined ? [{ kind: "target" as const, text: `Zielnote ${typedGrade(target, scale)}` }] : []),
    ...(needed !== null ? [{ kind: "needed" as const, text: `nötig ${average(needed)}` }] : []),
    ...(marks.some((mark) => mark.kind === "part") ? [{ kind: "part" as const, text: catalog.composition ? "Fachnoten" : "Teilnoten" }] : []),
  ];
  // A part in Punkten: its Fachnote as its ordinance writes it, two decimals cut, and the grade the table gives it.
  const partValue = (part: GradePart) =>
    part.own ? (part.own.mean === null ? null : averageOn(part.own.mean, part.own.scale)) : part.mean === null ? null : average(part.mean);
  const counted = (part: GradePart) => (part.own && part.mean !== null ? `zählt als ${averageGrade(part.mean, 1)}` : null);
  const partLabel = (part: GradePart) =>
    `${weighted ? `${part.name}, ${percent(part.weight)}` : "Benotet"}: ${joinParts(partValue(part) ?? "noch keine Note", counted(part))}, ${decimal(part.graded)} von ${decimal(part.total)} ECTS benotet`;
  return (
    <View style={styles.stack}>
      <Card label="Gesamtnote">
        <View style={styles.value}>
          <Txt variant="metric" tabular>
            {overall.grade !== null ? average(overall.grade) : "–"}
          </Txt>
          {provisional ? (
            <Txt variant="meta" tone="muted">
              vorläufig
            </Txt>
          ) : null}
        </View>
        <GradeScale
          best={bestGrade(scale)}
          worst={passLimit(scale)}
          ticks={ticksOf(scale)}
          marks={marks}
          tickLabel={(value) => (scale.kind === "points" ? decimal(value, 0) : decimal(value, 1, true))}
          accessibilityLabel={[
            overall.grade !== null ? `Gesamtnote ${average(overall.grade)}${provisional ? " vorläufig" : ""}` : null,
            ...legend.filter((item) => item.kind !== "overall").map((item) => item.text),
            outlook.kind === "none" ? null : said,
          ]
            .filter(Boolean)
            .join(", ")}
        />
        <Legend items={legend} />
        <View style={styles.parts}>
          {parts.map((part) => (
            <View key={part.name} style={styles.part} accessible accessibilityLabel={partLabel(part)}>
              <View style={styles.line}>
                <Txt variant="meta" tone="text" style={styles.flex}>
                  {weighted ? joinParts(part.name, percent(part.weight)) : "Benotet"}
                </Txt>
                <Txt variant="meta" tone={part.mean === null ? "muted" : "text"} tabular>
                  {partValue(part) ?? "–"}
                </Txt>
              </View>
              <ProgressBar share={part.total ? part.graded / part.total : 0} />
              <Txt variant="small" tone="muted" tabular>
                {joinParts(`${decimal(part.graded)} / ${decimal(part.total)} ECTS benotet`, counted(part))}
              </Txt>
            </View>
          ))}
          {missing.map((role, index) => (
            <View key={`${role}-${index}`} style={styles.line}>
              <Txt variant="meta" tone="text" style={styles.flex}>
                {PART_SLOT_LABEL[role]}
              </Txt>
              <Txt variant="meta" tone="muted">
                {PART_MISSING}
              </Txt>
            </View>
          ))}
        </View>
      </Card>
      <RowGroup>
        {target !== undefined ? (
          <Row title={`Zielnote ${typedGrade(target, scale)}`} meta={said} end={{ kind: "chevron" }} onPress={() => router.push("/zielnote")} />
        ) : (
          <Row title="Zielnote" end={{ kind: "value", text: "Eintragen", tone: "accentText" }} onPress={() => router.push("/zielnote")} />
        )}
      </RowGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.m },
  value: { flexDirection: "row", alignItems: "baseline", gap: SPACE.s },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.l, rowGap: SPACE.xs },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendMark: { width: 16, height: 22, alignItems: "center", justifyContent: "center" },
  parts: { gap: SPACE.m, marginTop: SPACE.s },
  part: { gap: 2 },
  line: { flexDirection: "row", alignItems: "baseline", gap: SPACE.s },
  flex: { flex: 1 },
});
