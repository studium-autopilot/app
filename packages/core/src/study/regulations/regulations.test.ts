import { describe, expect, it } from "vitest";
import { bundledCatalog, PROGRAMMES } from "../catalog/registry";
import { GENERAL_PARTS } from "./generalParts";
import { PROGRAMME_RULES } from "./programmes";
import { examProcedureOf, studyRulesOf } from "./registry";

describe("regulations", () => {
  it("covers every bundled programme and agrees with each catalog on maxStudySemesters, additionalMaxEcts, and grade decimals", () => {
    expect(PROGRAMME_RULES.map((r) => r.catalogId).sort()).toEqual(PROGRAMMES.map((p) => p.id).sort());
    expect(studyRulesOf("unknown-po2030")).toBeNull();
    for (const rules of PROGRAMME_RULES) {
      const catalog = bundledCatalog(rules.catalogId);
      expect(examProcedureOf(rules.catalogId), rules.catalogId).not.toBeNull();
      expect(rules.grade.decimals, rules.catalogId).toBe(catalog.grades.decimals);
      for (const [track, tr] of Object.entries(catalog.rules)) {
        expect(rules.allExamsBy?.studySemester, `${rules.catalogId} ${track}`).toBe(tr.maxStudySemesters);
        expect(rules.additional.maxEcts, `${rules.catalogId} ${track}`).toBe(tr.additionalMaxEcts);
      }
    }
    expect(GENERAL_PARTS.find((p) => p.id === "bed2015")?.withdrawal).toMatchObject({ writtenWorkingDays: 12, unconfirmed: true });
    expect(examProcedureOf("msc-economics-po2023")?.withdrawal.unconfirmed).toBeUndefined();
  });
});
