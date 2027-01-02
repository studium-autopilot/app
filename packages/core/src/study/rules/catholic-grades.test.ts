/**
 * The total grades of the Katholisch-Theologische Fakultät's B.A., Magister and Theologische Hauptprüfung from invented transcripts,
 * each worked out by hand from the ordinance: every exam counts the same, its mean is cut before it is weighed, and the B.A. leaves
 * one step open.
 */
import { describe, expect, it } from "vitest";
import { catalogOf } from "../catalog/degree";
import { bundledCatalog, type ProgrammeId } from "../catalog/registry";
import { catalogIssues } from "./check";
import { transcript } from "./completePlans";
import { overallGrade } from "./grade";
import { targetOutlook } from "./targetOutlook";

const HF_REL = "hf-religionswissenschaft-po2023";
const NF_REL = "nf-religionswissenschaft-po2023";
const HF_KATH = "hf-katholische-theologie-po2015";
const NF_KATH = "nf-katholische-theologie-po2015";
const MAGISTER = "magister-theologiae-po2015";
const CHURCH = "theologische-hauptpruefung-po2015";

const grade = (id: ProgrammeId, states: ReturnType<typeof transcript>) =>
  overallGrade(bundledCatalog(id), states, "standard").grade;
/** Grades for codes that share a prefix, by their number. */
const graded = (prefix: string, grades: readonly number[], from = 1) =>
  grades.map((value, i) => [`${prefix}${i + from}`, value] as const);

describe("The B.A. Katholische Theologie's grade", () => {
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

  it("counts the exams still to come by the places of each block, whatever fills them", () => {
    const first = transcript(...graded("NFOS ", [1, 1]), ...graded("NFHS ", [1, 1, 1]));
    const exams = (...more: ReturnType<typeof transcript>) =>
      overallGrade(bundledCatalog(NF_KATH), [...first, ...more], "standard").groups[0]?.exams;
    const needs = (...more: ReturnType<typeof transcript>) =>
      targetOutlook(bundledCatalog(NF_KATH), [...first, ...more], "standard", 1.2);
    const planned = { code: "NFHS 5.2", status: "planned" as const };
    // NFHS 4 and one elective; the Auslandsstudium has no exam.
    expect([exams(), exams(planned)]).toEqual([
      { graded: 5, total: 7 },
      { graded: 5, total: 6 },
    ]);
    // The elective's one place is taken by NFHS 5.1: NFHS 4 alone is open, (1,2 · 7 − 6) / 1 = 2,4.
    const elective = transcript(["NFHS 5.1", 1]);
    expect(exams(...elective, planned)).toEqual({ graded: 6, total: 7 });
    expect(needs(...elective, planned)).toEqual({ kind: "needs", average: 2.4 });
    // Both only planned: the exam counts as still to come. Six at 1,3, so (1,4 · 7 − 7,8) / 1 = 2,0.
    const six = transcript(...graded("NFOS ", [1.3, 1.3]), ...graded("NFHS ", [1.3, 1.3, 1.3, 1.3]));
    const two = [...six, { code: "NFHS 5.1", status: "planned" as const }, planned];
    expect(targetOutlook(bundledCatalog(NF_KATH), two, "standard", 1.4)).toEqual({ kind: "needs", average: 2 });
    // Both passed share the place: 5,5 exams at 1,0, so (1,2 · 6,5 − 5,5) / 1 = 2,3.
    const both = transcript(["NFHS 5.1", 1], ["NFHS 5.2"]);
    expect(exams(...both)).toEqual({ graded: 5.5, total: 6.5 });
    expect(needs(...both)).toEqual({ kind: "needs", average: 2.3 });
    expect(grade(NF_KATH, [...first, ...both, ...transcript(["NFHS 4", 2.3])])).toBe(1.2);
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
    // Beside a Nebenfach in Punkten there is no Gesamtnote, and the Fachnote itself is marked.
    const mixed = catalogOf({ programme: HF_KATH, parts: [HF_KATH, "nf-rechtswissenschaft-po2020"] });
    const { grade: none, parts } = overallGrade(mixed, transcript(["BAOS 1", 2.0]), "standard+civil");
    expect([none, parts?.map((part) => part.unconfirmed)]).toEqual([null, [true, undefined, undefined]]);
  });
});

describe("The Magister's grade in the ordinance's two steps", () => {
  const MOP = [1.3, 2.0, 2.3, 1.7, 2.0];
  const MGP = [1.0, 2.7, 1.3, 2.3, 3.0, 1.7, 2.3, 2.0];
  const MVP = [2.0, 1.7, 3.3, 2.3, 1.0, 3.7];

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
