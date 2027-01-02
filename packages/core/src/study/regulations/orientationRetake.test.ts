import { describe, expect, it } from "vitest";
import { bundledCatalog, PROGRAMMES } from "../catalog/registry";
import { orientationKind } from "../rules/track";
import { attemptsExhausted } from "../view/resitDue";
import { moduleProcedureOf } from "./partRules";
import { examProcedureOf, studyRulesOf } from "./registry";

const retakeOf = (id: string, code: string) => moduleProcedureOf(bundledCatalog(id), code)?.retake;
const orientationOf = (id: string) =>
  Object.values(bundledCatalog(id).rules).flatMap((rules) => rules.orientation ?? []);

/** "Einmal im darauf folgenden Semester" (the AT's § 9 S. 2), each with one of its exams and one of another module. */
const ONCE_NEXT_SEMESTER = [
  ["hf-ethnologie-po2020", "ETH-METH-1", "ETH-METH-2"],
  ["nf-ethnologie-po2020", "ETH-LES-1", "ETH-METH-1"],
  ["hf-koreanistik-po2019", "KOR-BA-08", "KOR-BA-01"],
  ["nf-koreanistik-po2019", "KOR-BA-14", "KOR-BA-13"],
  ["bsc-biochemie-po2014", "BC-2", "BC-3"],
  ["bsc-chemie-po2014", "CHE-AL", "CHE-AC1"],
  ["bsc-physik-po2013", "MP2", "MP3"],
  ["hf-politikwissenschaft-po2018", "POL-M3", "POL-M6"],
  ["nf-politikwissenschaft-po2018", "POL-M3", "POL-M6"],
  ["hf-politikwissenschaft-po2019", "APOL-M1", "POL-M6"],
  ["nf-politikwissenschaft-po2019", "POL-M2", "POL-M6"],
  ["hf-allgemeine-rhetorik-po2019", "ARHT-RHT_BA-2", "ARHT-RHT_BA-7"],
  ["nf-allgemeine-rhetorik-po2019", "ARHT-RHT_BA-13", "ARHT-RHT_BA-15"],
] as const;

/** General parts whose § 9 or its like gives the Orientierungsprüfung the same retakes as every other exam. */
const SAME_AS_OTHERS = ["at-cl-ba-2014", "at-mew-ba-2019", "ekw-ba2018"];
/** StudPrO § 3 (1): a failed part once, only in the next study semester. The catalog dates it (`repeatWithinSemesters`). */
const IN_THE_CATALOG = "jura-studpro2019";
const isFramework = (procedure: string) => /^[bk]rpo2021/.test(procedure);

describe("the Orientierungsprüfung's own retakes", () => {
  it.each(ONCE_NEXT_SEMESTER)("%s: %s once, in the next semester; %s twice as every other exam", (id, exam, other) => {
    const catalog = bundledCatalog(id);
    expect(catalog.modules.map((m) => m.code)).toEqual(expect.arrayContaining([exam, other]));
    expect(retakeOf(id, exam)).toMatchObject({ maxAttempts: 2, withinSemesters: [1] });
    expect(retakeOf(id, other)).toBe(examProcedureOf(id)?.retake);
    expect(attemptsExhausted(catalog, exam, { code: exam, status: "failed", attempt: 2 })).toBe(true);
    expect(attemptsExhausted(catalog, other, { code: other, status: "failed", attempt: 2 })).toBe(false);
  });

  it("is one under the AT B.A. Neuphilologie 2017 too, by the semester after next (§ 9 S. 2 names none, § 27 Abs. 2 does)", () => {
    for (const [id, exam] of [
      ["hf-allgemeine-sprachwissenschaft-po2013", "ASW-BA-03"],
      ["nf-allgemeine-sprachwissenschaft-po2013", "ASW-BA-01"],
      ["hf-anglistik-amerikanistik-po2016", "EAS_BA_01"],
      ["nf-anglistik-amerikanistik-po2016", "AAK-EAS_BA_04"],
    ] as const)
      expect(retakeOf(id, exam), id).toMatchObject({ maxAttempts: 2, withinSemesters: [2] });
  });

  it("is one for all four Grundmodule of Geschichtswissenschaft 2012, which are the Zwischenprüfung as well (AT § 13 S. 2)", () => {
    for (const id of ["hf-geschichtswissenschaft-po2012", "nf-geschichtswissenschaft-po2012"])
      for (const n of [1, 2, 3, 4]) {
        const retake = retakeOf(id, `Gesch_BA_GM_${n}`);
        expect(retake, id).toMatchObject({ maxAttempts: 2, withinSemesters: [] });
        expect(retake?.wording, id).toContain("im Semester nach der Prüfung, die übrigen spätestens im 2. Semester");
      }
  });

  it("keeps three attempts and says what is open where the ordinance names no number for the module", () => {
    for (const [id, exam, wording] of [
      ["hf-germanistik-po2012", "GERHF-GER-BA-02", "Zwei der drei Module"],
      ["nf-germanistik-po2012", "GERNF-GER-BA-03", "Zwei der drei Module"],
      ["hf-soziologie-po2018", "SOZ18-So-B1", "Nur die Klausur zur Einführung in die Soziologie"],
      ["nf-soziologie-po2018", "SOZ18-So-B1", "Nur die Klausur zur Einführung in die Soziologie"],
      ["ba-erziehungswissenschaft-po2018", "EWSA-1", "sagt die Ordnung seit der Änderung von 2018 nicht mehr"],
    ] as const) {
      expect(retakeOf(id, exam)?.maxAttempts, id).toBe(3);
      expect(retakeOf(id, exam)?.wording, id).toContain(wording);
    }
  });

  it("holds for the modules the catalog counts for the Orientierungsprüfung, with the general part's other values", () => {
    for (const { id } of PROGRAMMES) {
      const own = studyRulesOf(id)?.orientationRetake;
      if (!own) continue;
      const general = examProcedureOf(id)?.retake;
      expect([own.graceWeeks, own.passedRepeatable], id).toEqual([general?.graceWeeks, general?.passedRepeatable]);
      // The catalog of Physik 2013 has no rule for it: one of two and one of two others, which ECTS from one list can't say.
      if (id === "bsc-physik-po2013") continue;
      expect(orientationOf(id).length, id).toBeGreaterThan(0);
      for (const rule of orientationOf(id)) expect([...own.modules].sort(), id).toEqual([...rule.modules].sort());
    }
  });

  it("is looked up for every Orientierungsprüfung under a general part from before the Rahmenordnungen", () => {
    const missing = PROGRAMMES.filter(({ id }) => {
      const rules = studyRulesOf(id);
      if (!rules || rules.orientationRetake) return false;
      if (isFramework(rules.procedure) || SAME_AS_OTHERS.includes(rules.procedure)) return false;
      if (rules.procedure === IN_THE_CATALOG) return false;
      return orientationOf(id).some((rule) => orientationKind(rule) === "orientationExam");
    }).map(({ id }) => id);
    expect(missing).toEqual([]);
  });
});
