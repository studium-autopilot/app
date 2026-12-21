/**
 * The Fachbereich Biologie's catalogs (B.Sc. Biologie PO 2024 and the Masters CIB, MIB and BEE) with invented students: a complete
 * plan passes, a typical mistake fails, and a whole transcript gives the Gesamtnote worked out by hand from the Besondere Teil's
 * formula. Neither programme has an Orientierungsprüfung.
 */
import { describe, expect, it } from "vitest";
import bscJson from "../../../data/catalogs/bsc-biologie-po2024.json";
import beeJson from "../../../data/catalogs/msc-biodiversity-ecology-and-evolution-po2024.json";
import cibJson from "../../../data/catalogs/msc-cellular-and-immunological-biosciences-po2024.json";
import mibJson from "../../../data/catalogs/msc-microbiology-and-infection-biology-po2024.json";
import type { ModuleState } from "../plan/status";
import { catalogModuleInText } from "../catalog/lookup";
import { calendar, profile } from "../testFixtures";
import { ectsSummary, type OwnCourse } from "./ects";
import { catalogIssues } from "./check";
import { gradeGroups, overallGrade } from "./grade";
import { targetOutlook } from "./targetOutlook";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const bsc = bscJson as unknown as ProgrammeCatalog;
const cib = cibJson as unknown as ProgrammeCatalog;
const mib = mibJson as unknown as ProgrammeCatalog;
const bee = beeJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const course = (id: string, block: string, ects: number, grade?: number): OwnCourse => ({
  id,
  title: `Kurs ${id}`,
  ects,
  passed: true,
  block,
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);

describe("B.Sc. Biologie, PO 2024", () => {
  const compulsory = [
    "Bio-BMZ",
    "Bio-BPT",
    "Bio-BOT",
    "Bio-ZOO",
    "Bio-ETH",
    "Bio-GMB",
    "Bio-MIB",
    "Bio-PPH",
    "Bio-TPH",
    "Bio-BUB",
    "Bio-MBE",
    "Bio-ECB",
  ];
  const half = ["Bio-BCH", "Bio-CHE", "Bio-MAT", "Bio-PHY"];
  // Schwerpunktmodule: 12 + 12 + 6 = 30 CP, all graded.
  const focus = ["Bio-EVE01", "Bio-IZB01", "Bio-FBB02"];
  const fbm = course("fbm", "interdisciplinary", 6);

  it("passes a complete plan: Pflichtbereich, 30 CP Schwerpunktmodule, FBM, Projektmodul and thesis", () => {
    const states = [...compulsory, "Bio-MTP", ...half, ...focus, "Bio-PRM", "Bio-BSC"].map(planned);
    const check = planCheck(bsc, states, [fbm], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails with only 24 CP of Schwerpunktmodule", () => {
    const states = [...compulsory, "Bio-MTP", ...half, "Bio-EVE01", "Bio-IZB01", "Bio-PRM", "Bio-BSC"].map(planned);
    expect(failing(planCheck(bsc, states, [], "standard"))).toEqual([["focusModules", "under"]]);
  });

  it("counts Biochemie, Chemie, Mathematik and Physik with half their CP (BT § 16)", () => {
    const states = [
      ...compulsory.map((code) => passed(code, 2.0)),
      passed("Bio-MTP"),
      ...half.map((code) => passed(code, 3.0)),
      ...focus.map((code) => passed(code, 2.0)),
      passed("Bio-PRM", 2.0),
      passed("Bio-BSC", 1.3),
    ];
    // Full weight: 126 CP at 2,0 and the thesis's 15 at 1,3 = 271,5; half weight: 30 CP at 3,0 counted as 15 = 45.
    // (271,5 + 45) / (141 + 15) = 316,5 / 156 = 2,0288…, cut to 2,02.
    expect(overallGrade(bsc, states, "standard", [fbm]).grade).toBe(2.02);
  });

  it("keeps the half weight exact while only some grades are in", () => {
    // (6 · 1,0 + 9 · 0,5 · 3,0) / (6 + 9 · 0,5) = 19,5 / 10,5 = 1,857…, cut to 1,85.
    expect(overallGrade(bsc, [passed("Bio-BMZ", 1.0), passed("Bio-BCH", 3.0)], "standard").grade).toBe(1.85);
  });

  it("leaves the ungraded Fachübergreifendes Bachelormodul out of the grade, even a course of it with a grade", () => {
    const states = [passed("Bio-BMZ", 1.0)];
    expect(overallGrade(bsc, states, "standard", [course("fbm", "interdisciplinary", 6, 4.0)]).grade).toBe(1);
    expect(overallGrade(bsc, [...states, passed("Bio-FBM")], "standard").grade).toBe(1);
  });

  it("keeps graded Schwerpunkt CP when an ungraded module is planned past the block's 30 CP", () => {
    const graded = focus.map((code) => passed(code, 2.0));
    const withExtra = [...graded, planned("Bio-FBB01")];
    // Group 1 ends with 87 (Pflicht without Bio-MTP) + 30 + 9 + 15 = 141 either way; before, Bio-FBB01's 6 CP left 135.
    expect(gradeGroups(bsc, withExtra, "standard")[0]?.total).toBe(141);
    expect(targetOutlook(bsc, withExtra, "standard", 1.8)).toEqual(targetOutlook(bsc, graded, "standard", 1.8));
    // Below the cap, the ungraded module still takes its CP out of what is left to grade: 24 graded + 6 ungraded = 30.
    const under = [passed("Bio-EVE01", 2.0), passed("Bio-IZB01", 2.0), planned("Bio-FBB01")];
    expect(gradeGroups(bsc, under, "standard")[0]?.total).toBe(135);
  });
});

describe("M.Sc. Cellular and Immunological Biosciences and Microbiology and Infection Biology, PO 2024", () => {
  const programmes = [
    ["CIB", cib],
    ["MIB", mib],
  ] as const;

  for (const [prefix, catalog] of programmes) {
    const compulsory = ["001", "002", "003", "004", "005", "006", "007", "008"].map((n) => `${prefix}-${n}`);
    const thesis = `${prefix}-100`;

    it(`${prefix}: passes a complete plan with 12 CP in the Interdisciplinary Study Area`, () => {
      const check = planCheck(
        catalog,
        [...compulsory, thesis].map(planned),
        [course("isa", "interdisciplinaryStudyArea", 12)],
        "standard",
      );
      expect(failing(check)).toEqual([]);
      expect(check.ok).toBe(true);
    });

    it(`${prefix}: fails without the Interdisciplinary Study Area`, () => {
      expect(failing(planCheck(catalog, [...compulsory, thesis].map(planned), [], "standard"))).toEqual([
        ["interdisciplinaryStudyArea", "under"],
      ]);
    });

    it(`${prefix}: counts the thesis twice and leaves the Interdisciplinary Study Area out (BT § 13)`, () => {
      const states = [
        ...compulsory.map((code) =>
          code.endsWith("-002")
            ? passed(code, 1.0)
            : code.endsWith("-003") || code.endsWith("-004")
              ? passed(code)
              : passed(code, 2.0),
        ),
        passed(thesis, 1.3),
      ];
      // Graded modules: 48 CP at 2,0 and 15 CP at 1,0 = 111; the thesis 30 CP twice at 1,3 = 78.
      // (111 + 78) / (63 + 60) = 189 / 123 = 1,5365…, cut to 1,53; the ISA's 1,0 changes nothing.
      expect(
        overallGrade(catalog, states, "standard", [course("isa", "interdisciplinaryStudyArea", 12, 1.0)]).grade,
      ).toBe(1.53);
    });

    it(`${prefix}: keeps the thesis at twice its CP when a module is recognised without a grade`, () => {
      const states: ModuleState[] = [
        ...compulsory.map((code) =>
          code.endsWith("-002")
            ? { code, status: "recognised" as const }
            : code.endsWith("-003") || code.endsWith("-004")
              ? passed(code)
              : passed(code, 1.0),
        ),
        passed(thesis, 4.0),
      ];
      // 48 CP at 1,0 against 60 at 4,0: 288 / 108 = 2,666…, cut to 2,66.
      expect(overallGrade(catalog, states, "standard").grade).toBe(2.66);
    });
  }

  it("CIB: reports the thesis's share and the mean it still needs", () => {
    const compulsory = ["001", "002", "003", "004", "005", "006", "007", "008"].map((n) => `CIB-${n}`);
    const states = compulsory.map((code) =>
      code.endsWith("-003") || code.endsWith("-004") ? passed(code) : passed(code, 2.0),
    );
    // 63 graded CP against the thesis's 2 · 30: shares 63/123 and 60/123; for 1,7 the thesis needs (1,7 · 123 − 126) / 60 = 1,385.
    expect(overallGrade(cib, states, "standard").groups.map((g) => g.weight)).toEqual([63 / 123, 60 / 123]);
    expect(targetOutlook(cib, states, "standard", 1.7)).toEqual({ kind: "needs", average: 1.38 });
  });

  it("CIB: never counts the ungraded CIB-003 and CIB-004 as grades still to come", () => {
    // CIB-001 at 4,0 and every other grade 1,0: (12 · 4 + 51 · 1 + 60 · 1) / 123 = 1,29, so 1,28 is out of reach.
    const start = [passed("CIB-001", 4.0)];
    expect(targetOutlook(cib, start, "standard", 1.28)).toEqual({ kind: "unreachable" });
    const withUngraded = [...start, passed("CIB-003"), passed("CIB-004")];
    expect(targetOutlook(cib, withUngraded, "standard", 1.3)).toEqual(targetOutlook(cib, start, "standard", 1.3));
    expect(overallGrade(cib, withUngraded, "standard").groups.map((g) => g.weight)).toEqual([63 / 123, 60 / 123]);
  });

  it("rejects a factor rule with a block in two groups, no groups, or a factor outside (0, 10]", () => {
    const withGrade = (grade: object) =>
      ({ ...cib, rules: { standard: { ...cib.rules.standard, grade } } }) as unknown as ProgrammeCatalog;
    const thesisTwice = {
      weighting: "factor",
      groups: [
        { blocks: ["compulsory", "thesis"], weight: 1 },
        { blocks: ["thesis"], weight: 2 },
      ],
    };
    expect(catalogIssues(withGrade(thesisTwice))).toEqual(["standard: grade: block thesis in more than one group"]);
    expect(catalogIssues(withGrade({ weighting: "factor", groups: [] }))).toEqual(["standard: grade: no groups"]);
    const huge = {
      weighting: "factor",
      groups: [
        { blocks: ["compulsory"], weight: 1e308 },
        { blocks: ["thesis"], weight: 2 },
      ],
    };
    expect(catalogIssues(withGrade(huge))).toEqual(["standard: grade factors must lie in (0, 10]"]);
    expect(catalogIssues(cib)).toEqual([]);
  });
});

describe("M.Sc. Biodiversity, Ecology and Evolution, PO 2024", () => {
  const compulsory = ["BEE-001", "BEE-002", "BEE-003", "BEE-004", "BEE-005", "BEE-006", "BEE-007", "BEE-008"];

  it('finds BEE-008 in a title as the handbook prints it, "Bio-BEE-008", and as the catalog writes it', () => {
    expect(catalogModuleInText(bee, "Bio-BEE-008 Field Work (SoSe 2027)")?.code).toBe("BEE-008");
    expect(catalogModuleInText(bee, "BEE-008 Field Work (SoSe 2027)")?.code).toBe("BEE-008");
    // Not the B.Sc.'s Mikrobiologie: a Master's module printed with "Bio-" names no module of the B.Sc. catalog.
    expect(catalogModuleInText(bsc, "Bio-MIB-207 Microbiome Study")).toBeNull();
    expect(catalogModuleInText(bsc, "Bio-MIB Mikrobiologie")?.code).toBe("Bio-MIB");
  });

  it("passes a complete plan with 24 CP in the Interdisciplinary Study Area", () => {
    const check = planCheck(
      bee,
      [...compulsory, "BEE-100"].map(planned),
      [course("isa", "interdisciplinaryStudyArea", 24)],
      "standard",
    );
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("is short of 120 CP with a compulsory module still missing, and counts the ISA once when BEE-009 is done", () => {
    // Every block is fixed, so a plan can't miss a choice: what a student gets wrong is a module left open.
    const states = [...compulsory.filter((code) => code !== "BEE-006"), "BEE-009", "BEE-100"].map((code) =>
      passed(code, 2.0),
    );
    const data = {
      catalog: bee,
      calendar,
      profile: profile({ track: "standard" }),
      modules: states,
      courses: [course("isa", "interdisciplinaryStudyArea", 24, 1.0)],
    };
    const summary = ectsSummary(data, "2027-03-01");
    expect(summary.earned).toBe(108);
    expect(summary.blocks.find((b) => b.block === "compulsory")).toMatchObject({ earned: 54, min: 66 });
  });

  it("counts the Interdisciplinary Study Area and the thesis twice (BT § 13)", () => {
    const states = [...compulsory.map((code) => passed(code, 2.0)), passed("BEE-100", 1.3)];
    // 66 CP at 2,0 = 132; ISA 24 CP at 1,7 = 40,8; the thesis 30 CP twice at 1,3 = 78.
    // (132 + 40,8 + 78) / (90 + 60) = 250,8 / 150 = 1,672, cut to 1,67.
    expect(overallGrade(bee, states, "standard", [course("isa", "interdisciplinaryStudyArea", 24, 1.7)]).grade).toBe(
      1.67,
    );
  });

  it("counts only the graded CP of the Interdisciplinary Study Area", () => {
    const states = [...compulsory.map((code) => passed(code, 1.0)), passed("BEE-100", 4.0)];
    const isa = [
      course("graded", "interdisciplinaryStudyArea", 12, 1.0),
      course("ungraded", "interdisciplinaryStudyArea", 12),
    ];
    // 78 graded CP at 1,0 against 60 at 4,0: 318 / 138 = 2,304…, cut to 2,30.
    expect(overallGrade(bee, states, "standard", isa).grade).toBe(2.3);
  });
});
