/**
 * The model plan (Musterstudienplan) of a programme as the Studienverlauf reads it: which entries apply while the track is open
 * (only the study semesters every track plans alike), the semesters a module is spread over (SQ100: 3 + 6 ECTS), the ECTS a
 * semester's blocks still lack once the student's own modules there are counted, and any track's plan for its own screen.
 */
import type { ModuleCode } from "../../moduleCode";
import { chosenTrack } from "../catalog/lookup";
import { stateOf, type ModuleState, type ModuleStatus } from "../plan/status";
import { orientationKind, orientationRuleOf } from "../rules/track";
import type { BlockId, ModelPlanEntry, OrientationKind, ProgrammeCatalog, TrackChoice, TrackId } from "../rules/types";

const entryKey = (entry: ModelPlanEntry) =>
  entry.kind === "module" ? `m ${entry.code} ${entry.ects}` : `b ${[...entry.blocks].sort().join(",")} ${entry.ects}`;

/** Study semesters whose entries are the same in the model plan of every track (EcoBA: the 1st and 2nd). */
export function sharedStudySemesters(catalog: ProgrammeCatalog): number[] {
  const plans = catalog.tracks.map((track) => catalog.rules[track.id]?.modelPlan ?? []);
  const last = Math.max(0, ...plans.flatMap((plan) => plan.map((entry) => entry.studySemester)));
  const keys = (plan: readonly ModelPlanEntry[], n: number) => plan.filter((e) => e.studySemester === n).map(entryKey).sort().join("|");
  const shared: number[] = [];
  for (let n = 1; n <= last; n++) {
    const first = plans[0] ? keys(plans[0], n) : "";
    if (first !== "" && plans.every((plan) => keys(plan, n) === first)) shared.push(n);
  }
  return shared;
}

/**
 * The entries the student's plan follows: the chosen track's model plan (a single-track programme's always); while the choice
 * is open only the semesters all tracks share, since the later ones depend on the track.
 */
export function planEntries(catalog: ProgrammeCatalog, choice: TrackChoice): readonly ModelPlanEntry[] {
  const chosen = chosenTrack(catalog, choice);
  if (chosen !== null) return catalog.rules[chosen]?.modelPlan ?? [];
  const shared = new Set(sharedStudySemesters(catalog));
  return (catalog.rules[catalog.undecidedTrack]?.modelPlan ?? []).filter((entry) => shared.has(entry.studySemester));
}

/** The study semesters and ECTS of a module the plan spreads over several semesters; empty for a module it has once or never. */
export function spreadParts(entries: readonly ModelPlanEntry[], code: ModuleCode): { studySemester: number; ects: number }[] {
  const parts = entries.flatMap((entry) => (entry.kind === "module" && entry.code === code ? [{ studySemester: entry.studySemester, ects: entry.ects }] : []));
  return parts.length > 1 ? parts : [];
}

/** ECTS of one or more blocks the model plan puts in a semester that no module placed there covers yet ("Schwerpunktbereiche 12"). */
export interface OpenEcts {
  blocks: readonly BlockId[];
  ects: number;
}

/**
 * What a semester's block entries still lack: the student's modules placed there that the plan doesn't name (a focus module, a
 * chosen profile module) fill the entry of their block, in the plan's order.
 */
export function openEcts(entries: readonly ModelPlanEntry[], studySemester: number, chosen: readonly { block: BlockId; ects: number }[]): OpenEcts[] {
  const left = chosen.map((module) => ({ ...module }));
  const open: OpenEcts[] = [];
  for (const entry of entries) {
    if (entry.kind !== "block" || entry.studySemester !== studySemester) continue;
    let missing = entry.ects;
    for (const module of left) {
      if (missing <= 0 || !entry.blocks.includes(module.block)) continue;
      const used = Math.min(missing, module.ects);
      missing -= used;
      module.ects -= used;
    }
    if (missing > 0) open.push({ blocks: entry.blocks, ects: Math.round(missing * 10) / 10 });
  }
  return open;
}

export type ModelPlanCell =
  | { kind: "module"; code: ModuleCode; ects: number; status: ModuleStatus; orientation: OrientationKind | null }
  | { kind: "block"; blocks: readonly BlockId[]; ects: number };

export interface ModelPlanColumn {
  studySemester: number;
  cells: readonly ModelPlanCell[];
  ects: number;
}

/** A track's model plan per study semester, with the student's status on each module and the Orientierungsprüfung's modules marked. */
export function modelPlanColumns(catalog: ProgrammeCatalog, track: TrackId, states: readonly ModuleState[]): ModelPlanColumn[] {
  const rules = catalog.rules[track];
  if (!rules) return [];
  // Each module's own rule: in a degree made of parts its part's, whose kind may differ from the other parts'.
  const orientation = (code: ModuleCode) => {
    const rule = orientationRuleOf(rules, code);
    return rule ? orientationKind(rule) : null;
  };
  const last = Math.max(0, ...rules.modelPlan.map((entry) => entry.studySemester));
  const columns: ModelPlanColumn[] = [];
  for (let n = 1; n <= last; n++) {
    const cells = rules.modelPlan
      .filter((entry) => entry.studySemester === n)
      .map((entry): ModelPlanCell =>
        entry.kind === "module"
          ? { kind: "module", code: entry.code, ects: entry.ects, status: stateOf(states, entry.code)?.status ?? "open", orientation: orientation(entry.code) }
          : { kind: "block", blocks: entry.blocks, ects: entry.ects },
      );
    columns.push({ studySemester: n, cells, ects: cells.reduce((total, cell) => total + cell.ects, 0) });
  }
  return columns;
}
