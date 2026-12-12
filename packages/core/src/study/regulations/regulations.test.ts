import { describe, expect, it } from "vitest";
import { bundledCatalog, PROGRAMMES } from "../catalog/registry";
import { GENERAL_PARTS } from "./generalParts";
import { PROGRAMME_RULES } from "./programmes/index";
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
        expect(rules.allExamsBy?.studySemester ?? null, `${rules.catalogId} ${track}`).toBe(tr.maxStudySemesters);
        expect(rules.additional?.maxEcts ?? null, `${rules.catalogId} ${track}`).toBe(tr.additionalMaxEcts);
      }
    }
    for (const rules of PROGRAMME_RULES) {
      // Which PO a catalog is, with its source; a deadline after the first semester it applies to.
      expect(rules.po.sources.length, rules.catalogId).toBeGreaterThan(0);
      expect(rules.catalogId.endsWith(rules.po.name.replace(/\D/g, "")), rules.catalogId).toBe(true);
      if (rules.po.from !== null && rules.po.until !== null) expect(rules.po.until.slice(0, 4) >= rules.po.from.slice(3, 7), rules.catalogId).toBe(true);
    }
    expect(GENERAL_PARTS.find((p) => p.id === "bed2015")?.withdrawal).toMatchObject({ writtenWorkingDays: 12, unconfirmed: true });
    expect(examProcedureOf("msc-economics-po2023")?.withdrawal.unconfirmed).toBeUndefined();
  });
});
