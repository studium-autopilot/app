import {
  bestGrade,
  isStateExam,
  overallGrade,
  passLimit,
  targetOn,
  targetOutlook,
  unitOf,
  type AmountUnit,
  type GradeScale as Scale,
  type PartRole,
  type StudyData,
} from "@studium-autopilot/core";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import {
  amount,
  averageOn,
  Card,
  decimal,
  type GradeMark,
  type GradeMarkKind,
  GradeScale,
  joinParts,
  Mark,
  percent,
  ProgressBar,
  Row,
  RowGroup,
  SPACE,
  Txt,
  typedGrade,
} from "../../ui";
import { PART_MISSING, PART_SLOT_LABEL } from "../settings/profileChoices";
import { gradeParts, gradeProvisional, type GradePart } from "./gradeParts";
import { NO_GESAMTNOTE, noGesamtnoteBasis } from "./gradeScalesNote";
import { outlookText } from "./targetText";

/**
 * The scale bar's ticks: the whole German grades; on the points scale where the Notenstufen of a single exam begin (sehr gut
 * from 16, gut 13, vollbefriedigend 10, befriedigend 7, ausreichend 4; AT Nebenfach Rechtswissenschaft § 18 (1)), in a
 * Staatsexamen (`total`) where those of the total begin (14, 11,5, 9, 6,5, 4; JAPrO § 19 Abs. 3).
 */
function ticksOf(scale: Scale, total: boolean): number[] {
  if (scale.kind === "points") return total ? [14, 11.5, 9, 6.5, 4] : [16, 13, 10, 7, 4];
  const ticks: number[] = [];
  for (let value = Math.ceil(bestGrade(scale)); value <= passLimit(scale); value++) ticks.push(value);
  return ticks;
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

/** Each part's Fachnote with how much of it is graded and the subjects it is made of; `shares` with its share of the Gesamtnote. */
function PartRows({
  parts,
  shares,
  unit,
  value,
}: {
  parts: readonly GradePart[];
  shares: boolean;
  unit: AmountUnit;
  value: (part: GradePart) => string | null;
}) {
  return parts.map((part) => (
    <View
      key={part.name}
      style={styles.part}
      accessible
      accessibilityLabel={`${shares ? `${part.name}, ${percent(part.weight)}` : part.name}: ${value(part) ?? "noch keine Note"}, ${decimal(part.graded)} von ${amount(part.total, unit)} benotet${(part.subjects ?? []).map((subject) => `, ${subject.name} ${value({ ...part, mean: subject.mean }) ?? "noch keine Note"}`).join("")}`}
    >
      <View style={styles.line}>
        <Txt variant="meta" tone="text" style={styles.flex}>
          {shares ? joinParts(part.name, percent(part.weight)) : part.name}
        </Txt>
        <Txt variant="meta" tone={part.mean === null ? "muted" : "text"} tabular>
          {value(part) ?? "–"}
        </Txt>
      </View>
      <ProgressBar share={part.total ? part.graded / part.total : 0} />
      <Txt variant="small" tone="muted" tabular>
        {`${decimal(part.graded)} / ${amount(part.total, unit)} benotet`}
      </Txt>
      {part.subjects?.map((subject) => (
        <View key={subject.name} style={styles.line}>
          <Txt variant="small" tone="muted" style={styles.flex}>
            {subject.name}
          </Txt>
          <Txt variant="small" tone="muted" tabular>
            {value({ ...part, mean: subject.mean }) ?? "–"}
          </Txt>
        </View>
      ))}
    </View>
  ));
}

/** The slots the app has no catalog for, under the parts. */
function MissingParts({ missing }: { missing: readonly PartRole[] }) {
  return missing.map((role, index) => (
    <View key={`${role}-${index}`} style={styles.line}>
      <Txt variant="meta" tone="text" style={styles.flex}>
        {PART_SLOT_LABEL[role]}
      </Txt>
      <Txt variant="meta" tone="muted">
        {PART_MISSING}
      </Txt>
    </View>
  ));
}

/**
 * Noten, what makes up the Gesamtnote the summary says (`StudySummary`): the scale from the best grade to the pass limit with the
 * grade, its weighted parts, the Zielnote and the mean the open modules still need; under it each part with its mean and how much of it is graded, which is how far the open
 * modules can still move the grade. Then the Zielnote row (→ Deine Angaben). Shown once there is a grade or a Zielnote. A degree
 * made of parts lists its parts' Fachnoten with their shares (`gradeParts`), a slot the app has no catalog for under them; its
 * Gesamtnote stays provisional until every part is there, and what the Zielnote needs is said for the parts in the app alone
 * (`outlookText`). Everything is on the degree's scale (Punkte from 18 down to 4 for a Nebenfach Rechtswissenschaft on its
 * own). A degree with a Fachnote in Punkten has no Gesamtnote (`mixedScales`): the card says why and where that stands, and lists
 * each Fachnote on its own scale without a share or a bar, since no one scale holds them all.
 */
export function GradeCard({ study }: { study: StudyData }) {
  const { catalog, modules, profile, courses } = study;
  const overall = overallGrade(catalog, modules, profile.track, courses);
  const scale = catalog.grades;
  const target = targetOn(scale, profile.targetGrade);
  const parts = gradeParts(study);
  const apart = overall.mixedScales === true;
  if (
    overall.none ||
    (apart ? !parts.some((part) => part.mean !== null) : overall.grade === null && target === undefined)
  )
    return null;
  const missing = catalog.composition?.missing ?? [];
  // Each Fachnote at its part's own decimals, on its own scale where it has one (`GradePart.scale`): as its ordinance writes it.
  const partValue = (part: GradePart) =>
    part.mean === null ? null : averageOn(part.mean, part.scale ?? scale, part.decimals);
  if (apart) {
    const basis = noGesamtnoteBasis(catalog);
    return (
      <Card label="Noten">
        <View style={styles.note} accessible accessibilityLabel={basis ? `${NO_GESAMTNOTE} ${basis}` : NO_GESAMTNOTE}>
          <Txt variant="body" tone="text">
            {NO_GESAMTNOTE}
          </Txt>
          {basis ? (
            <Txt variant="small" tone="muted">
              {basis}
            </Txt>
          ) : null}
        </View>
        <View style={styles.parts}>
          <PartRows parts={parts} shares={false} unit={unitOf(catalog)} value={partValue} />
          <MissingParts missing={missing} />
        </View>
      </Card>
    );
  }
  const outlook = targetOutlook(catalog, modules, profile.track, target, courses);
  // Every average here cut after the scale's decimals, never rounded (BRPO 2021 § 19 Abs. 3 Satz 3): the parts' means stay
  // uncut in the sum (BT § 13), so `grade` would show 1,77 beside a Gesamtnote of 1,76.
  const decimals = scale.decimals;
  const average = (value: number) => averageOn(value, scale, decimals);
  const needed = outlook.kind === "needs" ? outlook.average : null;
  const said = outlookText(outlook, scale, missing);
  const weighted = parts.length > 1;
  const provisional = gradeProvisional(parts, catalog);
  const zielnote = (
    <RowGroup>
      {target !== undefined ? (
        <Row
          title={`Zielnote ${typedGrade(target, scale)}`}
          meta={said}
          end={{ kind: "chevron" }}
          onPress={() => router.push("/zielnote")}
        />
      ) : (
        <Row
          title="Zielnote"
          end={{ kind: "value", text: "Eintragen", tone: "accentText" }}
          onPress={() => router.push("/zielnote")}
        />
      )}
    </RowGroup>
  );
  const marks: GradeMark[] = [
    ...(weighted
      ? parts.flatMap((part) => (part.mean === null ? [] : [{ value: part.mean, kind: "part" as const }]))
      : []),
    ...(target !== undefined ? [{ value: target, kind: "target" as const }] : []),
    ...(needed !== null ? [{ value: needed, kind: "needed" as const }] : []),
    ...(overall.grade !== null ? [{ value: overall.grade, kind: "overall" as const }] : []),
  ];
  const legend = [
    ...(overall.grade !== null ? [{ kind: "overall" as const, text: "Gesamtnote" }] : []),
    ...(target !== undefined ? [{ kind: "target" as const, text: `Zielnote ${typedGrade(target, scale)}` }] : []),
    ...(needed !== null ? [{ kind: "needed" as const, text: `nötig ${average(needed)}` }] : []),
    ...(marks.some((mark) => mark.kind === "part")
      ? [{ kind: "part" as const, text: catalog.composition ? "Fachnoten" : "Teilnoten" }]
      : []),
  ];
  return (
    <View style={styles.stack}>
      <Card label="Noten">
        <GradeScale
          best={bestGrade(scale)}
          worst={passLimit(scale)}
          ticks={ticksOf(scale, isStateExam(catalog.id))}
          marks={marks}
          tickLabel={(value) => (scale.kind === "points" ? decimal(value) : decimal(value, 1, true))}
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
          <PartRows
            parts={weighted || catalog.composition ? parts : parts.map((part) => ({ ...part, name: "Benotet" }))}
            shares={weighted}
            unit={unitOf(catalog)}
            value={partValue}
          />
          <MissingParts missing={missing} />
        </View>
      </Card>
      {zielnote}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.m },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.l, rowGap: SPACE.xs },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendMark: { width: 16, height: 22, alignItems: "center", justifyContent: "center" },
  parts: { gap: SPACE.m, marginTop: SPACE.s },
  note: { gap: SPACE.xs },
  part: { gap: 2 },
  line: { flexDirection: "row", alignItems: "baseline", gap: SPACE.s },
  flex: { flex: 1 },
});
