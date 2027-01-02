/**
 * Lehramt Katholische Theologie, whose LHS 1 to 4 run only every second year: the two plans the handbook prints on p. 10, by the
 * study start. A winter "gerade" begins in an even year: WS 2026/27, before the summer "ungerade" of 2027.
 */
import { describe, expect, it } from "vitest";
import type { StudyProfile } from "../profile";
import { studyProgress } from "../view/progress";
import { studyData } from "../testFixtures";
import { catalogOf } from "./degree";
import { planForStart } from "./planForStart";
import { bundledCatalog } from "./registry";

const ID = "bed-katholische-theologie-po2015";
const PARTS = { programme: ID, parts: [ID, "bed-latein-po2015"] };
const LHS = ["LHS 1", "LHS 2", "LHS 3", "LHS 4"];
const TODAY = "2026-11-10";

const student = (studyStart: string | null, leaveSemesters: readonly string[] = []): StudyProfile => ({
  ...PARTS,
  studyStart,
  track: "open",
  leaveSemesters,
});
/** LHS 1 to 4 by the semester the path of a whole degree puts them in, with its study semester. */
function path(profile: StudyProfile) {
  const catalog = planForStart(catalogOf(profile), profile);
  const { semesters } = studyProgress(studyData({ catalog, profile, modules: [] }), TODAY);
  return Object.fromEntries(
    semesters.flatMap(({ entry, modules }) =>
      modules
        .filter((m) => LHS.includes(m.code))
        .map((m) => [m.code, `${entry.studySemester}: ${entry.semester.name}`]),
    ),
  );
}
const facts = (profile: StudyProfile) =>
  planForStart(catalogOf(profile), profile)
    .modules.filter((m) => LHS.includes(m.code))
    .map((m) => m.recommendedSemester);

describe("modules that run every second year", () => {
  it("come as LHS 1, 2, 3, 4 after a start in an even year", () => {
    expect(path(student("WS 2024/25"))).toEqual({
      "LHS 1": "3: WS 2025/26",
      "LHS 2": "4: SS 2026",
      "LHS 3": "5: WS 2026/27",
      "LHS 4": "6: SS 2027",
    });
    expect(path(student("WS 2026/27"))).toEqual({
      "LHS 1": "3: WS 2027/28",
      "LHS 2": "4: SS 2028",
      "LHS 3": "5: WS 2028/29",
      "LHS 4": "6: SS 2029",
    });
    expect(facts(student("WS 2026/27"))).toEqual([3, 4, 5, 6]);
  });

  it("come as LHS 3, 4, 1, 2 after a start in an odd year", () => {
    expect(path(student("WS 2025/26"))).toEqual({
      "LHS 3": "3: WS 2026/27",
      "LHS 4": "4: SS 2027",
      "LHS 1": "5: WS 2027/28",
      "LHS 2": "6: SS 2028",
    });
    expect(facts(student("WS 2025/26"))).toEqual([5, 6, 3, 4]);
  });

  it("take the place of the block's open ECTS, in both tracks and without changing a semester's sum", () => {
    const sums = (profile: StudyProfile) => {
      const { rules } = planForStart(bundledCatalog(ID), profile);
      return Object.values(rules).map(({ modelPlan }) =>
        [1, 2, 3, 4, 5, 6].map((n) =>
          modelPlan.filter((e) => e.studySemester === n).reduce((sum, e) => sum + e.ects, 0),
        ),
      );
    };
    expect(sums(student("WS 2026/27"))).toEqual(sums(student(null)));
    for (const { modelPlan } of Object.values(planForStart(bundledCatalog(ID), student("WS 2026/27")).rules))
      expect(modelPlan.some((e) => e.kind === "block" && e.blocks.includes("main"))).toBe(false);
  });

  it("have no semester where the handbook prints no plan: a start in summer, a shifted term, no start", () => {
    for (const profile of [student("SS 2026"), student("WS 2024/25", ["SS 2025"]), student(null)]) {
      expect(facts(profile)).toEqual([0, 0, 0, 0]);
      expect(path(profile)).toEqual({});
    }
    const open = studyProgress(
      studyData({
        catalog: planForStart(catalogOf(PARTS), student("SS 2026")),
        profile: student("SS 2026"),
        modules: [],
      }),
      TODAY,
    ).semesters.find(({ entry }) => entry.studySemester === 3)?.open;
    expect(open?.some(({ blocks, ects }) => blocks.some((id) => id.endsWith("main")) && ects === 9)).toBe(true);
  });

  it("leave no open ECTS once taken, also where the student entered no semester for them", () => {
    const profile = student("SS 2023");
    const catalog = planForStart(catalogOf(profile), profile);
    const open = (codes: readonly string[]) =>
      studyProgress(
        studyData({ catalog, profile, modules: codes.map((code) => ({ code, status: "passed", grade: 2 })) }),
        TODAY,
      )
        .semesters.flatMap((semester) => semester.open)
        .filter(({ blocks }) => blocks.some((id) => id.endsWith("main")))
        .reduce((sum, { ects }) => sum + ects, 0);
    // FS 3 to 5: the 6th waits for the subject of the thesis.
    expect([open([]), open(["LHS 1"]), open(LHS)]).toEqual([27, 18, 0]);
  });

  it("follow a year's leave before the Hauptstudium, and after it name only what still comes", () => {
    expect(path(student("WS 2024/25", ["WS 2025/26", "SS 2026"]))).toMatchObject({ "LHS 3": "3: WS 2026/27" });
    // LHS 1 and 2 taken in FS 3 and 4; the year away leaves FS 5 and 6 in a year that runs them again, not LHS 3 and 4.
    expect(path(student("WS 2024/25", ["WS 2026/27", "SS 2027"]))).toEqual({
      "LHS 1": "3: WS 2025/26",
      "LHS 2": "4: SS 2026",
    });
  });

  it("leave every other programme's catalog untouched", () => {
    const ecoba = bundledCatalog("ecoba-po2023");
    expect(planForStart(ecoba, student("WS 2026/27"))).toBe(ecoba);
  });
});
