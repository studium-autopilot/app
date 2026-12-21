/**
 * The areas block (Schwerpunkte, specializations): exactly the required number of areas, each within its range, the block's
 * total, the minimum of areas per tag (two VWL areas …) and the required areas. Every module in the plan counts, whatever its
 * status, so a grade imported as "passed" counts here as it does in ECTS and the grade.
 */
import type { ModuleCode } from "../../moduleCode";
import { stateOf, type ModuleState } from "../plan/status";
import { assignment, isOptionalModule, trackRules } from "./track";
import type { Area, AreaId, ProgrammeCatalog, TrackChoice } from "./types";

export interface AreaTally {
  area: Area;
  ects: number;
  /** The area's range: its own entry in `ranges`, else the block's `perArea`. */
  range: { min: number; max: number };
  modules: readonly ModuleCode[];
  state: "empty" | "ok" | "outOfRange";
}

export interface AreaCheck {
  /** Every area in catalog order. */
  areas: readonly AreaTally[];
  /** Areas with ECTS. */
  used: readonly AreaTally[];
  /** Modules in the plan that can't count in the area they were put in, or have none. */
  unassigned: readonly ModuleCode[];
  totalEcts: number;
  required: { min: number; max: number };
  /** Used areas per tag, and the minimum per tag. */
  byTag: Readonly<Record<string, { used: number; min: number }>>;
  checks: { areaCount: boolean; range: boolean; total: boolean; tags: boolean; requiredAreas: boolean };
  ok: boolean;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Null for a track without an areas block. */
export function areaCheck(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  choice: TrackChoice,
): AreaCheck | null {
  const block = trackRules(catalog, choice).blocks.find((b) => b.pool.kind === "areas");
  if (!block || block.pool.kind !== "areas") return null;
  const pool = block.pool;
  const tallies = new Map<AreaId, { ects: number; modules: ModuleCode[] }>(
    catalog.areas.map((area) => [area.id, { ects: 0, modules: [] }]),
  );
  const unassigned: ModuleCode[] = [];
  for (const module of catalog.modules) {
    const assigned = assignment(catalog, module, stateOf(states, module.code), choice);
    if (assigned?.block.id !== block.id) continue;
    const tally = assigned.area ? tallies.get(assigned.area) : undefined;
    if (!tally) {
      unassigned.push(module.code);
      continue;
    }
    tally.ects += module.ects;
    tally.modules.push(module.code);
  }
  const areas: AreaTally[] = catalog.areas.map((area) => {
    const tally = tallies.get(area.id) ?? { ects: 0, modules: [] };
    const ects = round1(tally.ects);
    const range = pool.ranges?.[area.id] ?? pool.perArea;
    const state = ects === 0 ? "empty" : ects < range.min || ects > range.max ? "outOfRange" : "ok";
    return { area, ects, range, modules: tally.modules, state };
  });
  const used = areas.filter((tally) => tally.ects > 0);
  const totalEcts = round1(used.reduce((total, tally) => total + tally.ects, 0));
  const byTag: Record<string, { used: number; min: number }> = {};
  for (const [tag, min] of Object.entries(pool.minByTag ?? {})) {
    byTag[tag] = { used: used.filter((tally) => tally.area.tags.includes(tag)).length, min };
  }
  const checks = {
    areaCount: used.length >= pool.count.min && used.length <= pool.count.max,
    range: used.length > 0 && used.every((tally) => tally.state === "ok"),
    total: totalEcts >= block.ects.min && totalEcts <= block.ects.max,
    tags: used.length > 0 && Object.values(byTag).every(({ used: n, min }) => n >= min),
    requiredAreas: (pool.required ?? []).every((id) => used.some((tally) => tally.area.id === id)),
  };
  return {
    areas,
    used,
    unassigned,
    totalEcts,
    required: block.ects,
    byTag,
    checks,
    ok: Object.values(checks).every(Boolean),
  };
}

/**
 * The areas section matters from the 2nd study semester on, or as soon as the student takes on a module the track doesn't
 * require (a focus module, or an advanced module beyond the compulsory ones).
 */
export function areasRelevant(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  choice: TrackChoice,
  studySemester: number | null,
  beforeStart: boolean,
): boolean {
  if (!beforeStart && studySemester !== null && studySemester >= 2) return true;
  return catalog.modules.some((module) => {
    const state = stateOf(states, module.code);
    return state !== undefined && state.status !== "open" && isOptionalModule(catalog, module, choice);
  });
}
