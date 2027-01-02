/**
 * A part catalog for the subject studied beside it. Some Lehramt ordinances fix a block's modules by the other subject ("mit
 * Physik: Ersatzmodul"): once it is known, the blocks of that variant (`Block.beside`) stand in the block's place, in the grade,
 * the sums and the model plan too, whose slots name the modules the variant makes compulsory. Without a second subject the block
 * keeps the choice. Modules that no longer apply stay in the catalog, so what a student stored for one is still shown.
 */
import type { ModuleCode } from "../../moduleCode";
import type { Block, BlockId, ModelPlanEntry, ModuleFacts, ProgrammeCatalog, TrackRules } from "../rules/types";
import { offeredIn } from "./terms";

/** What fills a slot of the plan: a compulsory module or a block to choose from, with the ECTS it still needs. */
interface Filling {
  fill: { kind: "module"; code: ModuleCode } | { kind: "block"; blocks: readonly BlockId[] };
  ects: number;
  /** A module's facts, for its term. */
  module?: ModuleFacts;
  /** Once a module begins: whether it left its slot for its recommended semester. */
  moved?: boolean;
}

const codesOf = ({ pool }: Block) => ("codes" in pool ? pool.codes : []);

/**
 * The plan with `blocks` in the slots of block `own`, in their order, spread over slots where they must; not what it names
 * already. Its slots are the entries of the block and of the compulsory modules the variant drops. A module the slot's term
 * doesn't offer (Biochemie in summer, in the winter slot of Chemie) goes to its recommended semester.
 */
function planned(
  plan: TrackRules["modelPlan"],
  own: Block,
  blocks: readonly Block[],
  part: ProgrammeCatalog,
): TrackRules["modelPlan"] {
  const kept = new Set(blocks.flatMap(codesOf));
  const dropped = new Set(own.pool.kind === "modules" ? own.pool.codes.filter((code) => !kept.has(code)) : []);
  const named = new Set(
    plan.flatMap((entry) => (entry.kind === "module" && !dropped.has(entry.code) ? [entry.code] : [])),
  );
  const left = blocks.flatMap(({ id, pool, ects }): Filling[] =>
    pool.kind === "modules"
      ? part.modules
          .filter(({ code }) => pool.codes.includes(code) && !named.has(code))
          .map((module) => ({ fill: { kind: "module", code: module.code }, ects: module.ects, module }))
      : [{ fill: { kind: "block", blocks: [id] }, ects: ects.max }],
  );
  return plan.flatMap((entry): ModelPlanEntry[] => {
    if (entry.kind === "module" ? !dropped.has(entry.code) : entry.blocks.join() !== own.id) return [entry];
    let room = entry.ects;
    return left.flatMap((next): ModelPlanEntry[] => {
      const ects = Math.min(room, next.ects);
      room -= ects;
      next.ects -= ects;
      if (ects <= 0) return [];
      next.moved ??= next.module !== undefined && !offeredIn(next.module, entry.studySemester);
      const studySemester = next.moved && next.module ? next.module.recommendedSemester : entry.studySemester;
      return [{ ...next.fill, studySemester, ects }];
    });
  });
}

function rulesBeside(rules: TrackRules, subject: string, part: ProgrammeCatalog): TrackRules {
  const settled = rules.blocks.flatMap((block) => {
    const variant = block.beside?.find(({ subjects }) => subjects?.includes(subject) ?? true);
    return variant ? [{ block, blocks: variant.blocks }] : [];
  });
  const variants = new Map<BlockId, readonly Block[]>(settled.map(({ block, blocks }) => [block.id, blocks]));
  const inPlace = <T extends { blocks: readonly BlockId[] }>(list: readonly T[]): T[] =>
    list.map((own) => ({ ...own, blocks: own.blocks.flatMap((id) => variants.get(id)?.map((b) => b.id) ?? [id]) }));
  return {
    ...rules,
    // Settled for good: what the choice would be beside another subject no longer matters.
    blocks: rules.blocks.flatMap(({ beside: _settled, ...block }) => variants.get(block.id) ?? [block]),
    sums: inPlace(rules.sums),
    grade: { ...rules.grade, groups: inPlace(rules.grade.groups) },
    modelPlan: settled.reduce((plan, { block, blocks }) => planned(plan, block, blocks, part), rules.modelPlan),
  };
}

/** The part as it is studied beside Fachgebiet `subject`; unchanged without one. */
export function besideSubject(part: ProgrammeCatalog, subject: string | undefined): ProgrammeCatalog {
  if (subject === undefined) return part;
  const rules = Object.entries(part.rules).map(([track, own]) => [track, rulesBeside(own, subject, part)]);
  return { ...part, rules: Object.fromEntries(rules) };
}
