import { overallGrade, targetOutlook, type StudyData, type TargetOutlook } from "@studium-autopilot/core";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Card } from "../../ui/Card";
import { averageGrade, decimal, freeGrade, joinParts, percent } from "../../ui/format";
import { GradeScale, Mark, type GradeMark, type GradeMarkKind } from "../../ui/GradeScale";
import { ProgressBar } from "../../ui/ProgressBar";
import { Row } from "../../ui/Row";
import { RowGroup } from "../../ui/RowGroup";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { PART_MISSING, PART_SLOT_LABEL } from "../settings/profileChoices";
import { gradeParts } from "./studyModel";

const OUTLOOK: Readonly<Record<TargetOutlook["kind"], string>> = {
  none: "Ab der ersten Note steht hier der nötige Schnitt",
  needs: "",
  safe: "Sicher: Bestehen reicht",
  unreachable: "Nicht mehr erreichbar, auch nicht mit lauter 1,0",
  done: "",
};

function outlookText(outlook: TargetOutlook, decimals: number): string {
  if (outlook.kind === "needs") return `Im Schnitt ${averageGrade(outlook.average, decimals)} in den übrigen Modulen nötig`;
  if (outlook.kind === "done") return outlook.reached ? "Erreicht" : "Nicht erreicht";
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
 * Gesamtnote stays provisional until every part is there.
 */
export function GradeCard({ study }: { study: StudyData }) {
  const { catalog, modules, profile, courses } = study;
  const overall = overallGrade(catalog, modules, profile.track, courses);
  const target = profile.targetGrade;
  if (overall.grade === null && target === undefined) return null;
  const outlook = targetOutlook(catalog, modules, profile.track, target, courses);
  // Every average here cut after the scale's decimals, never rounded (BRPO 2021 § 19 Abs. 3 Satz 3): the parts' means stay
  // uncut in the sum (BT § 13), so `grade` would show 1,77 beside a Gesamtnote of 1,76.
  const decimals = catalog.grades.decimals;
  const parts = gradeParts(study);
  const weighted = parts.length > 1;
  const missing = catalog.composition?.missing ?? [];
  const provisional = (weighted && parts.some((part) => part.mean === null)) || missing.length > 0;
  const marks: GradeMark[] = [
    ...(weighted ? parts.flatMap((part) => (part.mean === null ? [] : [{ value: part.mean, kind: "part" as const }])) : []),
    ...(target !== undefined ? [{ value: target, kind: "target" as const }] : []),
    ...(outlook.kind === "needs" ? [{ value: outlook.average, kind: "needed" as const }] : []),
    ...(overall.grade !== null ? [{ value: overall.grade, kind: "overall" as const }] : []),
  ];
  const legend = [
    ...(overall.grade !== null ? [{ kind: "overall" as const, text: "Gesamtnote" }] : []),
    ...(target !== undefined ? [{ kind: "target" as const, text: `Zielnote ${freeGrade(target)}` }] : []),
    ...(outlook.kind === "needs" ? [{ kind: "needed" as const, text: `nötig ${averageGrade(outlook.average, decimals)}` }] : []),
    ...(marks.some((mark) => mark.kind === "part") ? [{ kind: "part" as const, text: catalog.composition ? "Fachnoten" : "Teilnoten" }] : []),
  ];
  const partLabel = (part: (typeof parts)[number]) =>
    `${weighted ? `${part.name}, ${percent(part.weight)}` : "Benotet"}: ${part.mean === null ? "noch keine Note" : averageGrade(part.mean, decimals)}, ${decimal(part.graded)} von ${decimal(part.total)} ECTS benotet`;
  return (
    <View style={styles.stack}>
      <Card label="Gesamtnote">
        <View style={styles.value}>
          <Txt variant="metric" tabular>
            {overall.grade !== null ? averageGrade(overall.grade, decimals) : "–"}
          </Txt>
          {provisional ? (
            <Txt variant="meta" tone="muted">
              vorläufig
            </Txt>
          ) : null}
        </View>
        <GradeScale
          best={Math.min(...catalog.grades.steps)}
          worst={catalog.grades.passedUpTo}
          marks={marks}
          tickLabel={(value) => decimal(value, 1, true)}
          accessibilityLabel={[
            overall.grade !== null ? `Gesamtnote ${averageGrade(overall.grade, decimals)}${provisional ? " vorläufig" : ""}` : null,
            ...legend.filter((item) => item.kind !== "overall").map((item) => item.text),
            outlook.kind === "none" ? null : outlookText(outlook, decimals),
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
                  {part.mean === null ? "–" : averageGrade(part.mean, decimals)}
                </Txt>
              </View>
              <ProgressBar share={part.total ? part.graded / part.total : 0} />
              <Txt variant="small" tone="muted" tabular>
                {`${decimal(part.graded)} / ${decimal(part.total)} ECTS benotet`}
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
          <Row title={`Zielnote ${freeGrade(target)}`} meta={outlookText(outlook, decimals)} end={{ kind: "chevron" }} onPress={() => router.push("/zielnote")} />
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
