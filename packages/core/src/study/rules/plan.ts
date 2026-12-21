/**
 * Whether the student's plan fills each block of the track: ECTS per block within its range, the number of modules a "choose n"
 * block asks for, and the sums across blocks (IE: Schwerpunkte plus International Profile = 87). Everything in the plan counts,
 * whatever its status, as in the areas check; courses the student entered count when passed or planned.
 */
import { stateOf, type ModuleState } from "../plan/status";
import type { OwnCourse } from "./ects";
import { assignment, trackRules } from "./track";
import type { BlockId, ProgrammeCatalog, TrackChoice } from "./types";

export interface BlockPlan {
  block: BlockId;
  ects: number;
  min: number;
  max: number;
  /** For "choose n": modules planned, and n. */
  count?: { planned: number; required: number };
  state: "under" | "ok" | "over";
}

export interface PlanCheck {
  blocks: readonly BlockPlan[];
  sums: readonly { blocks: readonly BlockId[]; ects: number; min: number; max: number; ok: boolean }[];
  ok: boolean;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

export function planCheck(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  courses: readonly OwnCourse[],
  choice: TrackChoice,
): PlanCheck {
  const rules = trackRules(catalog, choice);
  const ects = new Map<BlockId, number>(rules.blocks.map((block) => [block.id, 0]));
  const modules = new Map<BlockId, number>();
  for (const module of catalog.modules) {
    const assigned = assignment(catalog, module, stateOf(states, module.code), choice);
    if (!assigned) continue;
    ects.set(assigned.block.id, (ects.get(assigned.block.id) ?? 0) + module.ects);
    modules.set(assigned.block.id, (modules.get(assigned.block.id) ?? 0) + 1);
  }
  const ownBlocks = rules.blocks.filter((block) => block.pool.kind === "own");
  for (const block of ownBlocks) {
    const standIn = block.pool.kind === "own" ? block.pool.module : undefined;
    if (standIn !== undefined && (modules.get(block.id) ?? 0) > 0) continue;
    const entered = courses.filter((course) => (course.block ?? ownBlocks[0]?.id) === block.id);
    ects.set(block.id, (ects.get(block.id) ?? 0) + entered.reduce((total, course) => total + course.ects, 0));
  }
  const blocks = rules.blocks.map((block): BlockPlan => {
    const value = round1(ects.get(block.id) ?? 0);
    const required = block.pool.kind === "choose" ? block.pool.count : undefined;
    const planned = modules.get(block.id) ?? 0;
    const tooMany = required !== undefined && planned > required;
    const tooFew = required !== undefined && planned < required;
    const state = value > block.ects.max || tooMany ? "over" : value < block.ects.min || tooFew ? "under" : "ok";
    return {
      block: block.id,
      ects: value,
      min: block.ects.min,
      max: block.ects.max,
      ...(required !== undefined ? { count: { planned, required } } : {}),
      state,
    };
  });
  const sums = rules.sums.map((sum) => {
    const value = round1(sum.blocks.reduce((total, id) => total + (ects.get(id) ?? 0), 0));
    return { blocks: sum.blocks, ects: value, min: sum.min, max: sum.max, ok: value >= sum.min && value <= sum.max };
  });
  return { blocks, sums, ok: blocks.every((b) => b.state === "ok") && sums.every((s) => s.ok) };
}
