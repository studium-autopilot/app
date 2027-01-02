/**
 * The plan of a programme whose modules run only every second year (Katholische Theologie: LHS 1 to 4 in the Lehramt, BAHS and
 * NFHS 1 to 4 in the B.A., most of the Magister), for the student's own study start: whoever begins in an even year meets them in
 * another order than whoever begins in an odd one.
 */
import type { ModelPlanEntry, ModuleFacts, ProgrammeCatalog, TrackRules } from "../rules/types";
import type { ModuleCode } from "../../moduleCode";
import type { StudyProfile } from "../profile";
import { parseSemesterName } from "../semester/semesterName";
import { nthSemesterName } from "../semester/studySemesters";

type Start = Pick<StudyProfile, "studyStart" | "leaveSemesters">;
/** The modules that run every second year, each with its study semester for this student (`semesterOf`). */
type Own = ReadonlyMap<ModuleCode, { ects: number; semester: number }>;
type Plan = readonly ModelPlanEntry[];

/**
 * The study semester the module runs in for this student, 0 for none of its plan's. The plans are printed for a start in winter;
 * after a start in summer or an odd number of leave semesters their semesters fall into the other term, where nothing is claimed.
 */
function semesterOf({ everySecondYear }: ModuleFacts, { studyStart, leaveSemesters }: Start): number {
  if (!everySecondYear || studyStart === null) return 0;
  const runs = (n: number) => {
    const id = parseSemesterName(nthSemesterName(studyStart, leaveSemesters, n));
    return (
      id?.term === (n % 2 === 1 ? "winter" : "summer") && (id.year % 2 === 0 ? "even" : "odd") === everySecondYear.years
    );
  };
  return everySecondYear.semesters.find(runs) ?? 0;
}

/** The plan with each such module in place of its block's open ECTS, in the semester it runs in. */
function filledPlan({ modelPlan, blocks }: TrackRules, own: Own): ModelPlanEntry[] {
  return modelPlan.map((entry) => {
    if (entry.kind === "module") return entry;
    const pool = blocks.find((block) => entry.blocks.length === 1 && block.id === entry.blocks[0])?.pool;
    const here = [...own].find(
      ([code, { ects, semester }]) =>
        semester === entry.studySemester &&
        ects === entry.ects &&
        pool?.kind === "modules" &&
        pool.codes.includes(code),
    );
    return here ? { kind: "module", studySemester: entry.studySemester, ects: entry.ects, code: here[0] } : entry;
  });
}

/** What the plan has taught before semester `n`, as one comparable text. */
const taughtBefore = (plan: Plan, n: number) =>
  plan
    .flatMap((e) => (e.studySemester < n && e.kind === "module" ? [`${e.code} ${e.ects}`] : []))
    .sort()
    .join();

/**
 * The printed plan the student follows. Both plans teach the same up to some semesters (the start, and the end of the
 * Grundlagenphase); there the one goes on whose modules run then. A module that doesn't run in its plan's semester, after a start
 * in summer or leave semesters, leaves its block's open ECTS there.
 */
function printedPlan({ modelPlan, plansByYear, blocks }: TrackRules, own: Own): Plan {
  if (!plansByYear) return modelPlan;
  const { even, odd } = plansByYear;
  const last = Math.max(...even.map((e) => e.studySemester));
  const at = (plan: Plan, n: number) => plan.filter((e) => e.studySemester === n);
  const runs = (e: ModelPlanEntry) =>
    e.kind === "block" || (own.get(e.code)?.semester ?? e.studySemester) === e.studySemester;
  const opened = (e: ModelPlanEntry): ModelPlanEntry => {
    const block = blocks.find(
      ({ pool }) => e.kind === "module" && pool.kind === "modules" && pool.codes.includes(e.code),
    );
    return runs(e) || !block ? e : { kind: "block", studySemester: e.studySemester, ects: e.ects, blocks: [block.id] };
  };
  let plan = even;
  return Array.from({ length: last }, (_, i) => i + 1).flatMap((n) => {
    if (taughtBefore(even, n) === taughtBefore(odd, n)) plan = [even, odd].find((p) => at(p, n).every(runs)) ?? plan;
    return at(plan, n).map(opened);
  });
}

/** The first semester a plan names the module in; 0 for none. */
function firstIn(plan: Plan, code: ModuleCode): number {
  const semesters = plan.flatMap((e) => (e.kind === "module" && e.code === code ? [e.studySemester] : []));
  return semesters.length > 0 ? Math.min(...semesters) : 0;
}

/**
 * The catalog with those modules in the semesters they run in for this student, in place of the plan's open ECTS of their block.
 * A module without one keeps no semester, and the plan its open ECTS. Any other catalog comes back as it is.
 */
export function planForStart(catalog: ProgrammeCatalog, start: Start): ProgrammeCatalog {
  const own: Own = new Map(
    catalog.modules.flatMap((module) =>
      module.everySecondYear ? [[module.code, { ects: module.ects, semester: semesterOf(module, start) }]] : [],
    ),
  );
  if (own.size === 0) return catalog;
  const rules = Object.fromEntries(
    Object.entries(catalog.rules).map(([track, of]) => [
      track,
      { ...of, modelPlan: of.plansByYear ? printedPlan(of, own) : filledPlan(of, own) },
    ]),
  );
  const printed = catalog.rules[catalog.undecidedTrack]?.plansByYear;
  const followed = rules[catalog.undecidedTrack]?.modelPlan ?? [];
  const semesterIn = ({ code, recommendedSemester }: ModuleFacts) => {
    if (printed && firstIn(printed.even, code) !== firstIn(printed.odd, code)) return firstIn(followed, code);
    return own.get(code)?.semester ?? recommendedSemester;
  };
  return {
    ...catalog,
    modules: catalog.modules.map((module) => {
      const semester = semesterIn(module);
      return semester === module.recommendedSemester ? module : { ...module, recommendedSemester: semester };
    }),
    rules,
  };
}
