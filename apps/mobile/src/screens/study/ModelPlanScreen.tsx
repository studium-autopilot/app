import { chosenTrack, sharedStudySemesters, trackByStart, unitOf } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import {
  CellLegend,
  type CellLook,
  COLUMN_GAP,
  DenseRow,
  amount,
  EmptyState,
  joinParts,
  ORIENTATION_LABEL,
  RowGroup,
  Screen,
  type SemesterColumn,
  SemesterColumns,
  SPACE,
  Txt,
  useLayout,
} from "../../ui";
import { useNow } from "../model/useNow";
import { modelPlanView } from "./modelPlanView";
import { inRows, planLooks, type PlanColumn } from "./semesterPlan";
import { timelineOf } from "./studyModel";

const LOOK_LABEL: Readonly<Record<CellLook, string>> = {
  done: "bestanden",
  running: "läuft",
  failed: "nicht bestanden",
  planned: "offen",
  suggested: "im Musterplan",
  open: "zu wählen",
  extra: "zählt nicht",
};

/** The leading study semesters every track plans alike (EcoBA: 1 and 2), shown once above the tracks. */
export function commonStart(shared: readonly number[]): number[] {
  const start: number[] = [];
  for (let n = 1; shared.includes(n); n++) start.push(n);
  return start;
}

/** "1.–2. FS", "1. FS". */
function semesters(numbers: readonly number[]): string {
  const first = numbers[0];
  const last = numbers[numbers.length - 1];
  return first === last ? `${first}. FS` : `${first}.–${last}. FS`;
}

/** Height of one ECTS in a cell: a phone's two columns a row stay short; an iPad's cells hold the code and the full name. */
const UNIT = { phone: 5, iPad: 10 } as const;

/**
 * Musterstudienplan, as Obsidian's page: the legend and the sum first, then the semesters every Variante plans alike once
 * ("1.–2. FS · in allen Varianten gleich"), then each Variante's own semesters, the student's first ("deine Variante"); once
 * the student has chosen, the others fold under "Andere Varianten". Columns of the model plan with the student's states on its
 * modules, each cell naming its module in as many lines as it takes, "OP" on those of the Orientierungsprüfung, the blocks it
 * leaves to choose dashed; on a phone two semesters to a row. On an iPad the common start and the first Variante stand side by
 * side as one row of equal columns, the whole study at a glance (the start alone drew two 650 pt bars, review o2), each cell
 * with the module's full name. The plan alone ended at half the screen there (review o3), so an iPad shows the other Varianten
 * open from the start, two side by side on a wide one; a lone one stands under its own semesters with its name beside them.
 * At the end the plan's official source. Pushed from the Studienverlauf.
 */
export function ModelPlanScreen() {
  const study = useSnapshotSelector((s) => s.study);
  const { today } = useNow();
  const { stack, gap, regular, wide, largeText } = useLayout();
  const { catalog } = study;
  const chosen = chosenTrack(catalog, study.profile.track);
  const [others, setOthers] = useState(chosen === null || regular);
  const timeline = useMemo(() => timelineOf(study, today), [study, today]);
  const view = useMemo(() => modelPlanView(study, chosen, timeline), [chosen, study, timeline]);
  const start = catalog.tracks.length > 1 && !trackByStart(catalog) ? commonStart(sharedStudySemesters(catalog)) : [];
  const inStart = (column: PlanColumn) => start.some((n) => column.title === `${n}. FS`);
  // Where the study start decides the plan, the other start's is none the student could follow.
  const planned =
    view.kind !== "plan"
      ? []
      : trackByStart(catalog) && chosen !== null
        ? view.tracks.filter((track) => track.id === chosen)
        : view.tracks;
  const first = planned[0];
  const all = planned.flatMap((track) => track.columns);
  const total = first
    ? first.columns.reduce((sum, column) => sum + column.cells.reduce((cells, cell) => cells + cell.ects, 0), 0)
    : 0;
  // The short forms on the cells, each explained once: "OP: Orientierungsprüfung", "Frist: Fristmodule".
  const legend = Object.values(ORIENTATION_LABEL)
    .filter((label) => all.some((column) => column.cells.some((cell) => cell.value === label.short)))
    .map((label) => `${label.short}: ${label.name}`);
  const source = catalog.sources.find((s) => s.id === "modelPlans") ?? catalog.sources.find((s) => s.id === "bt");
  // "jetzt" rings the semester only in the student's own plan: in every Variante open it framed three columns at once.
  const tappable = (columns: readonly PlanColumn[], mine: boolean): SemesterColumn[] =>
    columns.map((column) => ({
      ...column,
      now: column.now && mine,
      cells: column.cells.map((cell) => ({
        ...cell,
        onPress: cell.code
          ? () => router.push({ pathname: "/studium/[code]", params: { code: cell.code as string } })
          : undefined,
      })),
    }));
  const grid = (columns: readonly PlanColumn[], mine = true) => {
    const perRow = regular ? Math.max(1, columns.length) : 2;
    return inRows(tappable(columns, mine), perRow).map((row) => (
      // A last row of one keeps the width of a column above it.
      <View key={row[0]?.key} style={row.length < perRow ? { width: `${(100 * row.length) / perRow}%` } : null}>
        <SemesterColumns columns={row} unit={regular ? UNIT.iPad : UNIT.phone} names onPage />
      </View>
    ));
  };
  const startColumns = first ? first.columns.filter(inStart) : [];
  const own = (track: (typeof planned)[number]) => track.columns.filter((column) => !inStart(column));
  const heading = (track: (typeof planned)[number]) =>
    planned.length > 1 ? (
      <Txt variant="section">
        {joinParts(trackByStart(catalog) ? track.name : `Variante ${track.name}`, track.id === chosen && "deine")}
      </Txt>
    ) : null;
  const startHeading = <Txt variant="section">{joinParts(semesters(start), "in allen Varianten gleich")}</Txt>;
  // Side by side on an iPad: the start's columns and the first Variante's as one grid, equally wide and ending together, each
  // heading over its own columns (a part as wide as its columns, a two-line heading ending with the other); another Variante
  // under its own semesters, its name beside them where the start's columns stand, as Obsidian's.
  const side = regular && startColumns.length > 0;
  const part = (count: number) => ({ flexGrow: count, flexShrink: 1, flexBasis: (count - 1) * COLUMN_GAP });
  const parts = (columns: number, left: ReactNode, right: ReactNode, top = false) => (
    <View style={[styles.side, top ? styles.top : null, { columnGap: COLUMN_GAP }]}>
      <View style={part(startColumns.length)}>{left}</View>
      <View style={part(columns)}>{right}</View>
    </View>
  );
  const plan = (track: (typeof planned)[number]) => {
    const mine = track.id === lead?.id;
    return side ? (
      <View key={track.id}>{parts(own(track).length, heading(track), grid(own(track), mine), true)}</View>
    ) : (
      <View key={track.id} style={{ gap: stack }}>
        {heading(track)}
        {grid(own(track), mine)}
      </View>
    );
  };
  // Further Varianten on a wide iPad in pairs side by side, each with its heading over its columns (two columns of empty page
  // stood beside each under its own semesters); narrower, or at an accessibility text size, under their own semesters.
  const plans = (tracks: readonly (typeof planned)[number][]) =>
    wide && !largeText && tracks.length > 1
      ? inRows(tracks, 2).map((pair) =>
          pair.length < 2 ? (
            pair.map(plan)
          ) : (
            <View key={pair.map((track) => track.id).join("-")} style={[styles.pair, { columnGap: gap }]}>
              {pair.map((track) => (
                <View key={track.id} style={[styles.half, { gap: stack }]}>
                  {heading(track)}
                  {grid(own(track), false)}
                </View>
              ))}
            </View>
          ),
        )
      : tracks.map(plan);
  const mine = planned.filter((track) => chosen === null || track.id === chosen);
  const rest = planned.filter((track) => !mine.includes(track));
  const [lead, ...more] = mine;

  return (
    <Screen head={{ title: "Musterstudienplan", back: true }}>
      {view.kind === "plan" ? (
        <View style={{ gap }}>
          {/* What the cells' looks mean, in sight before the plan (Philip: every visual says what it shows). */}
          <View style={styles.key}>
            <CellLegend items={planLooks(all).map((look) => ({ look, label: LOOK_LABEL[look] }))} />
            <Txt variant="meta" tone="muted" tabular>
              {joinParts(`Zusammen ${amount(total, unitOf(catalog))}`, ...legend)}
            </Txt>
          </View>
          {side && lead ? (
            <View style={{ gap: stack }}>
              {parts(own(lead).length, startHeading, heading(lead))}
              {grid([...startColumns, ...own(lead)])}
            </View>
          ) : (
            <>
              {start.length ? (
                <View style={{ gap: stack }}>
                  {startHeading}
                  {grid(startColumns)}
                </View>
              ) : null}
              {lead ? plan(lead) : null}
            </>
          )}
          {plans(more)}
          {rest.length ? (
            <RowGroup>
              <DenseRow
                title="Andere Varianten"
                meta={rest.map((track) => track.name).join(", ")}
                end={{ kind: "disclosure", open: others }}
                onPress={() => setOthers(!others)}
              />
            </RowGroup>
          ) : null}
          {others ? plans(rest) : null}
          {source ? (
            <RowGroup label="Quelle">
              <DenseRow
                title={source.title}
                end={{ kind: "safari" }}
                onPress={() => void Linking.openURL(source.url)}
              />
            </RowGroup>
          ) : null}
        </View>
      ) : (
        <EmptyState text={view.text} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  key: { gap: SPACE.s },
  side: { flexDirection: "row", alignItems: "flex-end" },
  top: { alignItems: "flex-start" },
  pair: { flexDirection: "row", alignItems: "flex-start" },
  half: { flex: 1, minWidth: 0 },
});
