/**
 * Degrees with Japanologie, Sinologie, Slavistik, Chinesisch and Russisch: every pair the ordinances allow composes, the days that
 * could harm a student come from each programme's general part, a new student gets the PO of the study start, and a title that
 * prints a handbook's code finds the module of the student's own PO.
 */
import { describe, expect, it } from "vitest";
import { campusDirectory } from "../../campus/directory";
import { catalogOf, partOptions, partSlot } from "../catalog/degree";
import { frameOf } from "../catalog/frames";
import { catalogModuleInText } from "../catalog/lookup";
import { defaultPo, familyOf } from "../catalog/poChoice";
import { searchProgrammes } from "../catalog/programmeSearch";
import { bundledCatalog } from "../catalog/registry";
import { retakeDeadline, withdrawalDeadline } from "../regulations/examDates";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import type { SemesterName } from "../semester/semesterName";
import { catalogIssues } from "./check";

const MAJORS = [
  "hf-japanologie-po2020",
  "hf-sinologie-po2020",
  "hf-sinologie-berufspraktisch-po2020",
  "hf-slavistik-po2012",
  "hf-slavistik-po2026",
];
const MINORS = ["nf-japanologie-po2020", "nf-sinologie-po2020", "nf-slavistik-po2012", "nf-slavistik-po2026"];
const TEACHING = ["bed-chinesisch-po2020", "bed-russisch-po2015", "med-chinesisch-po2020", "med-russisch-po2018"];
const MASTERS = [
  "ma-japanologie-po2020",
  "ma-sinologie-po2020",
  "ma-politik-und-gesellschaft-ostasiens-po2020",
  "ma-koreanistik-po2019",
  "ma-slavistik-po2023",
];

/** The parts a student can put beside this one, as the picker offers them. */
function partners(id: string): string[] {
  const part = bundledCatalog(id).part;
  const frame = part && frameOf(part.frame);
  const slot = frame && partSlot(frame);
  if (!frame || !slot) throw new Error(`${id} is no part`);
  return partOptions(frame, slot, [id]).map((p) => p.id);
}
const compose = (...parts: string[]) => catalogOf({ programme: parts[0] as string, parts });
const procedure = (id: string) => {
  const found = examProcedureOf(id);
  if (!found) throw new Error(`${id} has no general part`);
  return found;
};

describe("a degree with one of these parts", () => {
  it.each([...MAJORS, ...TEACHING])("composes beside every partner its ordinance allows: %s", (id) => {
    const others = partners(id);
    expect(others.length).toBeGreaterThan(5);
    for (const other of others) expect(catalogIssues(compose(id, other)), `${id} + ${other}`).toEqual([]);
  });

  it.each(MINORS)("composes as the Nebenfach of Hauptfächer of every frame that offers it: %s", (id) => {
    for (const major of ["hf-ethnologie-po2020", "hf-geschichtswissenschaft-po2024", ...MAJORS])
      if (partners(major).includes(id)) expect(catalogIssues(compose(major, id)), `${major} + ${id}`).toEqual([]);
      else expect(bundledCatalog(major).part?.subject).toBe(bundledCatalog(id).part?.subject);
  });

  it("never offers a subject beside itself: Sinologie in either form, either PO of Slavistik", () => {
    expect(partners("hf-sinologie-berufspraktisch-po2020")).not.toContain("nf-sinologie-po2020");
    expect(partners("hf-slavistik-po2026").filter((id) => id.includes("slavistik"))).toEqual([]);
    expect(partners("bed-russisch-po2015")).not.toContain("bed-russisch-po2015");
  });

  it("is 240 CP over eight semesters for the two four-year Hauptfächer and 180 over six for the others", () => {
    for (const id of MAJORS) {
      const rules = compose(id, "nf-bwl-po2023").rules.standard;
      const four = id === "hf-japanologie-po2020" || id === "hf-sinologie-berufspraktisch-po2020";
      expect([rules?.totalEcts, rules?.regularStudySemesters], id).toEqual(four ? [240, 8] : [180, 6]);
    }
  });
});

describe("the days and attempts", () => {
  const days = (id: string, exam: string) =>
    (["written", "oral"] as const).map((form) => withdrawalDeadline(procedure(id), exam, form));
  const department = [
    "hf-japanologie-po2020",
    "hf-sinologie-po2020",
    "hf-sinologie-berufspraktisch-po2020",
    ...MASTERS.slice(0, 4),
  ];

  it("to withdraw: one working day before a written exam, three before an oral one, over a weekend and Easter", () => {
    for (const id of [...department, "hf-slavistik-po2012"]) {
      // Monday 8 February 2027, and Tuesday 30 March 2027 after Good Friday and Easter Monday.
      expect(days(id, "2027-02-08"), id).toEqual(["2027-02-05", "2027-02-03"]);
      expect(days(id, "2027-03-30"), id).toEqual(["2027-03-25", "2027-03-23"]);
    }
  });

  it("to withdraw: six before an oral one under the Rahmenordnungen of 2021, none shown for teaching", () => {
    for (const id of ["hf-slavistik-po2026", "ma-slavistik-po2023"])
      expect(days(id, "2027-02-08"), id).toEqual(["2027-02-05", "2027-01-29"]);
    for (const id of ["bed-chinesisch-po2020", "bed-russisch-po2015"])
      expect(days(id, "2027-02-08"), id).toEqual([null, null]);
  });

  it("to repeat: twice, each within two semesters of the failed attempt", () => {
    for (const id of department) {
      expect(procedure(id).retake.maxAttempts, id).toBe(3);
      expect(
        [1, 2, 3].map((n) => retakeDeadline(procedure(id), "WS 2026/27", n)),
        id,
      ).toEqual(["WS 2027/28", "WS 2027/28", null]);
    }
  });

  it("to pass: 4,0 at most, averages cut after two decimals", () => {
    for (const id of department)
      expect(procedure(id).passing, id).toMatchObject({ passedUpTo: 4, averageDecimals: 2, averageCut: true });
  });

  it("end no programme after a last semester but the teaching parts, and name no day for choosing a track", () => {
    for (const id of [...MAJORS, ...MINORS, ...MASTERS]) {
      expect(studyRulesOf(id)?.allExamsBy ?? null, id).toBeNull();
      expect(studyRulesOf(id)?.trackChoice, id).toBeNull();
    }
    for (const id of TEACHING) {
      const last = id.startsWith("bed") ? 12 : 8;
      expect(studyRulesOf(id)?.allExamsBy?.studySemester, id).toBe(last);
      for (const rules of Object.values(bundledCatalog(id).rules)) expect(rules.maxStudySemesters, id).toBe(last);
    }
  });
});

describe("the PO of the study start", () => {
  it("gives Slavistik 2026 from WS 2026/27 and keeps 2012 until 30 September 2032", () => {
    const start = (id: string, semester: SemesterName) => {
      const family = familyOf(id);
      return family && defaultPo(family, semester, "2027-01-02");
    };
    for (const part of ["hf", "nf"]) {
      expect(start(`${part}-slavistik-po2026`, "WS 2026/27")).toBe(`${part}-slavistik-po2026`);
      expect(start(`${part}-slavistik-po2026`, "SS 2026")).toBe(`${part}-slavistik-po2012`);
      expect(studyRulesOf(`${part}-slavistik-po2012`)?.po.until).toBe("2032-09-30");
    }
  });
});

describe("finding a module by its printed code", () => {
  const found = (major: string, minor: string, title: string) =>
    catalogModuleInText(compose(major, minor), title)?.code ?? null;

  it("reads SLA_BA_01, 04 and 11 as the module of the student's own PO", () => {
    expect(found("hf-slavistik-po2026", "nf-bwl-po2023", "SLA_BA_01 Grundlagen")).toBe("SLA26-SLA_BA_01");
    expect(found("hf-slavistik-po2012", "nf-bwl-po2023", "SLA_BA_01 Grundlagen")).toBe("SLA_BA_01");
    expect(found("hf-slavistik-po2012", "nf-bwl-po2023", "SLA_BA_11 Kolloquium")).toBe("SLA_BA_11");
    expect(found("hf-slavistik-po2026", "nf-bwl-po2023", "Zweitsprache (SLA_BA_07_a)")).toBe("SLA_BA_07_a");
  });

  it("reads SIN-BA3-9 as the Hauptfach's 6 CP or the B.Ed.'s 3 CP", () => {
    const title = "SIN-BA3-9 Interkulturelle Kompetenz";
    expect(found("hf-sinologie-po2020", "nf-bwl-po2023", title)).toBe("SIN-BA3-9");
    expect(found("bed-chinesisch-po2020", "bed-russisch-po2015", title)).toBe("SINBE-SIN-BA3-9");
    expect(found("hf-japanologie-po2020", "nf-sinologie-po2020", "JP-BA-05 Seminar")).toBe("JP-BA-05");
  });
});

describe("finding the programme and its offices", () => {
  it("finds the programmes by their everyday names", () => {
    const names = (query: string) => searchProgrammes(query, 50).hits.flatMap((hit) => (hit.inApp ? [hit.name] : []));
    expect(names("pgo")).toContain("M.A. Politik und Gesellschaft Ostasiens");
    for (const query of ["Japanologie", "Sinologie", "Slavistik", "Russisch", "Chinesisch"])
      expect(names(query).length, query).toBeGreaterThan(1);
  });

  it("shows each Sinologie student the adviser and the exam office's desk of the own degree only", () => {
    const shown = (id: string) =>
      campusDirectory(id)
        .contacts.filter((c) => c.department === "sinologie" && /berat|pruefungsamt/.test(c.id))
        .flatMap((c) => (c.people ?? []).map((p) => p.name.replace(/,.*/, "").split(" ").at(-1)));
    for (const id of ["hf-sinologie-po2020", "nf-sinologie-po2020", "ma-sinologie-po2020"])
      expect(shown(id), id).toEqual(["Theobald", "Yi", "Wiele"]);
    expect(shown("bed-chinesisch-po2020")).toEqual(["Schick", "Höbel"]);
    expect(shown("ma-politik-und-gesellschaft-ostasiens-po2020")).toEqual(["Braig", "Nguyen"]);
  });
});
