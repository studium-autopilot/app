import {
  unitOf,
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
  DenseRow,
  Icon,
  ICON,
  joinParts,
  PRESSED_OPACITY,
  RowGroup,
  SemesterColumns,
  SPACE,
  Txt,
  useTheme,
} from "../../ui";
import { RuleList } from "../model/RuleList";
import { JourneyKey } from "./JourneyKey";
import { Journey } from "./JourneyPath";
import { forecastMilestones, type JourneyView, type MilestoneName } from "./journeyModel";
import { milestoneLine } from "./milestoneLine";
import { SemesterModules } from "./SemesterModules";
import { planColumns, planLooks } from "./semesterPlan";
import { studyRuleGroups } from "./studyRules";
import type { SemesterGroup } from "./studyModel";

const LOOK_LABEL: Readonly<Record<CellLook, string>> = {
  done: "bestanden",
  running: "läuft",
  failed: "nicht bestanden",
  planned: "geplant",
  suggested: "im Musterplan",
  open: "zu wählen",
  extra: "zählt nicht",
};

/**
 * The Studienverlauf: the day of the study time over the Studienreise (`JourneyPath`: the semesters as stations on a winding
 * path, today, the milestones, the degree as the goal; longer where the forecast needs it), then the next milestone. The
 * semesters as columns (`SemesterColumns`) and the rules and deadlines with their sources (`studyRuleGroups`) open in the card,
 * the Musterstudienplan from its head. Under the card the modules of a semester the student tapped; the home semester's stand
 * over the card already (`StudyScreen`), so a tap on its station only takes the other's away. Then the milestones of the
 * semester shown.
 */
export function StudyTimeline({
  study,
  progress,
  view,
  home,
  groups,
  today,
  milestoneName,
  onOpen,
}: {
  study: StudyData;
  progress: StudyProgress;
  view: JourneyView;
  /** The semester whose modules stand over the Studienverlauf. */
  home: ProgressSemester | undefined;
  groups: readonly SemesterGroup[];
  today: IsoDate;
  milestoneName: MilestoneName;
  onOpen: (code: string) => void;
}) {
  const { colors } = useTheme();
  const columns = useMemo(() => planColumns(study, progress, milestoneName), [study, progress, milestoneName]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [grid, setGrid] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const rules = useMemo(() => studyRuleGroups(study, progress, milestoneName), [study, progress, milestoneName]);
  // A station the forecast added has no modules and no column: its semester stands empty.
  const ahead = progress.semesters.some((s) => s.entry.semester.name === chosen)
    ? undefined
    : progress.journey.stations.find((s) => s.entry.semester.name === chosen);
  const semester = ahead ? undefined : (progress.semesters.find((s) => s.entry.semester.name === chosen) ?? home);
  const group = groups.find((g) => g.key === semester?.entry.semester.name);
  // A forecast's station lists what its diamonds mark there too (the last study semester for all exams).
  const milestones = ahead ? forecastMilestones(progress, ahead.entry.semester.name) : (group?.milestones ?? []);
  const tappable = columns.map((column) => ({
    ...column,
    cells: column.cells.map((cell) => ({
      ...cell,
      onPress: cell.code ? () => onOpen(cell.code as string) : undefined,
    })),
  }));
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
      {/* The day names the card, as its label line would; the Musterstudienplan at the line's end. */}
      <Card>
        <View style={styles.head}>
          {view.head.day ? <Txt variant="metric">{view.head.day}</Txt> : null}
          <Txt variant="meta" tone="muted" tabular>
            {view.head.rest}
          </Txt>
          {modelPlan}
        </View>
        <Journey view={view} today={today} selected={shownKey} onSelect={setChosen} />
        <JourneyKey
          states={view.milestones.map((m) => m.state)}
          extra={view.stations.some((s) => s.extra) ? view.time : null}
        />
        {view.next ? (
          <View style={styles.note}>
            <View style={[styles.mark, { borderColor: colors.accentText }]} />
            <Txt variant="meta" tone="text" style={styles.flex}>
              {view.next}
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
      {semester && semester !== home ? (
        <SemesterModules
          key={semester.entry.semester.name}
          study={study}
          semester={semester}
          group={group}
          today={today}
          onOpen={onOpen}
        />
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
        <RowGroup label={joinParts("Meilensteine", semester && semester === home ? home.entry.semester.name : null)}>
          {milestones.map((milestone, index) => (
            <DenseRow
              key={`${milestone.kind}-${milestone.part ?? milestone.index ?? ""}-${milestone.date}-${index}`}
              title={milestoneName(milestone.kind, milestone.part, milestone.index)}
              meta={milestoneLine(progress, milestone, today, unitOf(study.catalog))}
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
    </>
  );
}

/** A toggle is 32 pt high; with this it is a 44 pt target. */
const TOGGLE_SLOP = { top: 6, bottom: 6, left: 6, right: 6 };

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
      <Icon
        name={open ? "chevron.up" : "chevron.down"}
        size={ICON.chevron}
        color={colors.accentText}
        weight="semibold"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { flexDirection: "row", alignItems: "center", gap: 3 },
  mark12: { width: 12, alignItems: "center" },
  head: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: SPACE.s },
  note: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  mark: { width: 9, height: 9, borderWidth: 1.5, marginHorizontal: 1, transform: [{ rotate: "45deg" }] },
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
