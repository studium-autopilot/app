/**
 * The Institut für Erziehungswissenschaft's masters with invented students: a complete plan passes, a typical mistake fails, a
 * small transcript gives the Gesamtnote worked out by hand, full and part time, under each PO; and the rules its older general
 * parts and Schulforschung's two sources give for withdrawing.
 */
import { describe, expect, it } from "vitest";
import kpg17Json from "../../../data/catalogs/ma-bildung-und-erziehung-kultur-politik-gesellschaft-po2017.json";
import kpg25Json from "../../../data/catalogs/ma-bildung-und-erziehung-kultur-politik-gesellschaft-po2025.json";
import eb12Json from "../../../data/catalogs/ma-erwachsenenbildung-weiterbildung-po2012.json";
import eb25Json from "../../../data/catalogs/ma-erwachsenenbildung-weiterbildung-po2025.json";
import f22Json from "../../../data/catalogs/ma-forschung-und-entwicklung-sozialpaedagogik-soziale-arbeit-po2022.json";
import f25Json from "../../../data/catalogs/ma-forschung-und-entwicklung-sozialpaedagogik-soziale-arbeit-po2025.json";
import f25tJson from "../../../data/catalogs/ma-forschung-und-entwicklung-sozialpaedagogik-soziale-arbeit-teilzeit-po2025.json";
import s12Json from "../../../data/catalogs/ma-schulforschung-und-schulentwicklung-po2012.json";
import s25Json from "../../../data/catalogs/ma-schulforschung-und-schulentwicklung-po2025.json";
import s12tJson from "../../../data/catalogs/ma-schulforschung-und-schulentwicklung-teilzeit-po2012.json";
import s25tJson from "../../../data/catalogs/ma-schulforschung-und-schulentwicklung-teilzeit-po2025.json";
import { defaultPo, familyOf, poChoices } from "../catalog/poChoice";
import { withdrawalDeadline } from "../regulations/examDates";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { allPlanned, asAdditional, failing, passed, startsInTerm } from "./educationTestPlans";
import { overallGrade } from "./grade";
import type { ProgrammeCatalog } from "./types";

const [kpg17, kpg25, eb12, eb25, f22, f25, f25t, s12, s25, s12t, s25t] = [
  kpg17Json,
  kpg25Json,
  eb12Json,
  eb25Json,
  f22Json,
  f25Json,
  f25tJson,
  s12Json,
  s25Json,
  s12tJson,
  s25tJson,
].map((json) => json as unknown as ProgrammeCatalog) as [
  ProgrammeCatalog,
  ProgrammeCatalog,
  ProgrammeCatalog,
  ProgrammeCatalog,
  ProgrammeCatalog,
  ProgrammeCatalog,
  ProgrammeCatalog,
  ProgrammeCatalog,
  ProgrammeCatalog,
  ProgrammeCatalog,
  ProgrammeCatalog,
];
const TODAY = "2027-01-02";

describe("every plan of the Institute's masters", () => {
  it("starts no module in a term it isn't offered in", () => {
    for (const catalog of [kpg17, kpg25, eb12, eb25, f22, f25, f25t, s12, s25, s12t, s25t])
      expect(startsInTerm(catalog), catalog.id).toEqual([]);
  });
});

describe("M.A. Bildung und Erziehung", () => {
  it("passes with every module, and misses the Wahlbereich with one as a Zusatzleistung", () => {
    for (const [catalog, elective] of [
      [kpg25, "KPG-7"],
      [kpg17, "KPG17-7"],
    ] as const) {
      expect(failing(catalog, allPlanned(catalog)), catalog.id).toEqual([]);
      expect(failing(catalog, asAdditional(allPlanned(catalog), elective)), catalog.id).toEqual([
        ["electives", "under"],
      ]);
    }
  });

  it("weights thesis 40 %, modules 1 to 4 40 % and the Studienprojekt 20 %", () => {
    const transcript = (prefix: string) => [
      passed(`${prefix}-1`, 1.3),
      passed(`${prefix}-2`, 1.7),
      passed(`${prefix}-3`, 2.0),
      passed(`${prefix}-4`, 2.3),
      passed(`${prefix}-5`, 1.7),
      passed(`${prefix}-6`),
      passed(`${prefix}-8`, 1.3),
    ];
    // 0,4 · 1,3 + 0,4 · (1,3 + 1,7 + 2,0 + 2,3) / 4 + 0,2 · 1,7 = 0,52 + 0,73 + 0,34 = 1,59.
    expect(overallGrade(kpg25, transcript("KPG"), "standard").grade).toBe(1.59);
    expect(overallGrade(kpg17, transcript("KPG17"), "standard").grade).toBe(1.59);
  });

  it("withdraws 8 working days ahead under the PO 2017, 1 or 6 under the PO 2025", () => {
    const [old, now] = [examProcedureOf(kpg17.id), examProcedureOf(kpg25.id)];
    // Thursday 11.02.2027.
    expect(old && withdrawalDeadline(old, "2027-02-11", "written")).toBe("2027-02-01");
    expect(old && withdrawalDeadline(old, "2027-02-11", "oral")).toBe("2027-02-01");
    expect(now && withdrawalDeadline(now, "2027-02-11", "written")).toBe("2027-02-10");
    expect(now && withdrawalDeadline(now, "2027-02-11", "oral")).toBe("2027-02-03");
  });
});

describe("M.A. Erwachsenenbildung/Weiterbildung", () => {
  it("passes with every module, and misses the Studienprojekt as a Zusatzleistung", () => {
    expect(failing(eb25, allPlanned(eb25))).toEqual([]);
    expect(failing(eb12, allPlanned(eb12))).toEqual([]);
    expect(failing(eb25, asAdditional(allPlanned(eb25), "EBWB-7"))).toEqual([["project", "under"]]);
    expect(failing(eb12, asAdditional(allPlanned(eb12), "EBWB12-6"))).toEqual([["project", "under"]]);
  });

  it("weights thesis 30 %, Studienprojekt 20 % and the other graded modules 50 % by their CP", () => {
    // 0,3 · 1,3 + 0,2 · 1,0 + 0,5 · (12 · 1,7 + 9 · 2,3) / 21 = 0,39 + 0,2 + 0,97857 = 1,5685, cut to 1,56.
    const po25 = [
      passed("EBWB-1", 1.7),
      passed("EBWB-5", 2.3),
      passed("EBWB-8"),
      passed("EBWB-7", 1.0),
      passed("EBWB-10", 1.3),
    ];
    expect(overallGrade(eb25, po25, "standard").grade).toBe(1.56);
    // 0,39 + 0,2 + 0,5 · (9 · 1,7 + 12 · 2,3) / 21 = 0,59 + 1,02142 = 1,6114, cut to 1,61.
    const po12 = [passed("EBWB12-1", 1.7), passed("EBWB12-3", 2.3), passed("EBWB12-6", 1.0), passed("EBWB12-10", 1.3)];
    expect(overallGrade(eb12, po12, "standard").grade).toBe(1.61);
  });

  it("withdraws 7 working days ahead under the PO 2012, whose clause on other programmes' exams the rule names", () => {
    const at2012 = examProcedureOf(eb12.id);
    expect(at2012 && withdrawalDeadline(at2012, "2027-02-11", "written")).toBe("2027-02-02");
    expect(at2012?.withdrawal.wording).toContain("für Prüfungen aus anderen Studiengängen gelten deren Fristen");
  });
});

describe("M.A. Forschung und Entwicklung in der Sozialpädagogik/Sozialen Arbeit", () => {
  it("takes the Wahlmodul without the staatliche Anerkennung, and 9.1 and 9.2 instead with it, full and part time", () => {
    for (const catalog of [f25, f25t]) {
      expect(failing(catalog, allPlanned(catalog, "FESA-9.1", "FESA-9.2")), catalog.id).toEqual([]);
      expect(failing(catalog, allPlanned(catalog, "FESA-8"), "recognition"), catalog.id).toEqual([]);
      const plan = asAdditional(allPlanned(catalog, "FESA-8"), "FESA-9.2");
      expect(failing(catalog, plan, "recognition"), catalog.id).toEqual([["recognition", "under"]]);
    }
    expect(failing(f22, allPlanned(f22, "FESA22-9.1", "FESA22-9.2"))).toEqual([]);
    expect(failing(f22, allPlanned(f22, "FESA22-8.1", "FESA22-8.2"), "recognition")).toEqual([]);
  });

  it("leaves the graded Anerkennung out of the Gesamtnote and keeps one decimal, cut", () => {
    const transcript = [
      passed("FESA-1", 2.0),
      passed("FESA-5.1", 1.3),
      passed("FESA-6", 1.3),
      passed("FESA-9.1", 4.0),
      passed("FESA-10", 1.7),
    ];
    // 0,3 · 1,7 + 0,2 · 1,3 + 0,5 · (9 · 2,0 + 6 · 1,3) / 15 = 0,51 + 0,26 + 0,86 = 1,63, cut to 1,6.
    expect(overallGrade(f25, transcript, "recognition").grade).toBe(1.6);
    expect(overallGrade(f25t, transcript, "recognition").grade).toBe(1.6);
    // PO 2022, whose Methoden have 9 CP: 0,51 + 0,26 + 0,5 · (9 · 2,0 + 9 · 1,3) / 18 = 1,595, cut to 1,5.
    const po22 = transcript.map((state) => ({ ...state, code: state.code.replace("FESA-", "FESA22-") }));
    expect(overallGrade(f22, po22, "recognition").grade).toBe(1.5);
  });

  it("gives part-time students 20 semesters, full-time ones 10", () => {
    expect(studyRulesOf(f25.id)?.allExamsBy?.studySemester).toBe(10);
    expect(studyRulesOf(f25t.id)?.allExamsBy?.studySemester).toBe(20);
    expect(f25t.rules.standard?.maxStudySemesters).toBe(20);
    expect(f25t.rules.standard?.regularStudySemesters).toBe(8);
  });
});

describe("M.A. Schulforschung und Schulentwicklung", () => {
  const plan = (catalog: ProgrammeCatalog) => allPlanned(catalog, "SFSE-5b", "SFSE-6b");

  it("names the Erasmus deadline a year ahead of the stay its handbook names, in the 3rd semester or the 3rd year part time", () => {
    for (const [catalog, apply, stay] of [
      [s25, 1, 3],
      [s12, 1, 3],
      [s25t, 3, 5],
      [s12t, 3, 5],
    ] as const) {
      expect(studyRulesOf(catalog.id)?.abroadApplication?.studySemester, catalog.id).toBe(apply);
      for (const rules of Object.values(catalog.rules))
        expect(rules?.milestones, catalog.id).toEqual([{ kind: "studyAbroad", studySemester: stay }]);
    }
  });

  it("takes one level of Forschungsmethoden and one Praktikum, full and part time", () => {
    for (const catalog of [s25, s25t]) {
      expect(failing(catalog, plan(catalog)), catalog.id).toEqual([]);
      expect(failing(catalog, allPlanned(catalog, "SFSE-6b")), catalog.id).toEqual([["methods", "over"]]);
      expect(failing(catalog, allPlanned(catalog, "SFSE-5b", "SFSE-6a", "SFSE-6b")), catalog.id).toEqual([
        ["practice", "under"],
      ]);
    }
    for (const catalog of [s12, s12t]) {
      expect(failing(catalog, allPlanned(catalog, "SFSE12-5a", "SFSE12-6b"), "development"), catalog.id).toEqual([]);
      expect(failing(catalog, allPlanned(catalog, "SFSE12-5a", "SFSE12-6a"), "research"), catalog.id).toEqual([]);
    }
  });

  it("weights thesis 30 %, Praktikum 15 % and the other graded modules 55 %", () => {
    const transcript = [
      passed("SFSE-1", 1.7),
      passed("SFSE-5a", 2.3),
      passed("SFSE-6b", 2.0),
      passed("SFSE-7"),
      passed("SFSE-10", 1.3),
    ];
    // 0,3 · 1,3 + 0,15 · 2,0 + 0,55 · (9 · 1,7 + 12 · 2,3) / 21 = 0,39 + 0,3 + 1,12357 = 1,8135, cut to 1,81.
    expect(overallGrade(s25, transcript, "standard").grade).toBe(1.81);
  });

  it("gives the other modules 70 % with the ungraded Entwicklungspraktikum of the PO 2012", () => {
    const rest = [passed("SFSE12-1", 1.7), passed("SFSE12-5a", 2.3), passed("SFSE12-10", 1.3)];
    // 0,3 · 1,3 + 0,7 · (9 · 1,7 + 12 · 2,3) / 21 = 0,39 + 1,43 = 1,82.
    expect(overallGrade(s12, [...rest, passed("SFSE12-6a")], "development").grade).toBe(1.82);
    expect(overallGrade(s12t, [...rest, passed("SFSE12-6b", 2.0)], "research").grade).toBe(1.81);
  });

  it("dates no withdrawal under the PO 2025, whose ordinance and page name different days, and says both", () => {
    const procedure = examProcedureOf(s25.id);
    expect(procedure && withdrawalDeadline(procedure, "2027-02-11", "written")).toBeNull();
    expect(procedure && withdrawalDeadline(procedure, "2027-02-11", "oral")).toBeNull();
    expect(procedure?.withdrawal).toMatchObject({ unconfirmed: true });
    expect(procedure?.withdrawal.wording).toMatch(/1 Werktag .* 6 vor mündlichen .* 7 Werktage/);
  });
});

describe("the Institute's masters by study start", () => {
  const family = (id: string) => {
    const found = familyOf(id);
    if (!found) throw new Error(id);
    return found;
  };

  it("keeps students from before WS 2025/26 under their PO, and puts later ones under the PO 2025", () => {
    for (const [old, now] of [
      [kpg17, kpg25],
      [eb12, eb25],
      [f22, f25],
    ] as const) {
      expect(defaultPo(family(now.id), "SS 2025", TODAY)).toBe(old.id);
      expect(poChoices(family(now.id), "SS 2025", TODAY).map((one) => one.id)).toEqual([now.id, old.id]);
      expect(poChoices(family(now.id), "WS 2025/26", TODAY).map((one) => one.id)).toEqual([now.id]);
    }
  });

  it("puts Schulforschung's earlier students under the PO 2025 too, and offers the PO 2012 to those who asked to stay", () => {
    for (const [old, now] of [
      [s12, s25],
      [s12t, s25t],
    ] as const) {
      expect(defaultPo(family(now.id), "WS 2023/24", TODAY)).toBe(now.id);
      expect(poChoices(family(now.id), "WS 2023/24", TODAY).map((one) => one.id)).toEqual([now.id, old.id]);
      expect(studyRulesOf(old.id)?.po.onRequestBy).toBe("2026-03-31");
    }
  });
});
