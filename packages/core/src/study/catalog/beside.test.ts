/**
 * Blocks the other subject settles, in the bundled catalogs: NwT under PO 2025 and PO 2015, Informatik and the languages beside
 * each kind of second subject, from either side, against the ordinances' sentences; what a student stored for a module that no longer
 * applies stays. Students are invented.
 */
import { describe, expect, it } from "vitest";
import { catalogIssues } from "../rules/check";
import type { ModuleState } from "../plan/status";
import { ectsSummary } from "../rules/ects";
import { trackRules } from "../rules/track";
import type { ProgrammeCatalog, TrackRules } from "../rules/types";
import { profile, studyData } from "../testFixtures";
import { studyProgress } from "../view/progress";
import { catalogOf } from "./degree";
import { bundledCatalog, PROGRAMMES } from "./registry";

const nwt = "bed-nwt-po2025";
const nwt2015 = "bed-nwt-po2015";
const informatik = "bed-informatik-po2021";
const italienisch = "bed-italienisch-po2022";
const ELECTIVES = ["ITA_BE_L III", "ITA_BE_S III K", "ITA_BE_S III", "ITA_BE_L III K"];
const BOTH = "Fachwissenschaftlicher Einstieg und Wahlpflichtmodule";
const SPANISH = ["SPA_BA_VT_L", "SPA_BA_VT_S"];
const beside = (id: string, other?: string) => catalogOf({ programme: id, parts: other ? [id, other] : [id] });
/** Name and pool of the part's own block, by track, whichever place the part has in the degree. */
const blockOf = (catalog: ProgrammeCatalog, part: string, id: string) =>
  Object.values(catalog.rules).map((rules) => {
    const index = catalog.composition?.parts.findIndex((p) => p.id === part) ?? 0;
    const block = rules.blocks.find((b) => b.id === (index === 0 ? id : `${part}:${id}`));
    const pool = block?.pool;
    return [block?.name, pool?.kind, ...(pool && "codes" in pool ? pool.codes : [])];
  });
const same = (catalog: ProgrammeCatalog, value: unknown) => catalog.tracks.map(() => value);
const science = (...numbers: number[]) => numbers.map((n) => `NWT15-BNWT0${n}`);

describe.each([
  // BT § 3 Abs. 2 S. 3-5 (AmtlBek 9/2025, S. 184); Mathematik and Informatik: handbook of PO 2025, "besondere Fächerkombinationen".
  [nwt, "bed-physik-po2025", "mathematics", ["Ersatzmodul für Mathematik", "modules", "BNWTE1"]],
  [nwt, "bed-physik-po2025", "physics", ["Ersatzmodul für Physik", "modules", "BNWTE2"]],
  [nwt, "bed-chemie-po2025", "mathematics", ["Mathematik", "modules", "BNWT02"]],
  [nwt, "bed-chemie-po2025", "physics", ["Physik oder Ersatzmodul", "choose", "BNWT03", "BNWTE3"]],
  [nwt, "bed-deutsch-po2022", "mathematics", ["Mathematik", "modules", "BNWT02"]],
  [nwt, "bed-deutsch-po2022", "physics", ["Physik", "modules", "BNWT03"]],
  [nwt, "bed-mathematik-po2026", "mathematics", ["Ersatzmodul für Mathematik", "modules", "BNWTE2"]],
  [nwt, "bed-mathematik-po2026", "physics", ["Physik", "modules", "BNWT03"]],
  [nwt, informatik, "mathematics", ["Ersatzmodul für Mathematik", "modules", "BNWTE2"]],
  // BT § 3 Abs. 2 S. 3 (AmtlBek 15/2015, S. 565): three sciences, never the other subject.
  [nwt2015, "bed-biologie-po2015", "sciences", ["Naturwissenschaften", "modules", ...science(2, 3, 4)]],
  [nwt2015, "bed-geographie-po2021", "sciences", ["Naturwissenschaften", "modules", ...science(1, 2, 4)]],
  [nwt2015, "bed-physik-po2015", "sciences", ["Naturwissenschaften", "modules", ...science(1, 2, 3)]],
  // With Chemie, physics may count there; NwT then takes a replacement (handbook of PO 2015, 1.2.D).
  [nwt2015, "bed-chemie-po2015", "sciences", ["Naturwissenschaften", "modules", ...science(1, 3)]],
  [nwt2015, "bed-chemie-po2015", "physics", ["Physik oder Ersatzleistung", "choose", ...science(4), "NWT-ERSATZ"]],
  [nwt2015, "bed-deutsch-po2015", "sciences", ["Naturwissenschaften: 3 aus 4", "choose", ...science(1, 2, 3, 4)]],
  // BT § 3 Abs. 2 S. 3, 4 (AmtlBek 10/2021, S. 325).
  [informatik, "bed-mathematik-po2018", "mathematics", ["Ausgleichsmodul Mathematik", "modules", "INFL10"]],
  [informatik, "bed-physik-po2025", "mathematics", ["Ausgleichsmodul Mathematik", "modules", "INFL10"]],
  [informatik, nwt, "mathematics", ["Mathematik für Informatik 1", "modules", "INFM1010"]],
  // BT § 3 Abs. 2 S. 5 (AmtlBek 8/2022, S. 289): only beside another Romance language may FWE be taken there instead.
  [italienisch, "bed-latein-po2015", "entry", ["Fachwissenschaftlicher Einstieg", "modules", "ITA_BE_FWE"]],
  [italienisch, "bed-latein-po2015", "electives", ["Wahlpflichtmodule", "choose", ...ELECTIVES]],
  [italienisch, "bed-franzoesisch-po2022", "electives", [BOTH, "choose", "ITA_BE_FWE", ...ELECTIVES]],
  [italienisch, "bed-spanisch-po2022", "electives", [BOTH, "choose", "ITA_BE_FWE", ...ELECTIVES]],
  // Handbook of the B.Ed. Griechisch (31.01.2020), LAT-GRI-BE-1: with Latein, 6 CP of Altertumswissenschaften for the shared one.
  [
    "bed-griechisch-po2015",
    "bed-latein-po2015",
    "introduction",
    ["Altertumswissenschaften statt des Einführungsmoduls", "own"],
  ],
])("%s beside %s", (id, other, block, expected) => {
  it(`has in ${block}: ${expected.join(" ")}, as first and as second subject`, () => {
    for (const catalog of [beside(id, other), beside(other, id)])
      expect(blockOf(catalog, id, block)).toEqual(same(catalog, expected));
  });
});

describe.each([
  // BT Nebenfach Spanisch 2022, § 3 Abs. 2: beside a Romance Hauptfach both Vertiefungen, else the Einstieg and one of them.
  [
    "nf-spanisch-po2022",
    "hf-franzoesisch-po2022",
    "electives",
    ["Individuelle Vertiefung: beide Module", "modules", ...SPANISH],
  ],
  [
    "nf-spanisch-po2022",
    "hf-allgemeine-rhetorik-po2026",
    "entry",
    ["Fachwissenschaftlicher Einstieg", "modules", "SPA_BA_FWE"],
  ],
  [
    "nf-spanisch-po2022",
    "hf-allgemeine-rhetorik-po2026",
    "electives",
    ["Individuelle Vertiefung: eins aus zwei", "choose", ...SPANISH],
  ],
  // BT B.A. Latein and Griechisch 2020, § 3 Abs. 3: beside the other language 9 CP of choice for the shared Einführungsmodul.
  ["nf-latein-po2020", "hf-griechisch-po2020", "introduction", ["Wahlmodul statt des Einführungsmoduls", "own"]],
  ["nf-griechisch-po2020", "hf-latein-po2020", "introduction", ["Wahlmodul statt des Einführungsmoduls", "own"]],
])("Nebenfach %s beside %s", (id, other, block, expected) => {
  it(`has in ${block}: ${expected.join(" ")}`, () => {
    const degree = beside(other, id);
    expect(blockOf(degree, id, block)).toEqual(same(degree, expected));
  });
});

describe("a block the other subject settles", () => {
  it("keeps the choice without a second subject, alone and with 'Mein Fach fehlt'", () => {
    for (const [id, block] of [
      [nwt, "mathematics"],
      [nwt, "physics"],
      [nwt2015, "sciences"],
      [informatik, "mathematics"],
      [italienisch, "electives"],
    ] as const)
      for (const catalog of [beside(id), bundledCatalog(id)])
        for (const [, kind] of blockOf(catalog, id, block)) expect(kind, id).toBe("choose");
  });

  it("names its modules in the plan, one over two semesters where the plan spreads the block", () => {
    const plan = (id: string, other: string, codes: readonly string[]) =>
      trackRules(beside(id, other), "open").modelPlan.flatMap((e) =>
        e.kind === "module" && codes.includes(e.code) ? [[e.code, e.studySemester, e.ects]] : [],
      );
    expect(plan(nwt, "bed-physik-po2025", ["BNWT02", "BNWT03", "BNWTE1", "BNWTE2", "BNWTE3"])).toEqual([
      ["BNWTE1", 1, 6],
      ["BNWTE2", 1, 3],
      ["BNWTE2", 2, 3],
    ]);
    expect(plan(nwt2015, "bed-physik-po2015", science(1, 2, 3, 4))).toEqual([
      ["NWT15-BNWT01", 1, 6],
      ["NWT15-BNWT02", 1, 6],
      ["NWT15-BNWT03", 1, 3],
      ["NWT15-BNWT03", 2, 3],
    ]);
    expect(plan(informatik, "bed-physik-po2025", ["INFM1010", "INFL10"])).toEqual([["INFL10", 3, 9]]);
    expect(plan(italienisch, "bed-latein-po2015", ["ITA_BE_FWE"])).toEqual([
      ["ITA_BE_FWE", 1, 4],
      ["ITA_BE_FWE", 2, 2],
    ]);
  });

  it("fills the slots of a module only the replaced block held, and starts none before its own semester", () => {
    const spanish = (other: string) =>
      trackRules(beside(other, "nf-spanisch-po2022"), "open").modelPlan.flatMap((e) =>
        e.kind === "module" && /^SPA_BA_(FWE|VT)/.test(e.code) ? [[e.code, e.studySemester, e.ects]] : [],
      );
    expect(spanish("hf-allgemeine-rhetorik-po2026").map(([code]) => code)).toEqual(["SPA_BA_FWE", "SPA_BA_FWE"]);
    const both = spanish("hf-franzoesisch-po2022");
    expect(new Set(both.map(([code]) => code))).toEqual(new Set(SPANISH));
    expect(both.reduce((sum, [, , ects]) => sum + Number(ects), 0)).toBe(12);
    const from = new Map(bundledCatalog("nf-spanisch-po2022").modules.map((m) => [m.code, m.recommendedSemester]));
    for (const [code, semester] of both)
      expect(Number(semester), String(code)).toBeGreaterThanOrEqual(from.get(String(code)) ?? 0);
  });

  it("leaves no variant in a degree with both subjects known, so no part's block id is there twice", () => {
    for (const [id, other] of [
      ["hf-franzoesisch-po2022", "nf-spanisch-po2022"],
      // Rhetorik settles nothing in Latein: the block stays as it is, without the variant for Griechisch.
      ["hf-allgemeine-rhetorik-po2026", "nf-latein-po2020"],
    ] as const) {
      const catalog = beside(id, other);
      expect(catalogIssues(catalog)).toEqual([]);
      expect(trackRules(catalog, "open").blocks.filter((b) => b.beside)).toEqual([]);
    }
  });

  it("puts the modules into the student's semesters unasked, none left to choose", () => {
    const catalog = beside(nwt, "bed-physik-po2025");
    const [first] = studyProgress(
      studyData({ catalog, profile: profile({ studyStart: "WS 2026/27" }) }),
      "2026-12-14",
    ).semesters;
    const own = (codes: readonly string[]) => codes.filter((code) => code.startsWith("BNWT"));
    expect(own(first?.modules.map((m) => m.code) ?? [])).toEqual(["BNWT01", "BNWTE1", "BNWTE2"]);
    expect(own(first?.choosable ?? [])).toEqual([]);
  });

  it("keeps what the student stored for a module that no longer applies, outside the blocks' ECTS", () => {
    const catalog = beside(nwt, "bed-physik-po2025");
    const data = studyData({
      catalog,
      profile: profile({ studyStart: "WS 2026/27" }),
      modules: [
        { code: "BNWT02", status: "passed", grade: 1.3, plannedSemester: "WS 2026/27" },
        { code: "BNWTE1", status: "passed", grade: 2.0, plannedSemester: "WS 2026/27" },
      ],
    });
    expect(catalog.modules.some((m) => m.code === "BNWT02")).toBe(true);
    const row = studyProgress(data, "2027-05-01").semesters[0]?.modules.find((m) => m.code === "BNWT02");
    expect(row?.status).toBe("passed");
    expect(ectsSummary(data, "2027-05-01").earned).toBe(6);
  });

  const passed = (codes: readonly string[]): ModuleState[] => codes.map((code) => ({ code, status: "passed" }));
  /** Every block of the part short of its ECTS with these modules passed. */
  const short = (id: string, other: string, codes: readonly string[]) => {
    const data = studyData({ catalog: beside(id, other), profile: profile(), modules: passed(codes) });
    const own = new Set(bundledCatalog(id).modules.map((m) => m.code));
    const blocks = trackRules(data.catalog, "open").blocks.filter(
      ({ pool }) =>
        "codes" in pool && pool.codes.some((code) => own.has(code)) && !pool.codes.some((c) => /BA$/.test(c)),
    );
    const counted = ectsSummary(data, "2027-05-01").blocks;
    return blocks.flatMap(({ id: block }) => {
      const row = counted.find((b) => b.block === block);
      return row && row.earned < row.min ? [block] : [];
    });
  };
  const italian = ["L I", "L II", "S I", "S II", "P I", "P II", "P III", "FD", "L III", "S III"].map(
    (c) => `ITA_BE_${c}`,
  );

  it("is short without Italienisch's FWE beside Latein, and full beside Französisch, where FWE may be taken", () => {
    expect(short(italienisch, "bed-latein-po2015", italian)).toEqual(["entry"]);
    expect(short(italienisch, "bed-latein-po2015", [...italian, "ITA_BE_FWE"])).toEqual([]);
    expect(short(italienisch, "bed-franzoesisch-po2022", italian)).toEqual([]);
  });

  it("is full with the replacement where a student of NwT (PO 2015) and Chemie counts physics in Chemie", () => {
    const rest = [...science(1, 3, 5, 6, 7, 8, 9), "NWT15-BNWT10"];
    expect(short(nwt2015, "bed-chemie-po2015", rest)).toEqual(["physics"]);
    expect(short(nwt2015, "bed-chemie-po2015", [...rest, "NWT-ERSATZ"])).toEqual([]);
    expect(
      short(nwt2015, "bed-chemie-po2015", [...science(1, 4, 5, 6, 7, 8, 9), "NWT15-BNWT10", "NWT-ERSATZ"]),
    ).toEqual(["sciences"]);
  });

  it("asks no retake of a failed module that no longer applies, and still of one that does", () => {
    const forecast = (code: string) =>
      studyProgress(
        studyData({
          catalog: beside(nwt, "bed-physik-po2025"),
          profile: profile({ studyStart: "WS 2024/25" }),
          modules: [{ code, status: "failed" }],
        }),
        "2027-05-01",
      ).journey.forecast;
    expect(forecast("BNWT02").kind).toBe("regular");
    expect(forecast("BNWTE1")).toMatchObject({ kind: "behind", cause: "retake", semestersNeeded: 7 });
    // The thesis is one track's while the student hasn't chosen where to write it.
    expect(forecast("NWT-BA")).toMatchObject({ kind: "behind", cause: "retake" });
  });

  it("names only subjects the app has", () => {
    const subjects = new Set(PROGRAMMES.flatMap((p) => p.part?.subject ?? []));
    const named = PROGRAMMES.filter((p) => p.part).flatMap((p) =>
      Object.values(bundledCatalog(p.id).rules).flatMap((rules) =>
        rules.blocks.flatMap((b) => (b.beside ?? []).flatMap((variant) => variant.subjects ?? [])),
      ),
    );
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((subject) => !subjects.has(subject))).toEqual([]);
  });

  it("is checked in every variant: modules the catalog has, with the block's ECTS", () => {
    const catalog = bundledCatalog(nwt);
    const broken = (codes: readonly string[]): ProgrammeCatalog => ({
      ...catalog,
      rules: Object.fromEntries(
        Object.entries(catalog.rules).map(([track, rules]): [string, TrackRules] => [
          track,
          {
            ...rules,
            blocks: rules.blocks.map((b) =>
              b.id === "physics"
                ? { ...b, beside: [{ subjects: ["physik"], blocks: [{ ...b, pool: { kind: "modules", codes } }] }] }
                : b,
            ),
          },
        ]),
      ),
    });
    expect(catalogIssues(catalog)).toEqual([]);
    expect(catalogIssues(broken(["BNWT99"]))).toContain("beside physik: withThesis: physics: unknown module BNWT99");
    expect(catalogIssues(broken(["BNWT05"]))).toContain(
      "beside physik: withThesis: physics: compulsory modules give 3 ECTS",
    );
  });
});
