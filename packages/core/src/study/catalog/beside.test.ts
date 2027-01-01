/**
 * Blocks the other subject settles, in the bundled Lehramt catalogs: NwT under PO 2025 and PO 2015 and Informatik beside each
 * kind of second subject, from either side, against the ordinances' sentences; what a student stored for a module that no longer
 * applies stays. Students are invented.
 */
import { describe, expect, it } from "vitest";
import { catalogIssues } from "../rules/check";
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
  [nwt2015, "bed-chemie-po2015", "sciences", ["Naturwissenschaften", "choose", ...science(1, 3, 4)]],
  [nwt2015, "bed-deutsch-po2015", "sciences", ["Naturwissenschaften: 3 aus 4", "choose", ...science(1, 2, 3, 4)]],
  // BT § 3 Abs. 2 S. 3, 4 (AmtlBek 10/2021, S. 325).
  [informatik, "bed-mathematik-po2018", "mathematics", ["Ausgleichsmodul Mathematik", "modules", "INFL10"]],
  [informatik, "bed-physik-po2025", "mathematics", ["Ausgleichsmodul Mathematik", "modules", "INFL10"]],
  [informatik, nwt, "mathematics", ["Mathematik für Informatik 1", "modules", "INFM1010"]],
])("%s beside %s", (id, other, block, expected) => {
  it(`has in ${block}: ${expected.join(" ")}, as first and as second subject`, () => {
    for (const catalog of [beside(id, other), beside(other, id)])
      expect(blockOf(catalog, id, block)).toEqual(same(catalog, expected));
  });
});

describe("a block the other subject settles", () => {
  it("keeps the choice without a second subject, alone and with 'Mein Fach fehlt'", () => {
    for (const [id, block] of [
      [nwt, "mathematics"],
      [nwt, "physics"],
      [nwt2015, "sciences"],
      [informatik, "mathematics"],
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
                ? { ...b, beside: [{ subjects: ["physik"], name: "Physik", pool: { kind: "modules", codes } }] }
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
