/** Checks of the modules that run every second year (`ModuleFacts.everySecondYear`) and of the plans printed for both years. */
import type { ModelPlanEntry, ModuleFacts, ProgrammeCatalog, TrackRules } from "./types";

const YEARS = ["even", "odd"] as const;

/** The term and the year's parity study semester `n` has after a start in a winter of an even or odd year. */
const runsIn = ({ offered, everySecondYear }: ModuleFacts, n: number, start: "even" | "odd"): boolean =>
  offered.includes(n % 2 === 1 ? "winter" : "summer") &&
  ((Math.floor(n / 2) % 2 === 0) === (start === "even") ? "even" : "odd") === everySecondYear?.years;

/**
 * Each such module runs in exactly one of its semesters after a start in either year, and the plan without a start names none of
 * them. Where both plans are printed, each is a whole plan and names the module in a semester it runs in.
 */
export function secondYearIssues(catalog: ProgrammeCatalog): string[] {
  const own = new Map(catalog.modules.filter((m) => m.everySecondYear).map((m) => [m.code, m]));
  const issues = [...own.values()].flatMap((module) => {
    const semesters = module.everySecondYear?.semesters ?? [];
    const fits = YEARS.every((start) => semesters.filter((n) => runsIn(module, n, start)).length === 1);
    return fits && module.recommendedSemester === 0
      ? []
      : [`${module.code}: every second year, but not one semester a start`];
  });
  for (const [track, rules] of Object.entries(catalog.rules)) {
    const names = (plan: readonly ModelPlanEntry[]) =>
      plan.flatMap((e) => (e.kind === "module" ? [[e.code, e] as const] : []));
    if (names(rules.modelPlan).some(([code]) => own.has(code)))
      issues.push(`${track}: a module of every second year in the plan`);
    // `composedCatalog` doesn't carry them: a part of a degree says its years by its modules alone.
    if (rules.plansByYear && catalog.part) issues.push(`${track}: printed plans in a part of a degree`);
    issues.push(...printedIssues(rules, own, names).map((issue) => `${track}: ${issue}`));
  }
  return issues;
}

function printedIssues(
  { plansByYear, totalEcts }: TrackRules,
  own: ReadonlyMap<string, ModuleFacts>,
  names: (plan: readonly ModelPlanEntry[]) => (readonly [string, ModelPlanEntry])[],
): string[] {
  if (!plansByYear) return [];
  return YEARS.flatMap((year) => {
    const plan = plansByYear[year];
    const sum = plan.reduce((total, e) => total + e.ects, 0);
    const wrong = names(plan).filter(([code, e]) => {
      const module = own.get(code);
      return module && !runsIn(module, e.studySemester, year);
    });
    return [
      ...(sum === totalEcts ? [] : [`the ${year} years' plan gives ${sum} ECTS`]),
      ...wrong.map(([code, e]) => `${code} doesn't run in semester ${e.studySemester} of the ${year} years' plan`),
    ];
  });
}
