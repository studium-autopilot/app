import {
  examOf,
  type IsoDate,
  type ProgressSemester,
  type StudyData,
  type StudyProgress,
} from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import {
  Card,
  CellLegend,
  type CellLook,
  decimal,
  DenseRow,
  ects,
  Icon,
  ICON,
  joinParts,
  PRESSED_OPACITY,
  RADIUS,
  RowGroup,
  SemesterColumns,
  SPACE,
  Txt,
  useTheme,
} from "../../ui";
import { RuleList } from "../model/RuleList";
import { JourneyKey } from "./JourneyKey";
import { JourneyPath } from "./JourneyPath";
import { forecastMilestones, journeyView, milestoneLine, type MilestoneName } from "./journeyModel";
import { ModuleRow } from "./ModuleRow";
import { planColumns, planLooks } from "./semesterPlan";
import { studyRuleGroups } from "./studyRules";
import { hasExam, semesterGroups, type ModuleItem } from "./studyModel";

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
  const name = joinParts(
    entry.studySemester ? `${entry.studySemester}. FS` : entry.leave && "Urlaubssemester",
    entry.semester.name,
  );
  if (!semester.plannedEcts) return name;
  return joinParts(
    name,
    semester.when === "future"
      ? ects(semester.plannedEcts)
      : `${decimal(semester.earnedEcts)} / ${ects(semester.plannedEcts)}`,
  );
}

/** ECTS done and planned on one bar and the Orientierungsprüfung in slots, a line each, as in Obsidian's balance. */
import { Balance, Toggle } from "./StudyTimelineBalance";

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
  const view = useMemo(
    () => journeyView(study, progress, today, milestoneName),
    [study, progress, today, milestoneName],
  );
  const columns = useMemo(() => planColumns(study, progress, milestoneName), [study, progress, milestoneName]);
  const groups = useMemo(() => semesterGroups(study, progress, items), [study, progress, items]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [grid, setGrid] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const rules = useMemo(() => studyRuleGroups(study, progress, milestoneName), [study, progress, milestoneName]);
  // A station the forecast added has no modules and no column: its semester stands empty.
  const ahead = progress.semesters.some((s) => s.entry.semester.name === chosen)
    ? undefined
    : progress.journey.stations.find((s) => s.entry.semester.name === chosen);
  const semester = ahead
    ? undefined
    : (progress.semesters.find((s) => s.entry.semester.name === chosen) ??
      progress.semesters.find((s) => s.when === "current") ??
      progress.semesters[0]);
  const group = groups.find((g) => g.key === semester?.entry.semester.name);
  // A forecast's station lists what its diamonds mark there too (the last study semester for all exams).
  const milestones = ahead ? forecastMilestones(progress, ahead.entry.semester.name) : (group?.milestones ?? []);
  const unplaced = groups.find((g) => g.semester === null);
  const tappable = columns.map((column) => ({
    ...column,
    cells: column.cells.map((cell) => ({
      ...cell,
      onPress: cell.code ? () => onOpen(cell.code as string) : undefined,
    })),
  }));
  // The running semester's modules say their coming exam, as Obsidian's Lupe did.
  const examOfRow = (item: ModuleItem) => {
    const exam =
      semester?.when === "current" && hasExam(study.catalog, item.module)
        ? examOf(study, today, item.module.code)
        : null;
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
          {rules.length ? (
            <Toggle label="Regeln und Fristen" open={rulesOpen} onPress={() => setRulesOpen(!rulesOpen)} />
          ) : null}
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
          {!group || group.items.length + group.choosable.length === 0 ? (
            <DenseRow title="Nichts geplant" dimmed />
          ) : null}
        </RowGroup>
      ) : null}
      {ahead ? (
        <RowGroup
          label={joinParts(
            ahead.entry.studySemester ? `${ahead.entry.studySemester}. FS` : "Urlaubssemester",
            ahead.entry.semester.name,
          )}
        >
          <DenseRow title="Nichts geplant" dimmed />
        </RowGroup>
      ) : null}
      {/* The semester's milestones under their own label, not as a row among its modules (review s1, 19). */}
      {milestones.length ? (
        <RowGroup label="Meilensteine">
          {milestones.map((milestone, index) => (
            <DenseRow
              key={`${milestone.kind}-${milestone.part ?? ""}-${milestone.date}-${index}`}
              title={milestoneName(milestone.kind, milestone.part)}
              meta={milestoneLine(progress, milestone)}
              // In the swatch's place, so the titles line up with the modules'.
              leading={
                <View style={styles.mark12}>
                  <Icon
                    name={milestone.done ? "checkmark.circle" : "flag"}
                    size={ICON.inline}
                    color={milestone.done ? colors.good : colors.muted}
                  />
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
const styles = StyleSheet.create({
  link: { flexDirection: "row", alignItems: "center", gap: 3 },
  mark12: { width: 12, alignItems: "center" },
  head: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: SPACE.s },
  measure: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: SPACE.s,
    rowGap: SPACE.xs,
    minHeight: 20,
  },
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
