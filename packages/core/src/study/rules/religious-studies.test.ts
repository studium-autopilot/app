/**
 * Religionswissenschaft, Islamische Theologie, the M.A. Islamische Praktische Theologie and the Katholisch-Theologische Fakultät's
 * degrees outside the Lehramt with invented students: a complete plan passes, a typical mistake fails, a transcript gives the grade
 * worked out by hand, and the year a student starts in decides the plan where modules run only every second year.
 */
import { describe, expect, it } from "vitest";
import { catalogOf, partOptions } from "../catalog/degree";
import { KATHTHEOL_2015 } from "../catalog/frames/kaththeol2015";
import { bundledCatalog, type ProgrammeId } from "../catalog/registry";
import { forStudyStart, oddYearCatalog } from "../catalog/studyStart";
import { certificateDeadline, examForm, retakeDeadline, withdrawalDeadline } from "../regulations/examDates";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { catalogIssues } from "./check";
import { completePlan, outOfTerm, ownCourses, transcript, unmet, withAdditional } from "./completePlans";
import { overallGrade } from "./grade";
import { targetOutlook } from "./targetOutlook";
import type { ProgrammeCatalog } from "./types";

const HF_REL = "hf-religionswissenschaft-po2023";
const NF_REL = "nf-religionswissenschaft-po2023";
const HF_ISLAM = "hf-islamische-theologie-po2023";
const NF_ISLAM = "nf-islamische-theologie-po2023";
const MA_IPT = "ma-islamische-praktische-theologie-po2020";
const HF_KATH = "hf-katholische-theologie-po2015";
const NF_KATH = "nf-katholische-theologie-po2015";
const MAGISTER = "magister-theologiae-po2015";
const CHURCH = "theologische-hauptpruefung-po2015";
const CATHOLIC = [HF_KATH, NF_KATH, MAGISTER, CHURCH] as const;
const ALL = [HF_REL, NF_REL, HF_ISLAM, NF_ISLAM, MA_IPT, ...CATHOLIC] as const;

const grade = (id: ProgrammeId, states: ReturnType<typeof transcript>) =>
  overallGrade(bundledCatalog(id), states, "standard").grade;
const plan = (id: ProgrammeId, ...chosen: string[]) => completePlan(bundledCatalog(id), "standard", ...chosen);
const open = (id: ProgrammeId, states: ReturnType<typeof plan>, own = ownCourses({})) =>
  unmet(bundledCatalog(id), states, "standard", own);
const procedure = (id: ProgrammeId) => {
  const found = examProcedureOf(id);
  if (!found) throw new Error(id);
  return found;
};
/** Grades for codes that share a prefix, by their number. */
const graded = (prefix: string, grades: readonly number[], from = 1) =>
  grades.map((value, i) => [`${prefix}${i + from}`, value] as const);

it("are consistent catalogs, whose plans begin no module in a term it isn't offered in, in even and odd years", () => {
  for (const id of ALL) {
    expect(catalogIssues(bundledCatalog(id)), id).toEqual([]);
    for (const catalog of [bundledCatalog(id), oddYearCatalog(bundledCatalog(id))])
      expect(outOfTerm(catalog), id).toEqual([]);
  }
});

describe("Religionswissenschaft", () => {
  it("is complete with every module, and not without the Profilbildung", () => {
    expect(open(HF_REL, plan(HF_REL))).toEqual([]);
    expect(open(NF_REL, plan(NF_REL))).toEqual([]);
    expect(open(NF_REL, withAdditional(plan(NF_REL), "REL-PB"))).toEqual([["further", "under"]]);
  });

  it("weighs every graded module by CP, the Bachelorarbeit too, and cuts after two decimals", () => {
    const credits = (code: string) => bundledCatalog(HF_REL).modules.find((m) => m.code === code)?.ects;
    expect([credits("REL-GRUND-1"), credits("REL-RG"), credits("REL-BA")]).toEqual([9, 12, 12]);
    // (9 · 1,7 + 12 · 2,3 + 12 · 1,0) / 33 = 54,9 / 33 = 1,6636….
    expect(grade(HF_REL, transcript(["REL-GRUND-1", 1.7], ["REL-RG", 2.3], ["REL-BA", 1.0]))).toBe(1.66);
    // (9 · 1,7 + 9 · 2,3) / 18 = 2,0: the Nebenfach's module has 9 CP.
    expect(grade(NF_REL, transcript(["REL-GRUND-1", 1.7], ["REL-RG-NF", 2.3]))).toBe(2);
  });
});

describe("Islamische Theologie", () => {
  it("is complete with every module, and not without one of the four Arabic ones", () => {
    expect(open(HF_ISLAM, plan(HF_ISLAM))).toEqual([]);
    expect(open(NF_ISLAM, plan(NF_ISLAM))).toEqual([]);
    expect(open(HF_ISLAM, withAdditional(plan(HF_ISLAM), "ISL-B.A.-HF 9"))).toEqual([["languages", "under"]]);
  });

  it("weighs the Bachelorarbeit 20 % and leaves 'Islam und andere Religionen' out, though it has a grade", () => {
    const states = transcript(["ISL-B.A.-HF 1", 2.0], ["ISL-B.A.-HF 13", 4.0], ["ISL-B.A.-HF 16", 1.0]);
    // 0,8 · 2,0 + 0,2 · 1,0 = 1,8.
    expect(grade(HF_ISLAM, states)).toBe(1.8);
  });

  it("gives the M.A. 20 % for the Masterarbeit and asks for 90 CP before it", () => {
    expect(open(MA_IPT, plan(MA_IPT))).toEqual([]);
    expect(open(MA_IPT, withAdditional(plan(MA_IPT), "IPT-P8"))).toEqual([["practice", "under"]]);
    expect(grade(MA_IPT, transcript(["IPT-P1", 2.3], ["IPT-P12", 1.3]))).toBe(2.1);
    expect(studyRulesOf(MA_IPT)?.thesis?.admission?.wording).toContain("90 CP");
  });
});

describe("Katholische Theologie", () => {
  const ELECTIVES = ["BAHS 5.1", "BAHS 5.3", "BAHS 5.6"] as const;

  it("wants three of six electives in the Hauptfach, and one of two in the Nebenfach", () => {
    const keySkills = ownCourses({ keySkills: 21 });
    expect(open(HF_KATH, plan(HF_KATH, ...ELECTIVES), keySkills)).toEqual([]);
    expect(open(HF_KATH, plan(HF_KATH, "BAHS 5.1", "BAHS 5.3"), keySkills)).toEqual([["electives", "under"]]);
    expect(open(HF_KATH, plan(HF_KATH, ...ELECTIVES), ownCourses({ keySkills: 12 }))).toEqual([["keySkills", "under"]]);
    expect(open(NF_KATH, plan(NF_KATH, "NFHS 5.2"))).toEqual([]);
    expect(open(NF_KATH, plan(NF_KATH))).toEqual([["elective", "under"]]);
  });

  it("counts every exam the same and the Bachelorarbeit a quarter, cut after one decimal", () => {
    const hf = transcript(
      ...graded("BAOS ", [2.0, 1.7, 2.3, 2.0]),
      ...graded("BAHS ", [1.0, 2.0, 3.0, 2.0]),
      ["BAHS 5.1", 1.3],
      ["BAHS 5.3", 1.7],
      ["BAHS 5.6", 3.0],
      ["BAHS 6"],
      ["BAHS 7", 1.0],
    );
    // The ordinance: (8,0 + 8,0 + 6,0) / 11 = 2,0; 0,75 · 2,0 + 0,25 · 1,0 = 1,75.
    expect(grade(HF_KATH, hf)).toBe(1.7);
    const shared = [...graded("NFOS ", [2.0, 2.3]), ...graded("NFHS ", [1.0, 2.0, 3.0, 1.3])];
    // (4,3 + 7,3 + 4,0) / 7 = 2,228…; the Auslandsstudium has no grade: 11,6 / 6 = 1,933….
    expect(grade(NF_KATH, transcript(...shared, ["NFHS 5.1", 4.0]))).toBe(2.2);
    const abroad = overallGrade(bundledCatalog(NF_KATH), transcript(...shared, ["NFHS 5.2"]), "standard");
    expect(abroad).toMatchObject({ grade: 1.9, missing: [] });

    const degree = catalogOf({ programme: HF_KATH, parts: [HF_KATH, NF_REL] });
    expect(catalogIssues(degree)).toEqual([]);
    const whole = overallGrade(degree, [...hf, ...transcript(["REL-GRUND-1", 1.7], ["REL-RG-NF", 2.3])], "standard");
    // Hauptfach 2,0 twice with a quarter of it the thesis, the thesis once, the Nebenfach 2,0 once:
    // (2 · 1,75 + 1,0 + 2,0) / 4 = 1,625.
    expect(whole.grade).toBe(1.6);
  });

  it("counts BAOS 3 no more than an exam with fewer CP, and cuts the exams' mean before it is weighed", () => {
    // (1,0 + 3,0) / 2 = 2,0, where CP would give (6 · 1,0 + 9 · 3,0) / 15 = 2,2.
    expect(grade(HF_KATH, transcript(["BAOS 1", 1.0], ["BAOS 3", 3.0]))).toBe(2);
    // In the whole degree too, where the Fachnote comes from the composed rules.
    const degree = catalogOf({ programme: HF_KATH, parts: [HF_KATH, NF_REL] });
    const whole = overallGrade(degree, transcript(["BAOS 1", 1.0], ["BAOS 3", 3.0]), "standard");
    expect([whole.grade, whole.parts?.[0]?.mean]).toEqual([2, 2]);
    // 6,4 / 3 = 2,133… → 2,1; 0,75 · 2,1 + 0,25 · 2,0 = 2,075 → 2,0. Uncut it would be 2,1.
    const cut = transcript(["BAOS 1", 1.7], ["BAOS 2", 2.0], ["BAOS 4", 2.7], ["BAHS 7", 2.0]);
    expect(grade(HF_KATH, cut)).toBe(2);
  });

  it("marks a grade whose ordinance leaves open how it is formed, never the Magister's or a missing one", () => {
    const marked = (id: ProgrammeId, code: string) =>
      overallGrade(bundledCatalog(id), transcript([code, 2.0]), "standard").unconfirmed;
    expect(marked(HF_KATH, "BAOS 1")).toBe(true);
    expect(marked(NF_KATH, "NFOS 1")).toBe(true);
    expect(marked(MAGISTER, "MOP 1")).toBeUndefined();
    expect(overallGrade(bundledCatalog(HF_KATH), [], "standard").unconfirmed).toBeUndefined();
    // Its subject's open question is the whole degree's, under another frame too.
    const minor = catalogOf({ programme: HF_REL, parts: [HF_REL, NF_KATH] });
    expect(overallGrade(minor, transcript(["REL-GRUND-1", 1.7]), "standard").unconfirmed).toBe(true);
  });

  it("says that the ordinance gives the Bachelorarbeit no weight in the Gesamtnote", () => {
    expect(KATHTHEOL_2015.grade.unconfirmed).toBe(true);
    expect(studyRulesOf(catalogOf({ programme: HF_KATH, parts: [HF_KATH, NF_ISLAM] }).id)?.grade).toMatchObject({
      unconfirmed: true,
    });
  });

  it("combines the Hauptfach with any other Nebenfach, never with its own", () => {
    const minor = KATHTHEOL_2015.slots.roles.find((slot) => slot.role === "minor");
    if (!minor) throw new Error("no Nebenfach");
    const offered = partOptions(KATHTHEOL_2015, minor, [HF_KATH]).map((part) => part.id);
    expect(offered).toEqual(expect.arrayContaining([NF_REL, NF_ISLAM, "nf-philosophie-po2026"]));
    expect(offered).not.toContain(NF_KATH);
  });
});

describe("Magister Theologiae and Theologische Hauptprüfung", () => {
  it("have the same modules, plans and grade, under two ordinances that name their own office", () => {
    const shape = ({ modules, rules, oddYears }: ProgrammeCatalog) => ({ modules, rules, oddYears });
    expect(shape(bundledCatalog(CHURCH))).toEqual(shape(bundledCatalog(MAGISTER)));
    const sources = (id: ProgrammeId) => JSON.stringify([studyRulesOf(id), procedure(id)]);
    expect(sources(MAGISTER)).not.toContain("Diözese");
    expect(sources(CHURCH)).toContain("Prüfungsausschuss der Diözese");
  });

  it("are complete with all 23 modules, and not without an exam of the Vertiefungsphase", () => {
    for (const id of [MAGISTER, CHURCH]) {
      expect(plan(id)).toHaveLength(23);
      expect(open(id, plan(id))).toEqual([]);
      expect(open(id, withAdditional(plan(id), "MVP 6"))).toEqual([["advanced", "under"]]);
    }
  });

  it("weigh the nineteen exams 70 %, the Magisterarbeit 20 % and the Schlussprüfung 10 %", () => {
    const states = transcript(
      ...graded("MOP ", [2, 2, 2, 2, 2]),
      ...graded("MGP ", [2.3, 2.3, 2.3, 2.3, 2.3, 2.3, 2.3, 2.3]),
      ...graded("MVP ", [1.7, 1.7, 1.7, 1.7, 1.7, 1.7]),
      ["MVP 8", 1.0],
      ["MVP 9", 3.0],
    );
    // (5 · 2,0 + 8 · 2,3 + 6 · 1,7) / 19 = 38,6 / 19 = 2,0315…; 0,7 · 2,0315… + 0,2 · 3,0 + 0,1 · 1,0 = 2,122….
    expect(grade(MAGISTER, states)).toBe(2.1);
  });
});

describe("The Magister's grade in the ordinance's two steps", () => {
  const MOP = [1.3, 2.0, 2.3, 1.7, 2.0];
  const MGP = [1.0, 2.7, 1.3, 2.3, 3.0, 1.7, 2.3, 2.0];
  const MVP = [2.0, 1.7, 3.3, 2.3, 1.0, 3.7];

  it("cuts the mean of the nineteen exams before it weighs it, and the total again", () => {
    const states = transcript(
      ...graded("MOP ", MOP),
      ...graded("MGP ", MGP),
      ...graded("MVP ", MVP),
      ["MVP 8", 1.3],
      ["MVP 9", 1.7],
    );
    // 39,6 / 19 = 2,084… → 2,0; 1,4 + 0,34 + 0,13 = 1,87 → 1,8. Cut only once: 1,929… → 1,9.
    for (const id of [MAGISTER, CHURCH]) expect(grade(id, states)).toBe(1.8);
  });

  it("counts every exam the same, whatever its CP", () => {
    const states = transcript(["MGP 1", 1.0], ["MGP 2", 3.0]);
    // By CP it would be (12 · 1,0 + 15 · 3,0) / 27 = 2,11.
    const [exams] = overallGrade(bundledCatalog(MAGISTER), states, "standard").groups;
    expect(exams).toMatchObject({ mean: 2, ects: 27, weight: 0.7, exams: { graded: 2, total: 19 } });
  });

  it("asks of the open exams what the target needs by their number", () => {
    const first = transcript(...graded("MOP ", [1, 1, 1, 1, 1]));
    // Fixed 0,7 · 5/19 · 1,0 = 0,1842; open 0,7 · 14/19 + 0,3 = 0,8158; (1,9 − 0,1842) / 0,8158 = 2,103…. By CP: 2,08….
    expect(targetOutlook(bundledCatalog(MAGISTER), first, "standard", 1.9)).toEqual({ kind: "needs", average: 2.1 });
    // The mean counts uncut here: 2,084… and not 2,0, so the app never names a mean that misses the target.
    const exams = transcript(...graded("MOP ", MOP), ...graded("MGP ", MGP), ...graded("MVP ", MVP));
    // (1,9 − 0,7 · 2,0842) / 0,3 = 1,470…; with the cut mean it would be 1,666….
    expect(targetOutlook(bundledCatalog(MAGISTER), exams, "standard", 1.9)).toEqual({ kind: "needs", average: 1.4 });
  });

  it("lets an exam recognised without a grade leave the count", () => {
    const states = transcript(...graded("MOP ", [1, 1, 1, 1]), ["MOP 5"]).map((state) =>
      state.code === "MOP 5" ? { ...state, status: "recognised" as const } : state,
    );
    const [exams] = overallGrade(bundledCatalog(MAGISTER), states, "standard").groups;
    expect(exams?.exams).toEqual({ graded: 4, total: 18 });
  });
});

describe("The plan of modules that run every second year", () => {
  const semesterOf = (catalog: ProgrammeCatalog, code: string) =>
    catalog.rules.standard?.modelPlan.find((entry) => entry.kind === "module" && entry.code === code)?.studySemester;

  it("follows the year of the start, and for a start in summer the study year it falls in", () => {
    const at = (start: Parameters<typeof forStudyStart>[1]) =>
      semesterOf(forStudyStart(bundledCatalog(MAGISTER), start), "MGP 5");
    expect(at("WS 2026/27")).toBe(5);
    expect(at("SS 2027")).toBe(5);
    expect(at("WS 2025/26")).toBe(3);
    expect(at("SS 2026")).toBe(3);
    expect(at(null)).toBe(5);
  });

  it("names the modules that run every second year, and keeps both plans at the whole degree", () => {
    const alternating = (id: ProgrammeId) => bundledCatalog(id).modules.filter((m) => m.everySecondYear).length;
    expect(ALL.map(alternating)).toEqual([0, 0, 0, 0, 0, 10, 4, 12, 12]);
  });

  it("moves with the start of a degree made of parts, whichever part has it", () => {
    for (const [programme, parts, code, even, odd] of [
      [HF_KATH, [HF_KATH, NF_ISLAM], "BAHS 1", 3, 5],
      [HF_REL, [HF_REL, NF_KATH], "NFHS 1", 3, 5],
    ] as const) {
      const at = (studyStart: "WS 2026/27" | "WS 2027/28") => catalogOf({ programme, parts, studyStart });
      expect([semesterOf(at("WS 2026/27"), code), semesterOf(at("WS 2027/28"), code)]).toEqual([even, odd]);
      // One degree: what the student stored under it stays.
      expect(at("WS 2026/27").id).toBe(at("WS 2027/28").id);
      expect(catalogIssues(at("WS 2027/28"))).toEqual([]);
    }
  });
});

describe("The ordinances' days and limits", () => {
  const days = (id: ProgrammeId, exam: string) =>
    (["written", "oral"] as const).map((form) => withdrawalDeadline(procedure(id), exam, form));

  it("ends the withdrawal twelve and four working days before a Catholic exam, Saturdays not counted", () => {
    for (const id of CATHOLIC) {
      // Monday 8 February 2027: twelve working days back is Thursday 21 January, four is Tuesday 2 February.
      expect(days(id, "2027-02-08"), id).toEqual(["2027-01-21", "2027-02-02"]);
      // Tuesday 6 April, after Good Friday 26 March and Easter Monday 29 March.
      expect(days(id, "2027-04-06"), id).toEqual(["2027-03-17", "2027-03-31"]);
    }
  });

  it("gives the ZITh's B.A. no day for an oral exam, where its page and the ordinance differ, and its M.A. three", () => {
    expect(days(HF_ISLAM, "2027-02-08")).toEqual(["2027-02-05", null]);
    expect(days(NF_ISLAM, "2027-02-08")).toEqual(["2027-02-05", null]);
    expect(days(MA_IPT, "2027-02-08")).toEqual(["2027-02-05", "2027-02-03"]);
    for (const id of [HF_ISLAM, NF_ISLAM, MA_IPT])
      expect(certificateDeadline(procedure(id), "2027-02-08"), id).toBe("2027-02-09");
    expect(days(HF_REL, "2027-02-08")).toEqual(["2027-02-05", "2027-01-29"]);
  });

  it("asks a Catholic retake already in the next semester, each counted from the exam before", () => {
    const retakes = (id: ProgrammeId) => [1, 2, 3].map((n) => retakeDeadline(procedure(id), "WS 2026/27", n));
    for (const id of CATHOLIC) expect(retakes(id), id).toEqual(["SS 2027", "SS 2027", null]);
    expect(retakes(MA_IPT)).toEqual(["WS 2027/28", null, null]);
    // The M.A. names a day for the first retake only, and still allows the second.
    expect(procedure(MA_IPT)?.retake?.maxAttempts).toBe(3);
  });

  it("reads the standard form of a Grundlagenphase exam, and none where the module announces it", () => {
    const form = (id: ProgrammeId) => (code: string) =>
      examForm(bundledCatalog(id).modules.find((m) => m.code === code)?.assessment ?? "");
    expect(["MGP 1", "MGP 3", "MGP 4", "MVP 1", "MVP 8"].map(form(MAGISTER))).toEqual([
      "oral",
      "written",
      "written",
      "other",
      "oral",
    ]);
    // An oral exam with a small piece beside it stays oral, whose last day to withdraw is the earlier one.
    expect(["REL-RG", "REL-GRUND-1", "REL-RGG", "REL-P"].map(form(HF_REL))).toEqual(["oral", "oral", "other", "other"]);
  });

  it("asks for the Orientierungsstudium by the fourth semester and for the B.A. by the twelfth", () => {
    for (const id of CATHOLIC)
      expect(bundledCatalog(id).rules.standard?.orientation, id).toMatchObject({
        kind: "moduleDeadline",
        deadlineStudySemester: 4,
      });
    expect(CATHOLIC.map((id) => bundledCatalog(id).rules.standard?.maxStudySemesters)).toEqual([12, 12, null, null]);
  });

  it("names the languages each ordinance makes a condition, with the semester they are due", () => {
    const languages = (id: ProgrammeId) =>
      studyRulesOf(id)?.further?.find((rule) => rule.title === "Sprachnachweise")?.wording;
    for (const id of CATHOLIC) expect(languages(id), id).toContain("bis zum Ende des 2. Fachsemesters");
    expect(languages(NF_KATH)).toContain("oder Hebräisch");
    expect(languages(MAGISTER)).toContain("Griechisch und Hebräisch");
    expect(languages(MA_IPT)).toContain("Arabisch auf Niveau B2");
  });

  it("gives a degree made of parts each part's own rules, with the part they are from", () => {
    const degree = catalogOf({ programme: HF_REL, parts: [HF_REL, NF_KATH] });
    const further = studyRulesOf(degree.id)?.further ?? [];
    expect(further.map((rule) => [rule.title, rule.part])).toEqual([
      ["Sprachnachweise", NF_KATH],
      ["Orientierungsstudium", NF_KATH],
      ["Auslandssemester", NF_KATH],
    ]);
  });
});
