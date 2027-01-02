/**
 * The catalogs of Molekulare Medizin, Biomedical Technologies, the neuroscience Masters, Neurobiology and Pharmaceutical Sciences
 * and Technologies with invented students: a complete plan passes, a typical mistake fails, a small transcript gives the
 * Gesamtnote worked out by hand, and the study start finds the Prüfungsordnung.
 */
import { describe, expect, it } from "vitest";
import { bundledCatalog, type ProgrammeId } from "../catalog/registry";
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
const failing = (id: ProgrammeId, modules: readonly ModuleState[]) => {
  const check = planCheck(bundledCatalog(id), modules, [], "standard");
  const open = check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
  return check.ok ? [] : open.length ? open : ["sum"];
};
const complete = (id: ProgrammeId, codes: readonly string[]) =>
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
const gradeOf = (id: ProgrammeId, transcript: readonly ModuleState[]) =>
  overallGrade(bundledCatalog(id), transcript, "standard", []).grade;
const moduleCodes = (id: ProgrammeId, block: string) => {
  const pool = bundledCatalog(id).rules.standard?.blocks.find((b) => b.id === block)?.pool;
  if (pool?.kind !== "modules") throw new Error(`${id} ${block}`);
  return pool.codes;
};

const ALL = [
  "bsc-molekulare-medizin-po2023",
  "bsc-molekulare-medizin-po2017",
  "msc-molekulare-medizin-po2017",
  "msc-biomedical-technologies-po2024",
  "msc-cellular-and-molecular-neuroscience-po2023",
  "msc-computational-neuroscience-po2023",
  "msc-neural-and-behavioural-sciences-po2023",
  "msc-neurobiology-po2024",
  "msc-pharmaceutical-sciences-and-technologies-po2013",
] as const satisfies readonly ProgrammeId[];

it("are consistent catalogs", () => {
  for (const id of ALL) expect(catalogIssues(bundledCatalog(id)), id).toEqual([]);
});

it("start every module of the plan in a term it is offered in", () => {
  for (const id of ALL)
    for (const { code, offered, recommendedSemester } of bundledCatalog(id).modules)
      if (offered.length) expect(offered, `${id} ${code}`).toContain(recommendedSemester % 2 ? "winter" : "summer");
});

describe("B.Sc. Molekulare Medizin", () => {
  const plan = (id: ProgrammeId, free: string, electives: readonly string[]) => [
    ...["compulsory", "abroad", "uebk", "project", "thesis"].flatMap((block) => moduleCodes(id, block)),
    free,
    ...electives,
  ];
  const po2023 = (electives: readonly string[]) => plan("bsc-molekulare-medizin-po2023", "MM-39", electives);
  const po2017 = (electives: readonly string[]) => plan("bsc-molekulare-medizin-po2017", "MM17-31", electives);

  it("PO 2023: is complete with 12 CP of electives, the year abroad and the free CP, and not without one of them", () => {
    const whole = po2023(["MM-WPM 1", "BIO-4365"]);
    expect(complete("bsc-molekulare-medizin-po2023", whole)).toBe(true);
    for (const missing of ["BIO-4365", "MM-23.2", "MM-39", "MM-30.1"])
      expect(
        complete(
          "bsc-molekulare-medizin-po2023",
          whole.filter((code) => code !== missing),
        ),
        missing,
      ).toBe(false);
  });

  it("PO 2017: wants 6 ECTS from each of the two elective areas", () => {
    const id = "bsc-molekulare-medizin-po2017";
    expect(complete(id, po2017(["MM17-WPM 1", "MM17-WPM 9"]))).toBe(true);
    expect(complete(id, po2017(["MM17-WPM 1", "MM17-WPM 2", "MM17-WPM 3"]))).toBe(false);
  });

  it("weights every graded module by its CP, never the year abroad", () => {
    const grades = (prefix: string) => [
      passed(`${prefix}-1`, 1.0),
      passed(`${prefix}-2`, 1.7),
      passed(`${prefix}-23.1`, 4.0),
      passed(`${prefix}-30.2`, 1.3),
    ];
    // (9 · 1,0 + 6 · 1,7 + 12 · 1,3) / 27 = 34,8 / 27 = 1,2888…, cut to 1,28.
    expect(gradeOf("bsc-molekulare-medizin-po2023", grades("MM"))).toBe(1.28);
    expect(gradeOf("bsc-molekulare-medizin-po2017", grades("MM17"))).toBe(1.28);
    // The elective WPM 17 is graded: (34,8 + 3 · 3,0) / 30 = 1,46.
    expect(gradeOf("bsc-molekulare-medizin-po2017", [...grades("MM17"), passed("MM17-WPM 17", 3.0)])).toBe(1.46);
  });
});

describe("M.Sc. Molekulare Medizin", () => {
  const id = "msc-molekulare-medizin-po2017";
  const rest = ["MMM-4", "MMM-5"];

  it("passes two lectures and a rotation A and B, and fails with two rotations of one kind", () => {
    expect(failing(id, ["MMM-1.1", "MMM-1.3", "MMM-2.1", "MMM-3.2", ...rest].map(planned))).toEqual([]);
    expect(failing(id, ["MMM-1.1", "MMM-1.3", "MMM-2.1", "MMM-2.2", ...rest].map(planned))).toContain("rotationB");
  });

  it("weights thesis and modules by their ECTS", () => {
    // (3 · 1,0 + 12 · 1,3 + 27 · 1,0) / 42 = 45,6 / 42 = 1,0857…, cut to 1,08.
    expect(gradeOf(id, [passed("MMM-1.1", 1.0), passed("MMM-2.1", 1.3), passed("MMM-5", 1.0)])).toBe(1.08);
  });
});

describe("M.Sc. Biomedical Technologies", () => {
  const id = "msc-biomedical-technologies-po2024";
  const area = (n: number) => [`BMT-S${n}V`, `BMT-S${n}P`, `BMT-S${n}PWE`].map(planned);
  const fixed = ["BMT-M1", "BMT-M2", "BMT-M3", "BMT-M4", "BMT-MT"].map(planned);

  it("passes two whole Specialization Areas and 12 CP of electives, among them the third area's lecture", () => {
    expect(failing(id, [...fixed, ...area(1), ...area(2), planned("BMT-E4ST"), planned("BMT-E6ST")])).toEqual([]);
    const lecture: ModuleState = { ...planned("BMT-S3V"), countsIn: "electives" };
    expect(failing(id, [...fixed, ...area(1), ...area(2), lecture, planned("BMT-E4ST")])).toEqual([]);
  });

  it("fails with an area left incomplete", () => {
    const half = [...area(1), planned("BMT-S2V"), planned("BMT-S2P"), planned("BMT-S3PWE")];
    expect(areaCheck(bundledCatalog(id), half, "standard")?.ok).toBe(false);
    expect(areaCheck(bundledCatalog(id), [...area(1), ...area(3)], "standard")?.ok).toBe(true);
  });

  it("weights every graded module by its CP", () => {
    // (6 · 1,3 + 9 · 2,0 + 30 · 1,0) / 45 = 55,8 / 45 = 1,24; the report on MRI is passed or failed only.
    const transcript = [passed("BMT-M1", 1.3), passed("BMT-S1P", 2.0), passed("BMT-E15", 4.0), passed("BMT-MT", 1.0)];
    expect(gradeOf(id, transcript)).toBe(1.24);
  });
});

describe.each([
  ["msc-cellular-and-molecular-neuroscience-po2023", "CM", 11, ["CM01", "CM02"]],
  ["msc-computational-neuroscience-po2023", "CN", 12, ["CN01", "CN07"]],
  ["msc-neural-and-behavioural-sciences-po2023", "NB", 11, ["NB04", "NB01"]],
] as const)("%s", (id, letters, count, [six, nine]) => {
  const codes = Array.from({ length: count }, (_, index) => `${letters}${String(index + 1).padStart(2, "0")}`);

  it("is complete with every module only", () => {
    expect(complete(id, codes)).toBe(true);
    for (const missing of codes)
      expect(
        complete(
          id,
          codes.filter((code) => code !== missing),
        ),
        missing,
      ).toBe(false);
  });

  it("counts the thesis with 25 %, and neither the free electives nor the RCR course", () => {
    const [free = "", rcr = ""] = codes.slice(-4, -2);
    const transcript = [
      passed(six, 1.3),
      passed(nine, 2.0),
      passed(free, 4.0),
      passed(rcr),
      passed(`${letters}${count}`, 1.0),
    ];
    // 0,25 · 1,0 + 0,75 · (6 · 1,3 + 9 · 2,0) / 15 = 0,25 + 0,75 · 1,72 = 1,54.
    expect(gradeOf(id, transcript)).toBe(1.54);
  });
});

it("doubles the Master's Thesis of Neurobiology and leaves the ungraded animal course out", () => {
  const transcript = [passed("NEU-001", 1.3), passed("NEU-003", 4.0), passed("NEU-005", 2.0), passed("NEU-100", 1.0)];
  // (9 · 1,3 + 12 · 2,0 + 2 · 30 · 1,0) / (9 + 12 + 60) = 95,7 / 81 = 1,1814….
  expect(gradeOf("msc-neurobiology-po2024", transcript)).toBe(1.18);
});

describe("M.Sc. Pharmaceutical Sciences and Technologies", () => {
  const id = "msc-pharmaceutical-sciences-and-technologies-po2013";
  const fixed = ["PST-M1", "PST-M2", "PST-M3", "PST-M4", "PST-M17"];

  it("passes 30 CP of Vertiefung, and fails with 24 or 36", () => {
    expect(failing(id, [...fixed, "PST-M5", "PST-M9", "PST-M15"].map(planned))).toEqual([]);
    expect(failing(id, [...fixed, "PST-M5", "PST-M15", "PST-M16"].map(planned))).toEqual(["vertiefung"]);
    expect(failing(id, [...fixed, "PST-M5", "PST-M9", "PST-M12"].map(planned))).toEqual(["vertiefung"]);
  });

  it("counts the thesis module with 40 %", () => {
    // 0,4 · 1,0 + 0,6 · (15 · 1,3 + 12 · 2,0) / 27 = 0,4 + 0,6 · 1,6111… = 1,3666…, cut to 1,36.
    expect(gradeOf(id, [passed("PST-M1", 1.3), passed("PST-M5", 2.0), passed("PST-M17", 1.0)])).toBe(1.36);
  });
});

it("B.Sc. Molekulare Medizin: PO 2017 until a start in SS 2023, PO 2023 from WS 2023/24 and for everyone after 30.09.2030", () => {
  const family = familyOf("bsc-molekulare-medizin-po2017");
  if (!family) throw new Error("no family");
  const [old, next] = ["bsc-molekulare-medizin-po2017", "bsc-molekulare-medizin-po2023"];
  expect(defaultPo(family, "SS 2023", "2027-01-02")).toBe(old);
  expect(defaultPo(family, "WS 2023/24", "2027-01-02")).toBe(next);
  expect(poChoices(family, "SS 2023", "2030-09-30").map((po) => po.id)).toEqual([next, old]);
  expect(poChoices(family, "SS 2023", "2030-10-01").map((po) => po.id)).toEqual([next]);
});
