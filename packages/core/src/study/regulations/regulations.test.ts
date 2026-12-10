import { describe, expect, it } from "vitest";
import { bundledCatalog, PROGRAMMES } from "../catalog/registry";
import { GENERAL_PARTS } from "./generalParts";
import { PROGRAMME_RULES } from "./programmes";
import { examProcedureOf, studyRulesOf } from "./registry";
import type { Sourced, StudyRules } from "./types";

/** Every rule of a programme or a general part that carries sources, with where it sits. */
function sourcedOf(value: unknown, path: string): [string, Sourced][] {
  if (value === null || typeof value !== "object") return [];
  const own = "sources" in value ? [[path, value as Sourced] as [string, Sourced]] : [];
  return [...own, ...Object.entries(value).flatMap(([key, inner]) => (key === "sources" ? [] : sourcedOf(inner, `${path}.${key}`)))];
}

describe("regulations", () => {
  it("has the rules of every bundled programme and its general part, nothing else", () => {
    expect(PROGRAMME_RULES.map((rules) => rules.catalogId).sort()).toEqual(PROGRAMMES.map((p) => p.id).sort());
    for (const { id } of PROGRAMMES) expect(examProcedureOf(id), id).not.toBeNull();
    expect(studyRulesOf("unknown-po2030")).toBeNull();
    expect(examProcedureOf("unknown-po2030")).toBeNull();
    expect(new Set(GENERAL_PARTS.map((p) => p.id)).size).toBe(GENERAL_PARTS.length);
  });

  it("agrees with each catalog: last study semester, Zusatzleistungen, the grade's decimals, the track choice", () => {
    for (const rules of PROGRAMME_RULES) {
      const catalog = bundledCatalog(rules.catalogId);
      for (const [track, trackRules] of Object.entries(catalog.rules)) {
        expect(rules.allExamsBy?.studySemester, `${rules.catalogId} ${track}`).toBe(trackRules.maxStudySemesters);
        expect(rules.additional.maxEcts, `${rules.catalogId} ${track}`).toBe(trackRules.additionalMaxEcts);
      }
      expect(rules.grade.decimals, rules.catalogId).toBe(catalog.grades.decimals);
      if (rules.trackChoice) expect(catalog.tracks.length, rules.catalogId).toBeGreaterThan(1);
      if (catalog.trackChoiceStudySemester !== undefined) expect(rules.trackChoice?.studySemester).toBe(catalog.trackChoiceStudySemester);
    }
  });

  it("names a source for every rule: an ordinance with its paragraph and page, anything else by its document", () => {
    const all = [...PROGRAMME_RULES.flatMap((rules) => sourcedOf(rules, rules.catalogId)), ...GENERAL_PARTS.flatMap((part) => sourcedOf(part, part.id))];
    expect(all.length).toBeGreaterThan(100);
    for (const [path, rule] of all) {
      expect(rule.sources.length, path).toBeGreaterThan(0);
      for (const source of rule.sources) {
        expect(source.doc, path).not.toBe("");
        if (source.kind === "ordinance") expect([source.ref, source.page].every(Boolean), path).toBe(true);
      }
    }
  });

  it("times steps in real months and days of a study semester", () => {
    const whens = PROGRAMME_RULES.flatMap((rules: StudyRules) => [rules.trackChoice, rules.thesis?.allocation, rules.abroadApplication]).filter((when) => when);
    for (const when of whens) {
      expect(when?.studySemester).toBeGreaterThanOrEqual(1);
      for (const month of when?.months ?? []) expect(month >= 1 && month <= 12).toBe(true);
      if (when?.day !== undefined) expect(when.months).toHaveLength(1);
    }
  });

  it("keeps what only an FAQ says apart from the ordinance, and the withdrawal the sources don't settle unconfirmed", () => {
    for (const part of GENERAL_PARTS) {
      expect(part.illness.sources.every((s) => s.kind === "ordinance"), part.id).toBe(true);
      expect(part.illness.certificate?.sources.every((s) => s.kind === "office") ?? true, part.id).toBe(true);
    }
    expect(GENERAL_PARTS.find((p) => p.id === "bed2015")?.withdrawal).toMatchObject({ writtenWorkingDays: 12, unconfirmed: true });
    const master = examProcedureOf("msc-economics-po2023")?.withdrawal;
    expect(master?.unconfirmed).toBeUndefined();
    expect(master?.sources.map((s) => s.kind)).toEqual(["ordinance"]);
    expect(examProcedureOf("msc-economics-po2023")?.illness.certificate?.sources[0]?.doc).toBe("FAQ der Studienfachberatung (Master)");
    expect(examProcedureOf("med-wirtschaftswissenschaft-po2018")?.illness.certificate).toBeNull();
  });
});
