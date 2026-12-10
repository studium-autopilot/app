/**
 * The catalogs of the M.Sc. programmes General Management, European Management (variants A and B), International Business (with
 * and without Sprache und Kultur, double degree), Accounting and Finance, Data Science in Business and Economics, and Management
 * and Economics, with invented students: a complete plan passes, a typical mistake fails, and a small transcript gives the
 * Gesamtnote worked out by hand.
 */
import { describe, expect, it } from "vitest";
import gmJson from "../../../data/catalogs/msc-general-management-po2023.json";
import emJson from "../../../data/catalogs/msc-european-management-po2023.json";
import ibJson from "../../../data/catalogs/msc-international-business-po2023.json";
import afJson from "../../../data/catalogs/msc-accounting-and-finance-po2023.json";
import dsJson from "../../../data/catalogs/msc-data-science-in-business-and-economics-po2023.json";
import meJson from "../../../data/catalogs/msc-management-and-economics-po2023.json";
import type { ModuleState } from "../plan/status";
import { areaCheck } from "./areas";
import type { OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import { assignment } from "./track";
import type { ProgrammeCatalog, TrackChoice } from "./types";

const gm = gmJson as unknown as ProgrammeCatalog;
const em = emJson as unknown as ProgrammeCatalog;
const ib = ibJson as unknown as ProgrammeCatalog;
const af = afJson as unknown as ProgrammeCatalog;
const ds = dsJson as unknown as ProgrammeCatalog;
const me = meJson as unknown as ProgrammeCatalog;

const planned = (code: string, countsIn?: string): ModuleState => ({ code, status: "planned", ...(countsIn ? { countsIn } : {}) });
const passed = (code: string, grade: number): ModuleState => ({ code, status: "passed", grade });
const course = (id: string, block: string, ects: number, grade?: number): OwnCourse => ({
  id,
  title: `Kurs ${id}`,
  ects,
  passed: true,
  block,
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) => check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const used = (catalog: ProgrammeCatalog, states: ModuleState[], track: TrackChoice) =>
  areaCheck(catalog, states, track)?.used.map((t) => [t.area.id, t.ects]);
const electiveEcts = (catalog: ProgrammeCatalog, states: ModuleState[], track: TrackChoice) =>
  planCheck(catalog, states, [], track).blocks.find((b) => b.block === "elective")?.ects;

function expectComplete(catalog: ProgrammeCatalog, states: ModuleState[], courses: OwnCourse[], track: TrackChoice) {
  const check = planCheck(catalog, states, courses, track);
  expect(failing(check)).toEqual([]);
  expect(check.sums.every((s) => s.ok)).toBe(true);
  expect(check.ok).toBe(true);
  expect(areaCheck(catalog, states, track)?.ok).toBe(true);
}

describe("M.Sc. General Management", () => {
  // Grundlagen: Marketing, HRM, Finance. Vertiefungsbereiche 24 (HRM 6, Marketing 12, Finance 6), Wahlbereich 6 from another
  // institution: 30.
  const states = [
    ...["B420", "B440", "B401", "B421", "B425", "B404", "CM5_06", "MA5_06"].map((code) => planned(code)),
    planned("B430A", "hrmAndOrganization"),
  ];
  const ethics = course("ethik", "externalElectives", 6);

  it("passes the example plan", () => {
    expectComplete(gm, states, [ethics], "standard");
    expect(used(gm, states, "standard")).toEqual([
      ["marketing", 12],
      ["hrmAndOrganization", 6],
      ["finance", 6],
    ]);
  });

  it("counts a second Finance Grundlagenmodul in the Grundlagen until the student puts it into Finance", () => {
    const b400 = gm.modules.find((m) => m.code === "B400");
    if (!b400) throw new Error("B400 missing");
    expect(assignment(gm, b400, planned("B400"), "standard")?.block.id).toBe("core");
    expect(assignment(gm, b400, planned("B400", "finance"), "standard")).toMatchObject({ block: { id: "specializations" }, area: "finance" });
  });

  it("fails without the Wahlbereich's 6 CP", () => {
    const check = planCheck(gm, states, [], "standard");
    expect(check.sums[0]).toMatchObject({ ects: 24, min: 30, ok: false });
    expect(check.ok).toBe(false);
  });

  it("takes any other Master module into the Wahlbereich", () => {
    const withE424 = [...states, planned("E424")];
    expect(electiveEcts(gm, withE424, "standard")).toBe(9);
    expect(used(gm, withE424, "standard")).toEqual(used(gm, states, "standard"));
  });

  it("averages all graded modules by ECTS", () => {
    const transcript = [passed("B420", 1.7), passed("B440", 2.3), { ...passed("B430A", 1.3), countsIn: "hrmAndOrganization" }];
    // (9 · 1,7 + 9 · 2,3 + 6 · 1,3) / 24 = 43,8 / 24 = 1,825, cut to 1,82.
    expect(overallGrade(gm, transcript, "standard").grade).toBe(1.82);
  });
});

describe("M.Sc. European Management", () => {
  it("variant A: passes 27 CP core modules, 33 CP specializations and electives, 60 CP abroad", () => {
    const states = [
      ...["B420", "B440", "B401", "B404", "B421", "B425", "E424"].map((code) => planned(code)),
      planned("B430A", "hrmAndOrganization"),
    ];
    expectComplete(em, states, [course("abroad", "abroad", 60)], "variantA");
    expect(electiveEcts(em, states, "variantA")).toBe(9);
  });

  it("variant B: passes one specialization (Marketing 9 + 18) after the year abroad", () => {
    const states = ["B420", "B421", "B425", "B426", "CM5_05", "MA5_05"].map((code) => planned(code));
    expectComplete(em, states, [course("abroad", "abroad", 60)], "variantB");
  });

  it("variant B: fails with two core modules and 18 CP specializations", () => {
    const states = ["B420", "B440", "B421", "B425", "B426", "CM5_05", "MA5_05"].map((code) => planned(code));
    const check = planCheck(em, states, [course("abroad", "abroad", 60)], "variantB");
    expect(check.sums[0]).toMatchObject({ ects: 36, max: 27, ok: false });
  });

  it("variant A doesn't require the Advanced Topics module or a Tübingen thesis", () => {
    const check = planCheck(em, [planned("CM5_05")], [], "variantA");
    expect(check.blocks.map((b) => b.block)).not.toContain("advancedTopics");
  });

  it("averages Tübingen grades and the partner university's entered grades by ECTS", () => {
    // (30 · 2,0 + 9 · 1,3) / 39 = 71,7 / 39 = 1,8384…, cut to 1,83.
    expect(overallGrade(em, [passed("B420", 1.3)], "variantB", [course("abroad", "abroad", 30, 2.0)]).grade).toBe(1.83);
  });
});

describe("M.Sc. International Business", () => {
  const withLanguage = ["B420", "B490", "B463", "CM5_07", "MA5_07"].map((code) => planned(code));
  const languageAndAbroad = [course("sk1", "languageCulture1", 24), course("abroad", "abroadElectives", 42)];
  // Grundlagen Marketing, HRM, Econometrics; S422 is a Grundlagenmodul too, so it needs "Zählt in Econometrics".
  const without = [...["B420", "B440", "S411", "B441", "B463B", "CM5_07", "MA5_07"].map((code) => planned(code)), planned("S422", "econometrics")];

  it("with Sprache und Kultur (also while the variant is open): 18 core, 9 Vertiefung, 24 language, 42 abroad", () => {
    expectComplete(ib, withLanguage, languageAndAbroad, "withLanguage");
    expectComplete(ib, withLanguage, languageAndAbroad, "open");
  });

  it("with Sprache und Kultur: fails when the language courses fall short of 33 with the Vertiefungsbereiche", () => {
    const check = planCheck(ib, withLanguage, [course("sk1", "languageCulture1", 15), course("abroad", "abroadElectives", 42)], "withLanguage");
    expect(check.sums[0]).toMatchObject({ blocks: ["specializations", "languageCulture1"], ects: 24, ok: false });
  });

  it("without Sprache und Kultur: three Grundlagen areas, 24 Vertiefung, 33 abroad plus 9 language abroad", () => {
    expectComplete(ib, without, [course("abroad", "abroadElectives", 33), course("sk2", "languageCulture2", 9)], "withoutLanguage");
  });

  it("without Sprache und Kultur: a Grundlagenmodul left in the Grundlagen overfills them", () => {
    const states = without.map((s) => (s.code === "S422" ? planned("S422") : s));
    expect(failing(planCheck(ib, states, [course("abroad", "abroadElectives", 42)], "withoutLanguage"))).toEqual(["core", "specializations"]);
  });

  it("double degree: 60 CP at the partner university including its thesis", () => {
    const abroad = course("abroad", "abroad", 60);
    expectComplete(ib, withLanguage.filter((s) => s.code !== "MA5_07"), [course("sk1", "languageCulture1", 24), abroad], "doubleDegreeWithLanguage");
    expectComplete(ib, without.filter((s) => s.code !== "MA5_07"), [abroad], "doubleDegreeWithoutLanguage");
  });

  it("double degree for partner students: year 1 at home, 18 core, 12 Vertiefung and a 3-CP German course", () => {
    const states = ["B420", "B440", "B421", "B441", "CM5_07", "MA5_07"].map((code) => planned(code));
    expectComplete(ib, states, [course("home", "abroad", 60), course("deutsch", "electives", 3)], "doubleDegreeIncoming");
    expect(planCheck(ib, states, [course("home", "abroad", 60)], "doubleDegreeIncoming").sums[0]).toMatchObject({ ects: 12, ok: false });
  });

  it("averages modules and language courses by ECTS", () => {
    // (9 · 1,0 + 9 · 2,7 + 6 · 1,7) / 24 = 43,5 / 24 = 1,8125, cut to 1,81.
    const grade = overallGrade(ib, [passed("B420", 1.0), passed("B490", 2.7)], "withLanguage", [course("sk1", "languageCulture1", 6, 1.7)]);
    expect(grade.grade).toBe(1.81);
  });
});

describe("M.Sc. Accounting and Finance", () => {
  const states = [
    ...["B430B", "B400", "B404", "B434", "B464", "B457", "B451A", "CM5_01", "MA5_01"].map((code) => planned(code)),
    planned("B432B", "electives"),
  ];

  it("passes the example plan: one module per Grundlagenbereich, 30 Vertiefung, 9 Wahl", () => {
    expectComplete(af, states, [], "standard");
    expect(used(af, states, "standard")).toEqual([
      ["specialization", 30],
      ["electives", 9],
    ]);
  });

  it("fails when everything stays in the Vertiefungsbereich", () => {
    const all = states.map((s) => (s.code === "B432B" ? planned("B432B") : s));
    expect(planCheck(af, all, [], "standard").ok).toBe(true);
    expect(areaCheck(af, all, "standard")?.checks.range).toBe(false);
  });

  it("fails with two Finance Grundlagen modules", () => {
    expect(failing(planCheck(af, [...states, planned("B401")], [], "standard"))).toContain("foundationsFinance");
  });

  it("averages all graded modules by ECTS", () => {
    // (9 · 2,0 + 6 · 1,3 + 6 · 3,0) / 21 = 43,8 / 21 = 2,0857…, cut to 2,08.
    expect(overallGrade(af, [passed("B430B", 2.0), passed("B404", 1.3), passed("B434", 3.0)], "standard").grade).toBe(2.08);
  });
});

describe("M.Sc. Data Science in Business and Economics", () => {
  const states = [
    ...["S411", "DS400", "B420", "S414", "B421", "DS401", "S412", "DS402", "CM5_09", "DS500", "MA5_09"].map((code) => planned(code)),
    planned("B440", "businessAndEconomics"),
  ];

  it("passes the example plan: Ökonometrie 12, Data Science Techniques 15, Business and Economics 15", () => {
    expectComplete(ds, states, [], "standard");
    expect(used(ds, states, "standard")).toEqual([
      ["econometrics", 12],
      ["dataScienceTechniques", 15],
      ["businessAndEconomics", 15],
    ]);
  });

  it("fails without Data Science Techniques in the Vertiefungsbereich", () => {
    const without = [...states.filter((s) => s.code !== "DS401" && s.code !== "DS402"), planned("E421"), planned("B402")];
    expect(planCheck(ds, without, [], "standard").ok).toBe(true);
    expect(areaCheck(ds, without, "standard")?.checks).toMatchObject({ requiredAreas: false });
  });

  it("averages all graded modules by ECTS", () => {
    // (9 · 1,7 + 3 · 1,0 + 12 · 2,3) / 24 = 45,9 / 24 = 1,9125, cut to 1,91.
    expect(overallGrade(ds, [passed("DS400", 1.7), passed("S414", 1.0), passed("DS500", 2.3)], "standard").grade).toBe(1.91);
  });
});

describe("M.Sc. Management and Economics", () => {
  // B441 and B432A are also Selected Issues modules; here they count in Specialization Studies, E432 is Selected Issues.
  const states = [
    ...["B440", "B430B", "E411", "B417", "E432", "CM5_08", "MA5_08"].map((code) => planned(code)),
    planned("B441", "specializationStudies"),
    planned("B432A", "specializationStudies"),
  ];
  const health = course("health", "externalElectives", 6);

  it("passes the example plan: three core modules, Selected Issues, 24 Specialization and Elective Studies", () => {
    expectComplete(me, states, [health], "standard");
    expect(used(me, states, "standard")).toEqual([["specializationStudies", 12]]);
    expect(electiveEcts(me, states, "standard")).toBe(6);
  });

  it("accepts the BT's B519 for Selected Issues", () => {
    const withB519 = [...states.filter((s) => s.code !== "E432"), planned("B519")];
    expectComplete(me, withB519, [health], "standard");
  });

  it("fails when Selected Issues modules aren't moved into Specialization Studies", () => {
    const left = states.map((s) => planned(s.code));
    const check = planCheck(me, left, [health], "standard");
    expect(check.blocks.find((b) => b.block === "selectedIssues")).toMatchObject({ count: { planned: 3, required: 1 }, state: "over" });
  });

  it("averages all graded modules by ECTS", () => {
    // (9 · 2,7 + 6 · 1,3 + 6 · 1,0) / 21 = 38,1 / 21 = 1,8142…, cut to 1,81.
    expect(overallGrade(me, [passed("E411", 2.7), passed("E432", 1.3), passed("B417", 1.0)], "standard").grade).toBe(1.81);
  });
});
