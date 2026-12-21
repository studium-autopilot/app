/**
 * B.A. Koreanistik/Korean Studies as Hauptfach and Nebenfach (BT 2012 as amended from WS 2019/20, under the Fachbereich Asien- und
 * Orientwissenschaften' AT 2012), with invented students: a complete plan passes, a typical mistake fails, the Fachnoten are
 * worked out by hand from BT § 12, and the Orientierungsprüfung counts its modules. Composed with the Nebenfach BWL, the degree
 * weighs the Fachnoten five to three (AT § 29 Abs. 2); the Nebenfach composes with Ethnologie, and the KRPO frame offers it to its
 * Hauptfächer. An ILIAS title that prints a code finds the student's module.
 */
import { describe, expect, it } from "vitest";
import hfJson from "../../../data/catalogs/hf-koreanistik-po2019.json";
import nfJson from "../../../data/catalogs/nf-koreanistik-po2019.json";
import { catalogOf, partOptions } from "../catalog/degree";
import { AOW_2012 } from "../catalog/frames/aow2012";
import { KRPO_2021 } from "../catalog/frames/krpo2021";
import { catalogModuleInText, titleModuleCode } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { catalogIssues } from "./check";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const hf = hfJson as unknown as ProgrammeCatalog;
const nf = nfJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const asAdditional = (states: readonly ModuleState[], code: string) =>
  states.map((s) => (s.code === code ? { ...s, additional: true } : s));
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const codes = (...numbers: string[]) => numbers.map((n) => `KOR-BA-${n}`);
const summary = (catalog: ProgrammeCatalog, modules: ModuleState[]) =>
  ectsSummary({ catalog, calendar, profile: profile({ track: "standard" }), modules, courses: [] }, "2027-03-01");
const bq: OwnCourse[] = [
  { id: "bq", title: "Auslandspraxis und Projektarbeit", ects: 21, passed: true, block: "keySkills" },
];
const HF = codes("01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12");
const NF = codes("13", "14", "15", "16", "17", "18", "19", "20");

/** An invented Hauptfach student with every module graded. */
const hfTranscript = [
  passed("KOR-BA-01", 1.7),
  passed("KOR-BA-02", 2.0),
  passed("KOR-BA-03", 2.3),
  passed("KOR-BA-04", 1.3),
  passed("KOR-BA-05", 1.7),
  passed("KOR-BA-06", 2.0),
  passed("KOR-BA-07", 1.0),
  passed("KOR-BA-08", 2.7),
  passed("KOR-BA-09", 1.3),
  passed("KOR-BA-10", 1.0),
  passed("KOR-BA-11", 2.3),
  passed("KOR-BA-12", 1.7),
];

describe("B.A. Koreanistik Hauptfach, PO 2019", () => {
  it("passes a complete plan: KOR-BA-01 to 12 and the 21 CP of the BQ module Interkulturelle Kompetenz", () => {
    const check = planCheck(hf, HF.map(planned), bq, "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails a plan without the BQ courses, or with the module abroad as a Zusatzleistung", () => {
    expect(failing(planCheck(hf, HF.map(planned), [], "standard"))).toEqual([["keySkills", "under"]]);
    expect(failing(planCheck(hf, asAdditional(HF.map(planned), "KOR-BA-10"), bq, "standard"))).toEqual([
      ["fach", "under"],
    ]);
  });

  it("weights the Bachelor-Arbeit 20 % and the other graded modules 80 % by LP (BT § 12 Abs. 1)", () => {
    // 9 · (1,7 + 2,0 + 2,3 + 1,3 + 1,7) + 6 · 2,0 + 9 · (1,0 + 2,7 + 1,3) + 3 · 1,0 + 6 · 2,3 = 154,8; 154,8 / 87 = 1,7793…
    // 0,8 · 1,7793… + 0,2 · 1,7 = 1,4234… + 0,34 = 1,7634…, cut to 1,76.
    expect(overallGrade(hf, hfTranscript, "standard").grade).toBe(1.76);
  });

  it("counts KOR-BA-02 and 08 toward the Orientierungsprüfung, lost after FS 3, under the AOW general part", () => {
    expect(summary(hf, [passed("KOR-BA-02", 2.0)]).orientation).toMatchObject({ ects: 9, required: 18, met: false });
    expect(
      summary(
        hf,
        codes("02", "08").map((code) => passed(code, 2.0)),
      ).orientation,
    ).toMatchObject({ met: true });
    expect(hf.rules.standard?.orientation).toMatchObject({ deadlineStudySemester: 3 });
    expect(hf.rules.standard?.orientation?.kind).toBeUndefined();
    expect(examProcedureOf("hf-koreanistik-po2019")?.id).toBe("aow-ba2012");
    expect(studyRulesOf("hf-koreanistik-po2019")?.po).toMatchObject({ from: "WS 2019/20", until: null });
  });
});

describe("Nebenfach Koreanistik, PO 2019", () => {
  it("passes the eight compulsory modules and fails a plan that takes KOR-BA-20 as a Zusatzleistung", () => {
    expect(planCheck(nf, NF.map(planned), [], "standard").ok).toBe(true);
    expect(failing(planCheck(nf, asAdditional(NF.map(planned), "KOR-BA-20"), [], "standard"))).toEqual([
      ["pflicht", "under"],
    ]);
  });

  it("takes the LP-weighted mean of the graded exams (BT § 12 Abs. 2) and has KOR-BA-14 as its Orientierungsprüfung", () => {
    const transcript = [
      passed("KOR-BA-13", 1.3),
      passed("KOR-BA-14", 2.0),
      passed("KOR-BA-15", 2.3),
      passed("KOR-BA-16", 1.7),
      passed("KOR-BA-17", 1.0),
      passed("KOR-BA-18", 2.7),
      passed("KOR-BA-19", 2.0),
      passed("KOR-BA-20", 1.0),
    ];
    // 6 · (1,3 + 2,0 + 2,3 + 1,7) + 9 · (1,0 + 2,7 + 2,0 + 1,0) = 43,8 + 60,3 = 104,1; 104,1 / 60 = 1,735, cut to 1,73.
    expect(overallGrade(nf, transcript, "standard").grade).toBe(1.73);
    expect(summary(nf, [passed("KOR-BA-14", 2.0)]).orientation).toMatchObject({ ects: 6, required: 6, met: true });
  });
});

describe("Degrees with Koreanistik", () => {
  it("weighs the Fachnoten five to three with the Nebenfach BWL and cuts to two decimals (AT § 29 Abs. 2, § 22 Abs. 3)", () => {
    const degree = catalogOf({ programme: "hf-koreanistik-po2019", parts: ["hf-koreanistik-po2019", "nf-bwl-po2023"] });
    expect(degree.id).toBe("aow2012:hf-koreanistik-po2019+nf-bwl-po2023");
    expect(catalogIssues(degree)).toEqual([]);
    // An invented Nebenfach BWL: (6 · 2,0 + 6 · 1,3) / 12 = 1,65. (5 · 1,76 + 3 · 1,65) / 8 = 13,75 / 8 = 1,71875, cut to 1,71.
    const grade = overallGrade(degree, [...hfTranscript, passed("B110", 2.0), passed("S100", 1.3)], "standard");
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.76, 1.65]);
    expect(grade.grade).toBe(1.71);
  });

  it("offers the Nebenfach Koreanistik to the Hauptfach Ethnologie, never to its own Hauptfach", () => {
    const minor = AOW_2012.slots.roles.find((slot) => slot.role === "minor");
    if (!minor) throw new Error("aow2012 has a minor slot");
    expect(partOptions(AOW_2012, minor, ["hf-ethnologie-po2020"]).map((p) => p.id)).toContain("nf-koreanistik-po2019");
    expect(partOptions(AOW_2012, minor, ["hf-koreanistik-po2019"]).map((p) => p.id)).not.toContain(
      "nf-koreanistik-po2019",
    );
    const degree = catalogOf({
      programme: "hf-ethnologie-po2020",
      parts: ["hf-ethnologie-po2020", "nf-koreanistik-po2019"],
    });
    expect(catalogIssues(degree)).toEqual([]);
  });

  it("is offered to a KRPO Hauptfach (KRPO § 3 Abs. 1: a Nebenfach of any frame)", () => {
    const minor = KRPO_2021.slots.roles.find((slot) => slot.role === "minor");
    if (!minor) throw new Error("krpo2021 has a minor slot");
    expect(partOptions(KRPO_2021, minor, []).map((p) => p.id)).toContain("nf-koreanistik-po2019");
  });

  it("finds the student's module from an ILIAS title that prints its code, in the Hauptfach's degree and as Nebenfach", () => {
    const major = catalogOf({ programme: "hf-koreanistik-po2019", parts: ["hf-koreanistik-po2019", "nf-bwl-po2023"] });
    expect(catalogModuleInText(major, "KOR-BA-09 Aufbaumodul: Proseminar Geschichte Koreas")?.code).toBe("KOR-BA-09");
    expect(catalogModuleInText(major, "Koreanisch Grundstufe II (KOR-BA-02), Übung")?.code).toBe("KOR-BA-02");
    const minor = catalogOf({
      programme: "hf-ethnologie-po2020",
      parts: ["hf-ethnologie-po2020", "nf-koreanistik-po2019"],
    });
    expect(catalogModuleInText(minor, "KOR-BA-14 Koreanisch Grundstufe II")?.code).toBe("KOR-BA-14");
    expect(catalogModuleInText(minor, "KOR-BA-20 Vertiefungsmodul: Proseminar")?.code).toBe("KOR-BA-20");
    // A Hauptfach module isn't the Nebenfach student's, though its code is still read for the central data.
    expect(catalogModuleInText(minor, "KOR-BA-02 Koreanisch Grundstufe II")).toBeNull();
    expect(titleModuleCode(minor, "KOR-BA-02 Koreanisch Grundstufe II")).toBe("KOR-BA-02");
  });
});
