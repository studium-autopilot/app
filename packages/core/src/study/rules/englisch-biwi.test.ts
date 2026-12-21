/**
 * The Lehramt's Englisch and Bildungswissenschaften parts with invented students: a complete plan passes, a typical mistake fails,
 * each part's grade worked out by hand, and a composed B.Ed. and M.Ed. with Wirtschaftswissenschaft whose Gesamtnote weighs the
 * parts and the thesis by the frame. Also the PO 2015's
 * printed codes another module took in 2022: a title printing them lands on the module of the student's own PO.
 */
import { describe, expect, it } from "vitest";
import bedBiwiJson from "../../../data/catalogs/bed-bildungswissenschaften-po2015.json";
import bed15Json from "../../../data/catalogs/bed-englisch-po2015.json";
import bed22Json from "../../../data/catalogs/bed-englisch-po2022.json";
import medBiwiJson from "../../../data/catalogs/med-bildungswissenschaften-po2018.json";
import medJson from "../../../data/catalogs/med-englisch-po2018.json";
import { catalogOf } from "../catalog/degree";
import { catalogModuleInText, titleModuleCode } from "../catalog/lookup";
import { defaultPo, familyOf, poChoices } from "../catalog/poChoice";
import type { ModuleState } from "../plan/status";
import type { OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import { trackRules } from "./track";
import type { ProgrammeCatalog } from "./types";

const bedBiwi = bedBiwiJson as unknown as ProgrammeCatalog;
const medBiwi = medBiwiJson as unknown as ProgrammeCatalog;
const bed22 = bed22Json as unknown as ProgrammeCatalog;
const bed15 = bed15Json as unknown as ProgrammeCatalog;
const med = medJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const all = (catalog: ProgrammeCatalog, ...left: string[]) =>
  catalog.modules.filter((m) => !left.includes(m.code)).map((m) => planned(m.code));
const failing = (
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  track: string,
  courses: readonly OwnCourse[] = [],
) =>
  planCheck(catalog, states, courses, track)
    .blocks.filter((b) => b.state !== "ok")
    .map((b) => [b.block, b.state]);
/** The plan with a module marked as a Zusatzleistung: it no longer counts toward the degree. */
const asAdditional = (states: readonly ModuleState[], code: string) =>
  states.map((s) => (s.code === code ? { ...s, additional: true } : s));
const placement: OwnCourse = {
  id: "sps",
  title: "Schulpraxissemester",
  ects: 16,
  passed: true,
  block: "schoolPlacement",
};

describe("B.Ed. Bildungswissenschaften", () => {
  it("passes with Bildungswissenschaft I and II and misses II marked as a Zusatzleistung", () => {
    expect(failing(bedBiwi, all(bedBiwi), "standard")).toEqual([]);
    expect(failing(bedBiwi, asAdditional(all(bedBiwi), "BWS 2"), "standard")).toEqual([["compulsory", "under"]]);
  });

  it("weights both modules by their ECTS", () => {
    // (6 · 2,3 + 6 · 1,7) / 12 = 2,0.
    expect(overallGrade(bedBiwi, [passed("BWS 1", 2.3), passed("BWS 2", 1.7)], "standard").grade).toBe(2.0);
  });
});

describe("M.Ed. Bildungswissenschaften", () => {
  it("needs the Schulpraxissemester entered next to BWS-ME 1 to 6, and BWS-ME 7 only with the Masterarbeit here", () => {
    expect(failing(medBiwi, all(medBiwi, "BWS-ME 7"), "withoutThesis", [placement])).toEqual([]);
    expect(failing(medBiwi, all(medBiwi, "BWS-ME 7"), "withoutThesis")).toEqual([["schoolPlacement", "under"]]);
    expect(failing(medBiwi, all(medBiwi), "withThesis", [placement])).toEqual([]);
    expect(failing(medBiwi, asAdditional(all(medBiwi), "BWS-ME 7"), "withThesis", [placement])).toEqual([
      ["thesis", "under"],
    ]);
  });

  it("leaves the ungraded BWS-ME 1 and 6 and the Masterarbeit out of the Abschlussnote", () => {
    const transcript = [
      passed("BWS-ME 1"),
      passed("BWS-ME 2", 1.3),
      passed("BWS-ME 3", 2.0),
      passed("BWS-ME 4", 2.7),
      passed("BWS-ME 5", 1.0),
      passed("BWS-ME 6"),
      passed("BWS-ME 7", 4.0),
    ];
    // (6 · 1,3 + 6 · 2,0 + 6 · 2,7 + 3 · 1,0) / 21 = 39 / 21 = 1,857…, cut to 1,8.
    const grade = overallGrade(medBiwi, transcript, "withThesis");
    expect(grade.grade).toBe(1.8);
    expect(grade.missing).toEqual([]);
  });
});

describe("B.Ed. Englisch, PO 2022", () => {
  it("passes every module, and misses Advanced TEFL marked as a Zusatzleistung", () => {
    expect(failing(bed22, all(bed22, "ENG_BE_13"), "withoutThesis")).toEqual([]);
    expect(failing(bed22, all(bed22), "withThesis")).toEqual([]);
    expect(failing(bed22, asAdditional(all(bed22, "ENG_BE_13"), "ENG_BE_12"), "withoutThesis")).toEqual([
      ["compulsory", "under"],
    ]);
  });

  it("forms the Fachnote from the six modules of BT § 8 alone", () => {
    const transcript = [
      passed("ENG_BE_1", 1.0),
      passed("ENG_BE_2", 2.0),
      passed("ENG_BE_5", 1.7),
      passed("ENG_BE_7", 2.3),
      passed("ENG_BE_9", 1.3),
      passed("ENG_BE_10", 3.0),
      passed("ENG_BE_11", 2.7),
      passed("ENG_BE_13", 1.0),
    ];
    // (6 · 2,0 + 9 · 1,7 + 6 · 2,3 + 6 · 1,3 + 6 · 3,0 + 6 · 2,7) / 39 = 83,1 / 39 = 2,130…, cut to 2,1; ENG_BE_1 and the thesis
    // don't count.
    expect(overallGrade(bed22, transcript, "withThesis").grade).toBe(2.1);
    expect(overallGrade(bed22, transcript, "withoutThesis").grade).toBe(2.1);
  });
});

describe("B.Ed. Englisch, PO 2015", () => {
  it("passes every module and misses the 9-CP Advanced Module Cultural Studies marked as a Zusatzleistung", () => {
    expect(failing(bed15, all(bed15, "BEDENG-ENG_BE_12"), "withoutThesis")).toEqual([]);
    expect(failing(bed15, asAdditional(all(bed15, "BEDENG-ENG_BE_12"), "BEDENG-ENG_BE_9"), "withoutThesis")).toEqual([
      ["graded", "under"],
    ]);
  });

  it("finds a printed ENG_BE_7 or ENG_BE_10 as the module of the student's own PO", () => {
    expect(catalogModuleInText(bed15, "ENG_BE_7 Advanced Module Literary Studies")).toMatchObject({
      code: "BEDENG-ENG_BE_7",
      ects: 9,
    });
    expect(catalogModuleInText(bed22, "ENG_BE_7 Advanced Module Literary Studies")).toMatchObject({
      code: "ENG_BE_7",
      ects: 6,
    });
    expect(catalogModuleInText(bed22, "BEDENG-ENG_BE_12")).toBeNull();
    expect(catalogModuleInText(bed15, "BEDENG-ENG_BE_12")?.code).toBe("BEDENG-ENG_BE_12");
    const degree = catalogOf({ programme: "bed-englisch-po2015", parts: ["bed-englisch-po2015", "bed-wiwi-po2015"] });
    expect(titleModuleCode(degree, "ENG_BE_9 Advanced Module Cultural Studies (WS 2026/27)")).toBe("BEDENG-ENG_BE_9");
    expect(catalogModuleInText(bed15, "ENG_BE_10 Basic TEFL")?.code).toBe("BEDENG-ENG_BE_10");
    expect(catalogModuleInText(bed22, "ENG_BE_10 Focus Module")?.code).toBe("ENG_BE_10");
  });

  it("keeps an earlier start on the PO 2015 until 31.03.2028", () => {
    const family = familyOf("bed-englisch-po2015");
    if (!family) throw new Error("no family");
    expect(family.pos.map((p) => p.id)).toEqual(["bed-englisch-po2022", "bed-englisch-po2015"]);
    expect(poChoices(family, "WS 2021/22", "2026-12-13").map((p) => p.id)).toEqual([
      "bed-englisch-po2022",
      "bed-englisch-po2015",
    ]);
    expect(defaultPo(family, "WS 2021/22", "2026-12-13")).toBe("bed-englisch-po2015");
    expect(defaultPo(family, "WS 2021/22", "2028-04-01")).toBe("bed-englisch-po2022");
    expect(defaultPo(family, "WS 2023/24", "2026-12-13")).toBe("bed-englisch-po2022");
  });
});

describe("M.Ed. Englisch", () => {
  it("passes ENG_ME_1 to 4 and misses Colloquium and Independent Study marked as a Zusatzleistung", () => {
    expect(failing(med, all(med, "ENG_ME_5"), "withoutThesis")).toEqual([]);
    expect(failing(med, asAdditional(all(med, "ENG_ME_5"), "ENG_ME_3"), "withoutThesis")).toEqual([
      ["compulsory", "under"],
    ]);
  });

  it("forms the Fachnote without the Masterarbeit", () => {
    const transcript = [
      passed("ENG_ME_1", 1.7),
      passed("ENG_ME_2", 2.0),
      passed("ENG_ME_3", 1.0),
      passed("ENG_ME_4", 2.3),
      passed("ENG_ME_5", 3.7),
    ];
    // (8 · 1,7 + 8 · 2,0 + 6 · 1,0 + 6 · 2,3) / 28 = 49,4 / 28 = 1,764…, cut to 1,7.
    expect(overallGrade(med, transcript, "withThesis").grade).toBe(1.7);
  });
});

describe("Lehramt degrees of Englisch and Bildungswissenschaften", () => {
  it("add up to 180 CP in the B.Ed. and 120 in the M.Ed. with a second subject of the frame's size", () => {
    const total = (catalog: ProgrammeCatalog, track: string) => trackRules(catalog, track).totalEcts;
    // Two subjects of 81, Bildungswissenschaften 12, the Bachelorarbeit 6 (AT B.Ed. § 1 Abs. 4).
    expect(total(bed22, "withThesis") + 81 + total(bedBiwi, "standard")).toBe(180);
    // Two subjects of 28, Bildungswissenschaften 33 and the Schulpraxissemester 16, the Masterarbeit 15 (AT M.Ed. § 1 Abs. 4).
    expect(total(med, "withoutThesis") + 28 + total(medBiwi, "withThesis")).toBe(120);
  });

  it("compose a B.Ed. with the Bachelorarbeit in Englisch and weigh it 43/43/9/5, cut to one decimal", () => {
    const degree = catalogOf({ programme: bed22.id, parts: [bed22.id, "bed-wiwi-po2015"] });
    expect(degree.id).toBe("bed2015:bed-englisch-po2022+bed-wiwi-po2015+bed-bildungswissenschaften-po2015");
    const track = "withThesis+withoutThesis";
    expect(degree.tracks.find((t) => t.id === track)?.name).toBe("Bachelorarbeit in Englisch");
    const transcript = [
      passed("ENG_BE_2", 2.0),
      passed("ENG_BE_5", 1.7),
      passed("ENG_BE_7", 2.3),
      passed("ENG_BE_9", 1.3),
      passed("ENG_BE_10", 3.0),
      passed("ENG_BE_11", 2.7),
      passed("ENG_BE_13", 1.0),
      passed("L100", 1.7),
      passed("L101", 2.0),
      passed("BWS 1", 2.3),
      passed("BWS 2", 1.7),
    ];
    // Englisch 2,1 (above); Wirtschaftswissenschaft (9 · 1,7 + 9 · 2,0) / 18 = 1,85, cut to 1,8; Bildungswissenschaften 2,0
    // (above); the Bachelorarbeit 1,0: (43 · 2,1 + 43 · 1,8 + 9 · 2,0 + 5 · 1,0) / 100 = 1,907, cut to 1,9.
    const grade = overallGrade(degree, transcript, track);
    expect(grade.parts?.map((p) => [p.part, p.mean])).toEqual([
      [0, 2.1],
      [1, 1.8],
      [2, 2.0],
      ["thesis", 1.0],
    ]);
    expect(grade.parts?.map((p) => Math.round(p.weight * 100))).toEqual([43, 43, 9, 5]);
    expect(grade.grade).toBe(1.9);
  });

  it("compose an M.Ed. with the Masterarbeit in Bildungswissenschaften and weigh it 27/27/32/14, cut to one decimal", () => {
    const degree = catalogOf({ programme: med.id, parts: [med.id, "med-wirtschaftswissenschaft-po2018"] });
    expect(degree.id).toBe(
      "med2018:med-englisch-po2018+med-wirtschaftswissenschaft-po2018+med-bildungswissenschaften-po2018",
    );
    const track = "withoutThesis+withoutThesis+withThesis";
    expect(degree.tracks.find((t) => t.id === track)?.name).toBe("Masterarbeit in Bildungswissenschaften");
    const transcript = [
      passed("ENG_ME_1", 1.7),
      passed("ENG_ME_2", 2.0),
      passed("ENG_ME_3", 1.0),
      passed("ENG_ME_4", 2.3),
      passed("L500", 2.3),
      passed("L401", 2.3),
      passed("L402", 2.7),
      passed("BWS-ME 1"),
      passed("BWS-ME 2", 1.3),
      passed("BWS-ME 3", 2.0),
      passed("BWS-ME 4", 2.7),
      passed("BWS-ME 5", 1.0),
      passed("BWS-ME 6"),
      passed("BWS-ME 7", 1.3),
    ];
    // Englisch 1,7 (above); Wirtschaftswissenschaft (6 · 2,3 + 6 · 2,3 + 6 · 2,7) / 18 = 2,433…, cut to 2,4; Bildungswissenschaften
    // 1,8 (above, without the Masterarbeit); the Masterarbeit 1,3: (27 · 1,7 + 27 · 2,4 + 32 · 1,8 + 14 · 1,3) / 100 = 1,865, cut
    // to 1,8.
    const grade = overallGrade(degree, transcript, track);
    expect(grade.parts?.map((p) => [p.part, p.mean])).toEqual([
      [0, 1.7],
      [1, 2.4],
      [2, 1.8],
      ["thesis", 1.3],
    ]);
    expect(grade.parts?.map((p) => Math.round(p.weight * 100))).toEqual([27, 27, 32, 14]);
    expect(grade.grade).toBe(1.8);
  });
});
