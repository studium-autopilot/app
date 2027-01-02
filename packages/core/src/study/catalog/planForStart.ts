/**
 * The plan of a programme whose modules run only every second year (Lehramt Katholische Theologie: LHS 1 to 4), for the student's
 * own study start: whoever begins in an even year meets them in another order than whoever begins in an odd one.
 */
import type { ModelPlanEntry, ModuleFacts, ProgrammeCatalog } from "../rules/types";
import type { StudyProfile } from "../profile";
import { parseSemesterName } from "../semester/semesterName";
import { nthSemesterName } from "../semester/studySemesters";

type Start = Pick<StudyProfile, "studyStart" | "leaveSemesters">;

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

/**
 * The catalog with those modules in the semesters they run in for this student, in place of the plan's open ECTS of their block.
 * A module without one keeps no semester, and the plan its open ECTS. Any other catalog comes back as it is.
 */
export function planForStart(catalog: ProgrammeCatalog, start: Start): ProgrammeCatalog {
  const own = catalog.modules.flatMap((module) =>
    module.everySecondYear ? [{ code: module.code, ects: module.ects, semester: semesterOf(module, start) }] : [],
  );
  if (own.length === 0) return catalog;
  const rules = Object.entries(catalog.rules).map(([track, of]) => {
    const modelPlan = of.modelPlan.map((entry): ModelPlanEntry => {
      if (entry.kind === "module") return entry;
      const pool = of.blocks.find((block) => entry.blocks.length === 1 && block.id === entry.blocks[0])?.pool;
      const here = own.find(
        ({ code, ects, semester }) =>
          semester === entry.studySemester &&
          ects === entry.ects &&
          pool?.kind === "modules" &&
          pool.codes.includes(code),
      );
      return here ? { kind: "module", studySemester: here.semester, ects: here.ects, code: here.code } : entry;
    });
    return [track, { ...of, modelPlan }] as const;
  });
  return {
    ...catalog,
    modules: catalog.modules.map((module) => {
      const semester = own.find(({ code }) => code === module.code)?.semester;
      return semester === undefined ? module : { ...module, recommendedSemester: semester };
    }),
    rules: Object.fromEntries(rules),
  };
}
