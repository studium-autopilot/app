/**
 * The Studienverlauf grid (`SemesterColumns`) from core's `studyProgress`: per semester its modules as cells in the colour of
 * their state with the grade or the share of a spread module, the model plan's open ECTS as dashed gaps, the milestones as
 * diamonds. Pure; the screen adds the taps.
 */
import {
  catalogModule,
  isDone,
  modelPlanColumns,
  moduleScale,
  stateOf,
  trackRules,
  type Milestone,
  type ModuleCode,
  type ModuleStatus,
  type ProgressModule,
  type ProgressSemester,
  type StudyData,
  type StudyProgress,
  type StudyTimeline,
  type TrackId,
} from "@studium-autopilot/core";
import type { CellLook, ColumnMarker, MarkerState } from "../../ui/charts/pure";
import { decimal, ects, markLabel, markValue, MODULE_STATUS_LABEL, ORIENTATION_LABEL } from "../../ui/text";
import { milestoneSemester, type MilestoneName } from "./journeyModel";

export interface PlanCell {
  key: string;
  /** The module a cell opens; null for a gap of the plan. */
  code: ModuleCode | null;
  label: string;
  detail?: string;
  /** The module's full name (the Musterstudienplan on an iPad). */
  name?: string;
  value?: string;
  ects: number;
  look: CellLook;
  accessibilityLabel: string;
}

export interface PlanColumn {
  key: string;
  title: string;
  sub: string;
  meta: string;
  metaShort: string;
  now: boolean;
  markers: readonly ColumnMarker[];
  cells: readonly PlanCell[];
  accessibilityLabel: string;
}

const LOOK: Readonly<Record<ModuleStatus, CellLook>> = {
  open: "planned",
  planned: "planned",
  registered: "running",
  running: "running",
  passed: "done",
  recognised: "done",
  failed: "failed",
};

function lookOf(module: ProgressModule): CellLook {
  if (module.additional) return "extra";
  if (!module.inPlan) return module.status === "open" ? "suggested" : "extra";
  return LOOK[module.status];
}

function moduleCell(study: StudyData, module: ProgressModule, index: number): PlanCell {
  const state = stateOf(study.modules, module.code);
  const facts = catalogModule(study.catalog, module.code);
  const scale = moduleScale(study.catalog, module.code);
  const graded = state?.grade !== undefined && isDone(module.status) ? markValue(state.grade, scale) : undefined;
  const look = lookOf(module);
  const what =
    look === "suggested"
      ? "im Musterplan"
      : look === "extra"
        ? module.additional
          ? "Zusatzleistung"
          : "zählt nicht"
        : MODULE_STATUS_LABEL[module.status];
  return {
    key: `${module.code}-${index}`,
    code: module.code,
    label: module.code,
    detail: facts?.short ?? facts?.title,
    value: graded,
    ects: module.ects,
    look,
    accessibilityLabel: [
      `${module.code} ${facts?.title ?? ""}`.trim(),
      ects(module.ects),
      what,
      graded && state?.grade !== undefined ? markLabel(state.grade, scale) : null,
    ]
      .filter(Boolean)
      .join(", "),
  };
}

function markerState(milestone: Milestone): MarkerState {
  if (milestone.done === true) return "done";
  return milestone.done === false && milestone.past ? "missed" : "open";
}

function columnMeta(semester: ProgressSemester): string {
  if (semester.entry.leave) return "beurlaubt";
  if (semester.when === "future") return ects(semester.plannedEcts);
  return `${decimal(semester.earnedEcts)} / ${ects(semester.plannedEcts)}`;
}

/** The same for a narrow column: "6/30", "30", "–". */
function columnMetaShort(semester: ProgressSemester): string {
  if (semester.entry.leave) return "–";
  if (semester.when === "future") return decimal(semester.plannedEcts);
  return `${decimal(semester.earnedEcts)}/${decimal(semester.plannedEcts)}`;
}

export function planColumns(study: StudyData, progress: StudyProgress, milestoneName: MilestoneName): PlanColumn[] {
  const blocks = trackRules(study.catalog, study.profile.track).blocks;
  const blockNames = (ids: readonly string[]) =>
    ids.map((id) => blocks.find((b) => b.id === id)?.name ?? id).join(" / ");
  const thesis = trackRules(study.catalog, study.profile.track).thesis;
  return progress.semesters.map((semester): PlanColumn => {
    const { entry } = semester;
    const name = entry.semester.name;
    const cells = [
      ...semester.modules.map((module, index) => moduleCell(study, module, index)),
      ...semester.open.map((open, index): PlanCell => ({
        key: `open-${index}`,
        code: null,
        label: blockNames(open.blocks),
        value: ects(open.ects),
        ects: open.ects,
        look: "open",
        accessibilityLabel: `${blockNames(open.blocks)}, ${ects(open.ects)} offen`,
      })),
    ];
    // Where the path draws them (`milestoneSemester`). The thesis is a cell of its semester already; its diamond would say it twice.
    const milestones = progress.milestones.filter(
      (m) =>
        milestoneSemester(progress, m) === name &&
        !(m.kind === "thesis" && semester.modules.some((x) => x.code === thesis)),
    );
    const title = entry.studySemester ? `${entry.studySemester}. FS` : entry.leave ? "Urlaub" : name;
    return {
      key: name,
      title,
      sub: entry.studySemester || entry.leave ? name : "",
      meta: columnMeta(semester),
      metaShort: columnMetaShort(semester),
      now: semester.when === "current",
      markers: milestones.map((m, index) => ({
        key: `${m.kind}-${m.part ?? ""}-${m.date}-${index}`,
        label: milestoneName(m.kind, m.part),
        state: markerState(m),
      })),
      cells,
      accessibilityLabel: [
        title,
        entry.studySemester || entry.leave ? name : null,
        columnMeta(semester),
        ...milestones.map((m) => milestoneName(m.kind, m.part)),
      ]
        .filter(Boolean)
        .join(", "),
    };
  });
}

/** The looks a grid shows, in legend order. */
export function planLooks(columns: readonly PlanColumn[]): CellLook[] {
  const shown = new Set(columns.flatMap((c) => c.cells.map((cell) => cell.look)));
  return (["done", "running", "failed", "planned", "suggested", "open", "extra"] as const).filter((look) =>
    shown.has(look),
  );
}

/**
 * The Musterstudienplan of a track as the same grid: per study semester (with the student's semester for it) the modules the
 * plan names in the colour of the student's state, "OP" on those of the Orientierungsprüfung, and the blocks it leaves to
 * choose dashed.
 */
export function modelPlanGrid(study: StudyData, track: TrackId, timeline: StudyTimeline): PlanColumn[] {
  const blocks = study.catalog.rules[track]?.blocks ?? [];
  const blockNames = (ids: readonly string[]) =>
    ids.map((id) => blocks.find((b) => b.id === id)?.name ?? id).join(" / ");
  return modelPlanColumns(study.catalog, track, study.modules).map((column): PlanColumn => {
    const semester = timeline.semesters.find((s) => s.studySemester === column.studySemester);
    const title = `${column.studySemester}. FS`;
    const cells = column.cells.map((cell, index): PlanCell => {
      if (cell.kind === "block") {
        const name = blockNames(cell.blocks);
        return {
          key: `block-${index}`,
          code: null,
          label: name,
          value: ects(cell.ects),
          ects: cell.ects,
          look: "open",
          accessibilityLabel: `${name}, ${ects(cell.ects)}`,
        };
      }
      const facts = catalogModule(study.catalog, cell.code);
      const state = stateOf(study.modules, cell.code);
      const scale = moduleScale(study.catalog, cell.code);
      const graded = state?.grade !== undefined && isDone(cell.status) ? markValue(state.grade, scale) : undefined;
      return {
        key: `${cell.code}-${index}`,
        code: cell.code,
        label: cell.code,
        detail: facts?.short ?? facts?.title,
        name: facts?.title,
        value: graded ?? (cell.orientation ? ORIENTATION_LABEL[cell.orientation].short : undefined),
        ects: cell.ects,
        look: LOOK[cell.status],
        accessibilityLabel: [
          `${cell.code} ${facts?.title ?? ""}`.trim(),
          ects(cell.ects),
          MODULE_STATUS_LABEL[cell.status],
          cell.orientation ? ORIENTATION_LABEL[cell.orientation].name : null,
          graded && state?.grade !== undefined ? markLabel(state.grade, scale) : null,
        ]
          .filter(Boolean)
          .join(", "),
      };
    });
    return {
      key: title,
      title,
      sub: semester?.semester.name ?? "",
      meta: ects(column.ects),
      metaShort: decimal(column.ects),
      now: timeline.current.studySemester === column.studySemester && !timeline.beforeStart,
      markers: [],
      cells,
      accessibilityLabel: [title, semester?.semester.name, ects(column.ects)].filter(Boolean).join(", "),
    };
  });
}

/**
 * Columns in rows of `perRow`, the last one shorter: on a phone the Musterstudienplan shows two semesters to a row, as its
 * common start has (four columns of 80 pt broke every name into syllables, "Organisati-/on").
 */
export function inRows<T>(columns: readonly T[], perRow: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < columns.length; i += Math.max(1, perRow)) rows.push(columns.slice(i, i + Math.max(1, perRow)));
  return rows;
}
