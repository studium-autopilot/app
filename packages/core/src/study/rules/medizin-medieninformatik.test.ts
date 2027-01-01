/**
 * B.Sc. and M.Sc. Medizininformatik, M.Sc. Medieninformatik and the Nebenfach Informatik (PO 2021) with invented students: a
 * complete plan passes, a typical mistake fails, the Gesamtnote is worked out by hand (one decimal, cut), and the Nebenfach
 * combines with every Hauptfach of its frame (its Besonderer Teil excludes none) and keeps the department's exam rules there.
 */
import { describe, expect, it } from "vitest";
import { catalogOf, partOptions, partSlot } from "../catalog/degree";
import { KRPO_2021 } from "../catalog/frames/krpo2021";
import { bundledCatalog, PROGRAMMES } from "../catalog/registry";
import type { ModuleState } from "../plan/status";
import { examForm, withdrawalDeadline } from "../regulations/examDates";
import { moduleProcedureOf } from "../regulations/partRules";
import type { OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";

const planned = (codes: readonly string[], countsIn?: string): ModuleState[] =>
  codes.map((code) => ({ code, status: "planned", ...(countsIn ? { countsIn } : {}) }));
/** The plan with one module taken beyond the degree instead of in it. */
const without = (states: readonly ModuleState[], code: string) =>
  states.map((s) => (s.code === code ? { ...s, additional: true } : s));
const passed = (code: string, grade: number): ModuleState => ({ code, status: "passed", grade });
const course = (block: string, ects: number, grade?: number): OwnCourse => ({
  id: block,
  title: `Kurs ${block}`,
  ects,
  passed: true,
  block,
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const total = (check: ReturnType<typeof planCheck>) => check.blocks.reduce((sum, b) => sum + b.ects, 0);

describe("B.Sc. Medizininformatik", () => {
  const bsc = bundledCatalog("bsc-medizininformatik-po2021");
  const compulsory = bsc.rules.standard!.blocks.flatMap((b) => (b.pool.kind === "modules" ? b.pool.codes : []));
  const electives = [course("biology", 6), course("computerScience", 6), course("medicalInformatics", 12)];

  it("passes a complete plan with 180 CP, and fails with a compulsory module as a Zusatzleistung", () => {
    const check = planCheck(bsc, planned(compulsory), [...electives, course("uebk", 6)], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
    expect(total(check)).toBe(180);
    const short = without(planned(compulsory), "MDZINFM1410");
    expect(failing(planCheck(bsc, short, electives, "standard"))).toEqual([["compulsory", "under"]]);
  });

  it("counts the electives in the Gesamtnote, never the Studium Professionale", () => {
    // (9 · 2,0 + 9 · 1,3 + 6 · 1,0 + 15 · 1,7) / 39 = 61,2 / 39 = 1,569… → 1,5
    const transcript = [passed("INFM1010", 2.0), passed("INFM1110", 1.3), passed("MDZINFM3999", 1.7)];
    expect(overallGrade(bsc, transcript, "standard", [course("biology", 6, 1.0), course("uebk", 6, 4.0)]).grade).toBe(
      1.5,
    );
  });

  it("asks one Praktische Informatik and MDZINFM1310 by the end of the third semester", () => {
    expect(bsc.rules.standard!.orientation).toMatchObject({
      deadlineStudySemester: 3,
      groups: [
        { modules: ["INFM1110", "INFM1120"], requiredEcts: 9 },
        { modules: ["MDZINFM1310"], requiredEcts: 6 },
      ],
    });
  });
});

describe("M.Sc. Medizininformatik", () => {
  const msc = bundledCatalog("msc-medizininformatik-po2021");
  const core = ["MEDZ-4110", "BIO-4110", "INFO-4313", "MEDZ-4998", "MEDZ-4999", "MEDZ-4310", "BIO-4394"];
  const variantA = [
    ...[...core, "BIO-4241", "BIO-4242", "INFO-4173", "INFO-4174", "INFO-4176"],
    ...["INFO-4311", "INFO-4312", "INFO-4315"],
  ];

  it("passes a complete plan of 120 CP in each Variante", () => {
    const b = [...core, "BIO-4230", "MEDZ-4610", "INFO-4311", "INFO-4312"];
    const c = [...core, "BIO-4230", "INFO-4173", "INFO-4174", "INFO-4176", "INFO-4311", "INFO-4312"];
    const checks = [
      planCheck(msc, planned(variantA), [], "variantA"),
      planCheck(msc, planned(b), [course("foundations", 24)], "variantB"),
      planCheck(msc, planned(c), [course("foundations", 15)], "variantC"),
    ];
    for (const check of checks) {
      expect(failing(check)).toEqual([]);
      expect(check.ok).toBe(true);
      expect(total(check)).toBe(120);
    }
  });

  it("fails Variante A's plan under Variante B, which starts with 24 CP Grundlagen", () => {
    expect(failing(planCheck(msc, planned(variantA), [], "variantB"))).toEqual([
      ["foundations", "under"],
      ["biomed", "over"],
      ["medtech", "over"],
      ["infoInfo", "over"],
    ]);
  });

  it("averages the graded modules by CP and cuts after one decimal", () => {
    // (9 · 2,0 + 9 · 2,3 + 30 · 1,7) / 48 = 89,7 / 48 = 1,868… → 1,8
    const transcript = [passed("MEDZ-4110", 2.0), passed("BIO-4110", 2.3), passed("MEDZ-4999", 1.7)];
    expect(overallGrade(msc, transcript, "variantA").grade).toBe(1.8);
  });

  it("gives MEDZ-4110, an oral exam in the handbook, the oral exam's day to withdraw (MRPO § 22 Abs. 1: six working days)", () => {
    for (const catalog of [msc, bundledCatalog("msc-medieninformatik-po2021")]) {
      const procedure = moduleProcedureOf(catalog, "MEDZ-4110");
      const form = examForm(catalog.modules.find((m) => m.code === "MEDZ-4110")?.assessment ?? "");
      expect(procedure && withdrawalDeadline(procedure, "2027-02-10", form)).toBe("2027-02-02");
    }
  });
});

describe("M.Sc. Medieninformatik", () => {
  const msc = bundledCatalog("msc-medieninformatik-po2021");
  const first = [
    "INFO-4194",
    "INFO-4520",
    "INFO-4210",
    "INFO-4212",
    "INFO-4311",
    "MEDI-4998",
    "MEDI-4510",
    "MEDI-4999",
  ];
  const medi = ["INFO-4312", "INFO-4315"];
  const info = ["INFO-4317", "INFO-4318", "INFO-4142"];
  const appl = ["BIO-4364", "INFO-4380", "INFO-4177"];

  it("passes a complete plan of 120 CP with each module where the student puts it, and fails before they do", () => {
    const check = planCheck(
      msc,
      [...planned(first), ...planned(medi, "medi"), ...planned(info, "info"), ...planned(appl, "appl")],
      [],
      "standard",
    );
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
    expect(total(check)).toBe(120);
    expect(planCheck(msc, planned([...first, ...medi, ...info, ...appl]), [], "standard").ok).toBe(false);
  });

  it("averages the graded modules by CP and cuts after one decimal", () => {
    // (6 · 1,3 + 6 · 2,0 + 30 · 1,7) / 42 = 70,8 / 42 = 1,685… → 1,6
    const transcript = [passed("INFO-4194", 1.3), passed("INFO-4520", 2.0), passed("MEDI-4999", 1.7)];
    expect(overallGrade(msc, transcript, "standard").grade).toBe(1.6);
  });
});

describe("Nebenfach Informatik", () => {
  const minor = bundledCatalog("nf-informatik-po2021");
  const compulsory = ["INFM1110", "INFM1120", "INFM2420", "INFM2310"];

  it("passes with 36 CP compulsory and 24 CP electives, and fails with one of the four as a Zusatzleistung", () => {
    const check = planCheck(minor, planned(compulsory), [course("electives", 24)], "standard");
    expect(check.ok).toBe(true);
    expect(total(check)).toBe(60);
    const short = without(planned(compulsory), "INFM2310");
    expect(failing(planCheck(minor, short, [course("electives", 24)], "standard"))).toEqual([["compulsory", "under"]]);
  });

  it("averages all graded modules by CP (BT § 11)", () => {
    // (9 · 1,7 + 9 · 2,7 + 6 · 1,3) / 24 = 47,4 / 24 = 1,975 → 1,9
    const transcript = [passed("INFM1110", 1.7), passed("INFM2420", 2.7)];
    expect(overallGrade(minor, transcript, "standard", [course("electives", 6, 1.3)]).grade).toBe(1.9);
  });

  it("is offered beside every Hauptfach of the Kombirahmenprüfungsordnung, and by no single programme", () => {
    const slot = partSlot(KRPO_2021)!;
    const majors = PROGRAMMES.filter((p) => p.part?.frame === "krpo2021" && p.part.role === "major");
    expect(majors.length).toBeGreaterThan(10);
    for (const major of majors)
      expect(
        partOptions(KRPO_2021, slot, [major.id]).map((p) => p.id),
        major.id,
      ).toContain("nf-informatik-po2021");
    const single = catalogOf({
      programme: "bsc-mathematik-po2026",
      parts: ["bsc-mathematik-po2026", "nf-informatik-po2021"],
    });
    expect(single.composition).toBeUndefined();
    expect(single.modules.map((m) => m.code)).not.toContain("INFM2511");
  });

  it("keeps the Informatik's three working days for a certificate beside a Hauptfach without such a rule", () => {
    const degree = catalogOf({
      programme: "hf-politikwissenschaft-po2024",
      parts: ["hf-politikwissenschaft-po2024", "nf-informatik-po2021"],
    });
    expect(moduleProcedureOf(degree, "INFM1110")?.illness.certificate).toMatchObject({ workingDays: 3 });
    const politics = bundledCatalog("hf-politikwissenschaft-po2024").modules[0]!.code;
    expect(moduleProcedureOf(degree, politics)?.illness.certificate).toBeNull();
  });
});
