/**
 * A part catalog for the subject studied beside it. Some Lehramt ordinances fix a block's modules by the other subject ("mit
 * Physik: Ersatzmodul"): once it is known, the blocks of that variant (`Block.beside`) stand in the block's place, in the grade,
 * the sums and the model plan too, whose slots name the modules the variant makes compulsory. Without a second subject the block
 * keeps the choice. Modules that no longer apply stay in the catalog, so what a student stored for one is still shown.
 */
import type { ModuleCode } from "../../moduleCode";
import type { Block, BlockId, ModelPlanEntry, ProgrammeCatalog, TrackRules } from "../rules/types";

/** What fills a slot of the plan: a compulsory module or a block to choose from, with the ECTS it still needs. */
interface Filling {
  fill: { kind: "module"; code: ModuleCode } | { kind: "block"; blocks: readonly BlockId[] };
  ects: number;
}

/** The plan with `blocks` in the slots of block `id`, in their order, spread over slots where they must; not what it names already. */
function planned(
  plan: TrackRules["modelPlan"],
  id: BlockId,
  blocks: readonly Block[],
  part: ProgrammeCatalog,
): TrackRules["modelPlan"] {
  const named = new Set(plan.flatMap((entry) => (entry.kind === "module" ? [entry.code] : [])));
  const left = blocks.flatMap(({ id: own, pool, ects }): Filling[] =>
    pool.kind === "modules"
      ? part.modules
          .filter(({ code }) => pool.codes.includes(code) && !named.has(code))
          .map(({ code, ects: size }) => ({ fill: { kind: "module", code }, ects: size }))
      : [{ fill: { kind: "block", blocks: [own] }, ects: ects.max }],
  );
  return plan.flatMap((entry): ModelPlanEntry[] => {
    if (entry.kind === "module" || entry.blocks.join() !== id) return [entry];
    let room = entry.ects;
    return left.flatMap((next): ModelPlanEntry[] => {
      const ects = Math.min(room, next.ects);
      room -= ects;
      next.ects -= ects;
      return ects > 0 ? [{ ...next.fill, studySemester: entry.studySemester, ects }] : [];
    });
  });
}

function rulesBeside(rules: TrackRules, subject: string, part: ProgrammeCatalog): TrackRules {
  const variants = new Map<BlockId, readonly Block[]>();
  for (const { id, beside } of rules.blocks) {
    const variant = beside?.find(({ subjects }) => subjects?.includes(subject) ?? true);
    if (variant) variants.set(id, variant.blocks);
  }
  const inPlace = <T extends { blocks: readonly BlockId[] }>(list: readonly T[]): T[] =>
    list.map((own) => ({ ...own, blocks: own.blocks.flatMap((id) => variants.get(id)?.map((b) => b.id) ?? [id]) }));
  return {
    ...rules,
    blocks: rules.blocks.flatMap((block) => variants.get(block.id) ?? [block]),
    sums: inPlace(rules.sums),
    grade: { ...rules.grade, groups: inPlace(rules.grade.groups) },
    modelPlan: [...variants].reduce((plan, [id, blocks]) => planned(plan, id, blocks, part), rules.modelPlan),
  };
}

/** The part as it is studied beside Fachgebiet `subject`; unchanged without one. */
export function besideSubject(part: ProgrammeCatalog, subject: string | undefined): ProgrammeCatalog {
  if (subject === undefined) return part;
  const rules = Object.entries(part.rules).map(([track, own]) => [track, rulesBeside(own, subject, part)]);
  return { ...part, rules: Object.fromEntries(rules) };
}
