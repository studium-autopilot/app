/**
 * A part catalog for the subject studied beside it. Some Lehramt ordinances fix a block's modules by the other subject ("mit
 * Physik: Ersatzmodul"): once it is known, the block takes that variant (`Block.beside`), and its slots in the model plan name
 * the modules it makes compulsory. Without a second subject the block keeps the choice. Modules that no longer apply stay in the
 * catalog, so what a student stored for one is still shown.
 */
import type { ModelPlanEntry, ProgrammeCatalog, TrackRules } from "../rules/types";

/** A plan with the compulsory modules `codes` in the slots of block `id`, in their order, one spread over slots where it must. */
function named(plan: TrackRules["modelPlan"], id: string, codes: readonly string[], part: ProgrammeCatalog) {
  const left = codes.map((code) => ({ code, ects: part.modules.find((m) => m.code === code)?.ects ?? 0 }));
  return plan.flatMap((entry): ModelPlanEntry[] => {
    if (entry.kind === "module" || entry.blocks.join() !== id) return [entry];
    let room = entry.ects;
    return left.flatMap((module): ModelPlanEntry[] => {
      const ects = Math.min(room, module.ects);
      room -= ects;
      module.ects -= ects;
      return ects > 0 ? [{ kind: "module", studySemester: entry.studySemester, ects, code: module.code }] : [];
    });
  });
}

function rulesBeside(rules: TrackRules, subject: string, part: ProgrammeCatalog): TrackRules {
  let modelPlan = rules.modelPlan;
  const blocks = rules.blocks.map(({ beside, ...block }) => {
    const variant = beside?.find(({ subjects }) => subjects?.includes(subject) ?? true);
    if (!variant) return block;
    const { name, pool } = variant;
    if (pool.kind === "modules") modelPlan = named(modelPlan, block.id, pool.codes, part);
    return { ...block, name, pool };
  });
  return { ...rules, blocks, modelPlan };
}

/** The part as it is studied beside Fachgebiet `subject`; unchanged without one. */
export function besideSubject(part: ProgrammeCatalog, subject: string | undefined): ProgrammeCatalog {
  if (subject === undefined) return part;
  const rules = Object.entries(part.rules).map(([track, own]) => [track, rulesBeside(own, subject, part)]);
  return { ...part, rules: Object.fromEntries(rules) };
}
