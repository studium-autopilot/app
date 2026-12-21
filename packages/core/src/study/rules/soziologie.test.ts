/**
 * B.A. Soziologie (PO 2023) as Hauptfach and Nebenfach of the Kombinationsstudiengang, with invented students: a complete plan
 * passes, a typical mistake fails, and each part's Fachgesamtnote is worked out by hand from its Besonderer Teil (Hauptfach § 12,
 * Nebenfach § 7). Neither part has an Orientierungsprüfung. Composed with the Nebenfach BWL, the degree weighs the Fachnoten
 * 99 : 60 (KRPO § 35 (2)).
 */
import { describe, expect, it } from "vitest";
import hfJson from "../../../data/catalogs/hf-soziologie-po2023.json";
import nfJson from "../../../data/catalogs/nf-soziologie-po2023.json";
import { catalogOf } from "../catalog/degree";
import type { ModuleState } from "../plan/status";
import { examProcedureOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { catalogIssues } from "./check";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog, TrackRules } from "./types";

const hf = hfJson as unknown as ProgrammeCatalog;
const nf = nfJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
/** The plan with one module marked as a Zusatzleistung: it no longer counts toward the part. */
const asAdditional = (states: readonly ModuleState[], code: string) =>
  states.map((s) => (s.code === code ? { ...s, additional: true } : s));
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);

describe("B.A. Soziologie Hauptfach, PO 2023", () => {
  const subject = ["So-B1", "So-B2", "So-B3.1", "So-B3.2", "So-B4.1", "So-B4.2", "So-B4.3", "So-B5.1", "So-B5.2"];

  it("passes a complete plan: the subject modules, Berufspraktikum, So-B7 for the überfachliche Kompetenzen and the Abschlussmodul", () => {
    const check = planCheck(hf, [...subject, "So-B6", "So-B7", "So-B8"].map(planned), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails a plan that takes the Berufspraktikum as a Zusatzleistung", () => {
    const check = planCheck(
      hf,
      asAdditional([...subject, "So-B6", "So-B7", "So-B8"].map(planned), "So-B6"),
      [],
      "standard",
    );
    expect(failing(check)).toEqual([["praktikum", "under"]]);
    expect(check.ok).toBe(false);
  });

  it("weights the Abschlussmodul 25 % and the other graded modules 75 % by CP, without So-B6 and So-B7 (BT § 12)", () => {
    const grades: [string, number][] = [
      ["So-B1", 2.0],
      ["So-B2", 1.7],
      ["So-B3.1", 2.3],
      ["So-B3.2", 1.3],
      ["So-B4.1", 2.7],
      ["So-B4.2", 1.0],
      ["So-B4.3", 2.0],
      ["So-B5.1", 3.0],
      ["So-B5.2", 1.7],
    ];
    const transcript = [
      ...grades.map(([code, grade]) => passed(code, grade)),
      passed("So-B6"),
      passed("So-B7"),
      passed("So-B8", 1.3),
    ];
    // 15 · 2,0 + 12 · 1,7 + 6 · 2,3 + 6 · 1,3 + 6 · 2,7 + 6 · 1,0 + 9 · 2,0 + 6 · 3,0 + 12 · 1,7 = 150,6; 150,6 / 78 = 1,9307…
    // 0,75 · 1,9307… + 0,25 · 1,3 = 1,4480… + 0,325 = 1,7730…, cut to 1,77.
    expect(overallGrade(hf, transcript, "standard").grade).toBe(1.77);
  });

  it("has no Orientierungsprüfung and follows the KRPO", () => {
    const data = {
      catalog: hf,
      calendar,
      profile: profile({ track: "standard" }),
      modules: [passed("So-B1", 2.0)],
      courses: [],
    };
    expect(ectsSummary(data, "2027-03-01").orientation).toBeNull();
    expect(examProcedureOf("hf-soziologie-po2023")?.id).toBe("krpo2021-uni");
  });
});

describe("B.A. Soziologie Nebenfach, PO 2023", () => {
  const modules = ["So-B1", "So-B2", "So-B3.1", "So-BN4.1", "So-B5.1", "So-B5.2", "So-BN6"];

  it("passes a complete plan of its seven modules", () => {
    const check = planCheck(nf, modules.map(planned), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails a plan that takes So-BN4.1 as a Zusatzleistung, which the Besonderer Teil doesn't allow", () => {
    const states = asAdditional(modules.map(planned), "So-BN4.1");
    expect(failing(planCheck(nf, states, [], "standard"))).toEqual([["pflicht", "under"]]);
    const data = {
      catalog: nf,
      calendar,
      profile: profile({ track: "standard" }),
      modules: [passed("So-BN4.1")].map((s) => ({ ...s, additional: true })),
      courses: [],
    };
    expect(ectsSummary(data, "2027-03-01")).toMatchObject({ additional: 3, additionalMax: 0 });
  });

  it("takes the CP-weighted mean of all graded modules (BT § 7); So-BN4.1 is ungraded", () => {
    const transcript = [
      passed("So-B1", 2.0),
      passed("So-B2", 1.7),
      passed("So-B3.1", 2.3),
      passed("So-BN4.1"),
      passed("So-B5.1", 3.0),
      passed("So-B5.2", 1.7),
      passed("So-BN6", 1.0),
    ];
    // 15 · 2,0 + 12 · 1,7 + 6 · 2,3 + 6 · 3,0 + 12 · 1,7 + 6 · 1,0 = 108,6; 108,6 / 57 = 1,9052…, cut to 1,90.
    expect(overallGrade(nf, transcript, "standard").grade).toBe(1.9);
  });

  it("has no Orientierungsprüfung and follows the KRPO", () => {
    const data = {
      catalog: nf,
      calendar,
      profile: profile({ track: "standard" }),
      modules: [passed("So-B1", 2.0)],
      courses: [],
    };
    expect(ectsSummary(data, "2027-03-01").orientation).toBeNull();
    expect(examProcedureOf("nf-soziologie-po2023")?.id).toBe("krpo2021-uni");
  });
});

describe("B.A. with Hauptfach Soziologie and Nebenfach BWL", () => {
  const degree = catalogOf({ programme: "hf-soziologie-po2023", parts: ["hf-soziologie-po2023", "nf-bwl-po2023"] });

  it("composes into one 180-CP degree whose Hauptfach weighs 99 against the Nebenfach's 60", () => {
    expect(degree.id).toBe("krpo2021:hf-soziologie-po2023+nf-bwl-po2023");
    const rules = degree.rules.standard as TrackRules;
    expect(rules.totalEcts).toBe(180);
    expect(rules.grade.parts?.map((p) => p.weight)).toEqual([99, 60]);
    expect(catalogIssues(degree)).toEqual([]);
  });

  it("forms the Gesamtnote from both Fachnoten, cut to one decimal", () => {
    const transcript = [
      passed("So-B1", 2.0),
      passed("So-B2", 1.7),
      passed("So-B8", 1.3),
      passed("B110", 2.3),
      passed("S100", 1.7),
    ];
    const grade = overallGrade(degree, transcript, "standard");
    // Hauptfach: (15 · 2,0 + 12 · 1,7) / 27 = 1,8666…; 0,75 · 1,8666… + 0,25 · 1,3 = 1,725 → 1,72.
    // Nebenfach BWL: (6 · 2,3 + 6 · 1,7) / 12 = 2,00. (99 · 1,72 + 60 · 2,00) / 159 = 290,28 / 159 = 1,8256… → 1,8.
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.72, 2]);
    expect(grade.grade).toBe(1.8);
  });
});
