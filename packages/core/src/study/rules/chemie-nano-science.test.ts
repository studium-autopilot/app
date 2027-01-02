/**
 * The catalogs of M.Sc. Chemie (PO 2025 and PO 2012), B.Sc. Nano-Science (PO 2025 and PO 2018) and M.Sc. Nano-Science (PO 2025 and
 * PO 2014) with invented students: a complete plan passes, a typical mistake fails, a small transcript gives the Gesamtnote
 * worked out by hand, and the study start finds the Prüfungsordnung.
 */
import { describe, expect, it } from "vitest";
import { bundledCatalog, type ProgrammeId } from "../catalog/registry";
import { catalogModuleInText } from "../catalog/lookup";
import { defaultPo, familyOf, poChoices } from "../catalog/poChoice";
import type { ModuleState } from "../plan/status";
import { calendar, profile } from "../testFixtures";
import { areaCheck } from "./areas";
import { catalogIssues } from "./check";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (id: ProgrammeId, codes: readonly string[]) => {
  const check = planCheck(bundledCatalog(id), codes.map(planned), [], "standard");
  const open = check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
  return check.ok ? [] : open.length ? open : ["sum"];
};
const gradeOf = (id: ProgrammeId, transcript: readonly ModuleState[]) =>
  overallGrade(bundledCatalog(id), transcript, "standard", []).grade;
const facts = (id: ProgrammeId, code: string) => bundledCatalog(id).modules.find((m) => m.code === code);

const ALL = [
  "msc-chemie-po2025",
  "msc-chemie-po2012",
  "bsc-nano-science-po2025",
  "bsc-nano-science-po2018",
  "msc-nano-science-po2025",
  "msc-nano-science-po2014",
] as const satisfies readonly ProgrammeId[];

it("are consistent catalogs", () => {
  for (const id of ALL) expect(catalogIssues(bundledCatalog(id)), id).toEqual([]);
});

it("start every module of the plan in a term it is offered in", () => {
  for (const id of ALL)
    for (const { code, offered, recommendedSemester } of bundledCatalog(id).modules)
      if (offered.length) expect(offered, `${id} ${code}`).toContain(recommendedSemester % 2 ? "winter" : "summer");
});

describe.each(["msc-chemie-po2025", "msc-chemie-po2012"] as const)("M.Sc. Chemie, %s", (id) => {
  const subjects = ["ACH", "OCN", "PCN", "MCH"];
  const rest = ["CHE-ZQM", "CHE-MA"];

  it("passes two main and two minor modules with three practicals of different subjects", () => {
    expect(failing(id, [...subjects, "ACMP", "OCMP", "MCMP", ...rest])).toEqual([]);
    expect(failing(id, [...subjects, "ACMP", "OCMP", "PCMP", ...rest])).toEqual([]);
  });

  it("fails with two practicals in elective subjects, three main modules, or no elective subject", () => {
    expect(failing(id, [...subjects, "ACMP", "MCMP", "BCMP", ...rest])).not.toEqual([]);
    expect(failing(id, ["ACH", "OCH", "PCN", "MCH", "ACMP", "OCMP", "PCMP", ...rest])).toEqual(["subjects"]);
    expect(failing(id, ["ACH", "OCH", "PCN", "ACMP", "OCMP", "PCMP", ...rest])).toEqual(["subjects"]);
  });

  it("weights every graded module by its CP and leaves the Zusatzqualifikationen out", () => {
    const transcript = [
      passed("ACH", 1.3),
      passed("OCN", 2.0),
      passed("ACMP", 1.0),
      passed("CHE-ZQM"),
      passed("CHE-MA", 1.7),
    ];
    // (15 · 1,3 + 9 · 2,0 + 12 · 1,0 + 30 · 1,7) / 66 = 100,5 / 66 = 1,5227…, cut to 1,52.
    expect(gradeOf(id, transcript)).toBe(1.52);
  });
});

describe("B.Sc. Nano-Science", () => {
  const shared =
    "NANOBI NANOMBI NANOMBII NANOPI NANOPII NANOPIII NANOQM NANOPP NANOCI NANOCIII NANOI NANOV NANONP NANOB NANOOM";
  const plans = {
    "bsc-nano-science-po2025": `${shared} NANOCII NANOCP NANOII NANOIII NANOMI NANOMII NANOSQ`.split(" "),
    "bsc-nano-science-po2018":
      `${shared} NANO18-CII NANO18-NII NANO18-NIII NANO18-ETH NANO18-MI NANO18-MII NANO18-SQ`.split(" "),
  } as const;

  it.each(["bsc-nano-science-po2025", "bsc-nano-science-po2018"] as const)(
    "%s: is complete with every module only",
    (id) => {
      expect(failing(id, plans[id])).toEqual([]);
      const complete = (codes: readonly string[]) =>
        ectsSummary(
          {
            catalog: bundledCatalog(id),
            calendar,
            profile: profile({ track: "standard" }),
            modules: codes.map((code) => passed(code)),
            courses: [],
          },
          "2027-03-01",
        ).complete;
      expect(complete(plans[id])).toBe(true);
      for (const missing of ["NANOQM", "NANOOM", "NANOB"])
        expect(complete(plans[id].filter((code) => code !== missing)), missing).toBe(false);
    },
  );

  it("counts the thesis with 20 %, the other graded modules with 80 %, and never the Optionsmodul", () => {
    const transcript = [passed("NANOPI", 1.3), passed("NANOCI", 2.0), passed("NANOOM", 4.0), passed("NANOB", 1.0)];
    // 0,2 · 1,0 + 0,8 · (12 · 1,3 + 9 · 2,0) / 21 = 0,2 + 0,8 · 1,6 = 1,48.
    for (const id of ["bsc-nano-science-po2025", "bsc-nano-science-po2018"] as const)
      expect(gradeOf(id, transcript), id).toBe(1.48);
  });

  it("gives Nano-Science III no term, which the handbook contradicts itself on", () => {
    expect(facts("bsc-nano-science-po2025", "NANOIII")?.offered).toEqual([]);
    expect(facts("bsc-nano-science-po2018", "NANO18-NIII")?.offered).toEqual([]);
  });

  it("finds its codes in a title, never in the programme's name", () => {
    const catalog = bundledCatalog("bsc-nano-science-po2025");
    expect(catalogModuleInText(catalog, "NANOCII Vorlesung OCNano")?.code).toBe("NANOCII");
    expect(catalogModuleInText(catalog, "NANOSCIENCE Einführung")).toBeNull();
  });
});

describe.each(["msc-nano-science-po2025", "msc-nano-science-po2014"] as const)("M.Sc. Nano-Science, %s", (id) => {
  const fixed = ["NANO-M1", "NANO-M2", "NANO-M3", "NANO-M7", "NANO-M8", "NANO-M9", "NANO-M10"];

  it("passes three Focus Modules from two or three departments, and fails with three from one", () => {
    expect(failing(id, [...fixed, "BWMA", "BWMB", "CWMA"])).toEqual([]);
    expect(failing(id, [...fixed, "BWMA", "CWMA", "PWMA"])).toEqual([]);
    const areas = (codes: readonly string[]) => areaCheck(bundledCatalog(id), codes.map(planned), "standard")?.ok;
    expect(areas(["BWMA", "BWMB", "CWMA"])).toBe(true);
    expect(areas(["BWMA", "CWMA", "PWMA"])).toBe(true);
    expect(areas(["BWMA", "BWMB", "BWMC"])).toBe(false);
  });

  it("counts the thesis with 40 %, and neither Independent Studies nor the Master Seminar", () => {
    const transcript = [
      passed("NANO-M1", 1.0),
      passed("NANO-M7", 2.0),
      passed("NANO-M8"),
      passed("NANO-M9"),
      passed("NANO-M10", 1.3),
    ];
    // 0,4 · 1,3 + 0,6 · (9 · 1,0 + 6 · 2,0) / 15 = 0,52 + 0,6 · 1,4 = 1,36.
    expect(gradeOf(id, transcript)).toBe(1.36);
  });
});

it("share the Focus Modules between the two POs, three of them only under PO 2014", () => {
  const codes = (id: ProgrammeId) => bundledCatalog(id).modules.map((m) => m.code);
  const only2014 = codes("msc-nano-science-po2014").filter((c) => !codes("msc-nano-science-po2025").includes(c));
  expect(only2014).toEqual(["CWMD", "CWME", "PWMD"]);
});

describe("the Prüfungsordnung by study start", () => {
  it.each([
    // The last start under the old PO, the first under the new one, and the day after the old one's last.
    ["msc-chemie-po2012", "WS 2024/25", "SS 2025", "2028-11-01", "msc-chemie-po2025"],
    ["bsc-nano-science-po2018", "SS 2025", "WS 2025/26", "2030-10-01", "bsc-nano-science-po2025"],
    ["msc-nano-science-po2014", "SS 2025", "WS 2025/26", "2028-10-01", "msc-nano-science-po2025"],
  ] as const)("%s until a start in %s, its successor from %s and after %s", (old, last, first, after, next) => {
    const family = familyOf(old);
    if (!family) throw new Error(old);
    expect(defaultPo(family, last, "2027-01-02")).toBe(old);
    expect(poChoices(family, last, "2027-01-02").map((po) => po.id)).toEqual([next, old]);
    expect(defaultPo(family, first, "2027-01-02")).toBe(next);
    expect(poChoices(family, last, after).map((po) => po.id)).toEqual([next]);
  });
});
