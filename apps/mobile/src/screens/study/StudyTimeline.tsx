import { examOf, type IsoDate, type ProgressSemester, type StudyData, type StudyProgress } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Card } from "../../ui/Card";
import { decimal, ects, joinParts } from "../../ui/format";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { RangeBar } from "../../ui/RangeBar";
import { DenseRow } from "../../ui/DenseRow";
import { RowGroup } from "../../ui/RowGroup";
import { CellLegend, SemesterColumns, type CellLook } from "../../ui/SemesterColumns";
import { SlotMeter } from "../../ui/SlotMeter";
import { Txt } from "../../ui/Text";
import { PRESSED_OPACITY, RADIUS, SPACE } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";
import { RuleList } from "../model/RuleList";
import { JourneyKey } from "./JourneyKey";
import { JourneyPath } from "./JourneyPath";
import { forecastMilestones, journeyView, milestoneLine, type MilestoneName } from "./journeyModel";
import { ORIENTATION_LABEL } from "../../ui/labels";
import { DegreeBalance } from "./DegreeBalance";
import { ModuleRow } from "./ModuleRow";
import { planColumns, planLooks } from "./semesterPlan";
import { studyRuleGroups } from "./studyRules";
import { hasExam, orientationSlots, semesterGroups, type ModuleItem } from "./studyModel";

/** A toggle is 32 pt high; with this it is a 44 pt target. */
const TOGGLE_SLOP = { top: 6, bottom: 6, left: 6, right: 6 };

const LOOK_LABEL: Readonly<Record<CellLook, string>> = {
  done: "bestanden",
  running: "läuft",
  failed: "nicht bestanden",
  planned: "geplant",
  suggested: "im Musterplan",
  open: "zu wählen",
  extra: "zählt nicht",
};

function semesterLabel(semester: ProgressSemester): string {
  const { entry } = semester;
  const name = joinParts(entry.studySemester ? `${entry.studySemester}. FS` : entry.leave && "Urlaubssemester", entry.semester.name);
  if (!semester.plannedEcts) return name;
  return joinParts(name, semester.when === "future" ? ects(semester.plannedEcts) : `${decimal(semester.earnedEcts)} / ${ects(semester.plannedEcts)}`);
}

/**
 * ECTS done and planned on one bar and the Orientierungsprüfung in slots, a line each, as in Obsidian's balance; a degree made of
 * parts has each part's ECTS and Orientierungsprüfung under the degree's ECTS instead (`DegreeBalance`).
 */
function Balance({ study, progress, plannedEcts }: { study: StudyData; progress: StudyProgress; plannedEcts: number }) {
  const { earned, total, additional } = progress.ects;
  const composed = study.catalog.composition !== undefined && progress.ects.parts !== undefined;
  const orientation = composed ? null : progress.ects.orientation;
  const slots = orientation ? orientationSlots(study, orientation.passed) : null;
  const planned = Math.min(total, Math.max(earned, plannedEcts));
  const ectsText = joinParts(`${decimal(earned)} / ${total}`, planned > earned ? `${decimal(planned)} geplant` : null, additional ? `+ ${decimal(additional)} Zusatz` : null);
  return (
    <>
      <View style={styles.measure} accessible accessibilityLabel={`ECTS: ${decimal(earned)} von ${total} bestanden, ${decimal(planned)} geplant`}>
        <Txt variant="label" tone="muted">
          ECTS
        </Txt>
        <View style={styles.bar}>
          <RangeBar done={earned} planned={planned} min={total} max={total} height={8} />
        </View>
        <Txt variant="meta" tone="text" tabular>
          {ectsText}
        </Txt>
      </View>
      {orientation && slots ? (
        <View
          style={styles.measure}
          accessible
          accessibilityLabel={`${ORIENTATION_LABEL[orientation.kind].name}: ${decimal(orientation.ects)} von ${orientation.required} ECTS${orientation.passed.length ? `, ${orientation.passed.join(", ")}` : ""}`}
        >
          <Txt variant="label" tone="muted">
            {ORIENTATION_LABEL[orientation.kind].name}
          </Txt>
          <SlotMeter slots={slots} accessibilityLabel="" />
          <View style={styles.flex} />
          <Txt variant="meta" tone={orientation.met ? "good" : "text"} tabular>
            {orientation.met ? ORIENTATION_LABEL[orientation.kind].done : `${decimal(orientation.ects)} / ${orientation.required}`}
          </Txt>
        </View>
      ) : null}
      {composed ? <DegreeBalance study={study} ects={progress.ects} /> : null}
    </>
  );
}

/**
 * The Studienverlauf, Studium's first card: the day of the study time, or the forecast where it is late, over the Studienreise
 * (`JourneyPath`: the semesters as stations on a winding path, today, the milestones, the degree as the goal; longer where the
 * forecast needs it), then a line each for ECTS, Orientierungsprüfung, the next milestone and the forecast where it adds. The semesters as columns
 * (`SemesterColumns`) and the rules and deadlines with their sources (`studyRuleGroups`) open in the card, the Musterstudienplan
 * from its head. Under the card the rows of the semester the
 * student tapped (the current one at first): its modules, milestones with their dates and modules one may add there; then the
 * modules without a semester.
 */
export function StudyTimeline({
  study,
  progress,
  today,
  plannedEcts,
  items,
  milestoneName,
  onOpen,
}: {
  study: StudyData;
  progress: StudyProgress;
  today: IsoDate;
  plannedEcts: number;
  items: readonly ModuleItem[];
  milestoneName: MilestoneName;
  onOpen: (code: string) => void;
}) {
  const { colors } = useTheme();
  const view = useMemo(() => journeyView(study, progress, today, milestoneName), [study, progress, today, milestoneName]);
  const columns = useMemo(() => planColumns(study, progress, milestoneName), [study, progress, milestoneName]);
  const groups = useMemo(() => semesterGroups(study, progress, items), [study, progress, items]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [grid, setGrid] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const rules = useMemo(() => studyRuleGroups(study, progress, milestoneName), [study, progress, milestoneName]);
  // A station the forecast added has no modules and no column: its semester stands empty.
  const ahead = progress.semesters.some((s) => s.entry.semester.name === chosen) ? undefined : progress.journey.stations.find((s) => s.entry.semester.name === chosen);
  const semester = ahead
    ? undefined
    : (progress.semesters.find((s) => s.entry.semester.name === chosen) ?? progress.semesters.find((s) => s.when === "current") ?? progress.semesters[0]);
  const group = groups.find((g) => g.key === semester?.entry.semester.name);
  // A forecast's station lists what its diamonds mark there too (the last study semester for all exams).
  const milestones = ahead ? forecastMilestones(progress, ahead.entry.semester.name) : (group?.milestones ?? []);
  const unplaced = groups.find((g) => g.semester === null);
  const tappable = columns.map((column) => ({
    ...column,
    cells: column.cells.map((cell) => ({ ...cell, onPress: cell.code ? () => onOpen(cell.code as string) : undefined })),
  }));
  // The running semester's modules say their coming exam, as Obsidian's Lupe did.
  const examOfRow = (item: ModuleItem) => {
    const exam = semester?.when === "current" && hasExam(study.catalog, item.module) ? examOf(study, today, item.module.code) : null;
    return exam?.open ? { exam, today } : null;
  };
  const moduleRows = (list: readonly ModuleItem[], choosable = false, inSemester = true) =>
    list.map((item) => (
      <ModuleRow
        key={item.module.code}
        item={item}
        choosable={choosable}
        exam={choosable || !inSemester ? null : examOfRow(item)}
        onPress={() => onOpen(item.module.code)}
      />
    ));
  const modelPlan = (
    <Pressable
      onPress={() => router.push("/studium/musterplan")}
      accessibilityRole="button"
      hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
      style={({ pressed }) => [styles.link, styles.end, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Txt variant="meta" tone="accentText" underline>
        Musterstudienplan
      </Txt>
      <Icon name="chevron.right" size={ICON.inline} color={colors.accentText} weight="semibold" />
    </Pressable>
  );
  const shownKey = ahead?.entry.semester.name ?? semester?.entry.semester.name ?? null;

  return (
    <>
      {/* The day and the forecast name the card, as its label line would; the Musterstudienplan at the line's end. */}
      <Card>
        <View style={styles.head}>
          {view.head.day ? <Txt variant="metric">{view.head.day}</Txt> : null}
          <Txt variant="meta" tone={view.head.late ? "warn" : "muted"} tabular>
            {view.head.rest}
          </Txt>
          {modelPlan}
        </View>
        <JourneyPath view={view} today={today} selected={shownKey} onSelect={setChosen} />
        <JourneyKey states={view.milestones.map((m) => m.state)} extra={view.stations.some((s) => s.extra)} />
        <Balance study={study} progress={progress} plannedEcts={plannedEcts} />
        {view.next ? (
          <View style={styles.note}>
            <View style={[styles.mark, { borderColor: colors.accentText }]} />
            <Txt variant="meta" tone="text" style={styles.flex}>
              {view.next}
            </Txt>
          </View>
        ) : null}
        {view.forecast ? (
          <View style={styles.note}>
            <View style={[styles.spot, { backgroundColor: view.forecast.late ? colors.warn : colors.accentText }]} />
            <Txt variant="meta" tone={view.forecast.late ? "warn" : "text"} style={styles.flex}>
              {view.forecast.text}
            </Txt>
          </View>
        ) : null}
        {/* What opens in the card, on one line: the semesters as columns, the programme's rules. */}
        <View style={[styles.toggles, { borderTopColor: colors.border }]}>
          <Toggle label="Semester als Spalten" open={grid} onPress={() => setGrid(!grid)} />
          {rules.length ? <Toggle label="Regeln und Fristen" open={rulesOpen} onPress={() => setRulesOpen(!rulesOpen)} /> : null}
        </View>
        {grid ? (
          <>
            <SemesterColumns columns={tappable} selected={shownKey} onSelect={setChosen} />
            <CellLegend items={planLooks(columns).map((look) => ({ look, label: LOOK_LABEL[look] }))} />
          </>
        ) : null}
        {rules.length && rulesOpen ? (
          <View style={styles.rules}>
            <RuleList groups={rules} inset={0} />
          </View>
        ) : null}
      </Card>
      {semester ? (
        <RowGroup label={semesterLabel(semester)}>
          {moduleRows(group?.items ?? [])}
          {moduleRows(group?.choosable ?? [], true)}
          {!group || group.items.length + group.choosable.length === 0 ? <DenseRow title="Nichts geplant" dimmed /> : null}
        </RowGroup>
      ) : null}
      {ahead ? (
        <RowGroup label={joinParts(ahead.entry.studySemester ? `${ahead.entry.studySemester}. FS` : "Urlaubssemester", ahead.entry.semester.name)}>
          <DenseRow title="Nichts geplant" dimmed />
        </RowGroup>
      ) : null}
      {/* The semester's milestones under their own label, not as a row among its modules (review s1, 19). */}
      {milestones.length ? (
        <RowGroup label="Meilensteine">
          {milestones.map((milestone) => (
            <DenseRow
              key={`${milestone.kind}${milestone.part ?? ""}`}
              title={milestoneName(milestone.kind, milestone.part)}
              meta={milestoneLine(progress, milestone)}
              // In the swatch's place, so the titles line up with the modules'.
              leading={
                <View style={styles.mark12}>
                  <Icon name={milestone.done ? "checkmark.circle" : "flag"} size={ICON.inline} color={milestone.done ? colors.good : colors.muted} />
                </View>
              }
            />
          ))}
        </RowGroup>
      ) : null}
      {unplaced ? <RowGroup label="Ohne Semester">{moduleRows(unplaced.items, false, false)}</RowGroup> : null}
    </>
  );
}

/** A link that opens a part of the card under the toggles' line. */
function Toggle({ label, open, onPress }: { label: string; open: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      hitSlop={TOGGLE_SLOP}
      accessibilityState={{ expanded: open }}
      style={({ pressed }) => [styles.toggle, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Txt variant="meta" tone="accentText">
        {label}
      </Txt>
      <Icon name={open ? "chevron.up" : "chevron.down"} size={ICON.chevron} color={colors.accentText} weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { flexDirection: "row", alignItems: "center", gap: 3 },
  mark12: { width: 12, alignItems: "center" },
  head: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: SPACE.s },
  measure: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: SPACE.s, rowGap: SPACE.xs, minHeight: 20 },
  bar: { flexGrow: 1, flexBasis: 72 },
  note: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  mark: { width: 9, height: 9, borderWidth: 1.5, marginHorizontal: 1, transform: [{ rotate: "45deg" }] },
  spot: { width: 9, height: 9, borderRadius: RADIUS.pill, marginHorizontal: 1 },
  flex: { flexGrow: 1, flexShrink: 1 },
  end: { marginLeft: "auto" },
  toggles: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: SPACE.l,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: SPACE.xs,
  },
  toggle: { flexDirection: "row", alignItems: "center", gap: SPACE.xs, minHeight: 32 },
  rules: { marginTop: -SPACE.s },
});
