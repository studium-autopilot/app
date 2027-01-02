/**
 * Klassische Archäologie and Musikwissenschaft with invented students: a complete plan passes, a typical mistake fails, and a
 * transcript gives the grade worked out by hand, also composed with the other's Nebenfach.
 */
import { describe, expect, it } from "vitest";
import hfKla12Json from "../../../data/catalogs/hf-klassische-archaeologie-po2012.json";
import hfKla21Json from "../../../data/catalogs/hf-klassische-archaeologie-po2021.json";
import hfMuwJson from "../../../data/catalogs/hf-musikwissenschaft-po2020.json";
import maKlaJson from "../../../data/catalogs/ma-klassische-archaeologie-po2021.json";
import maMuwJson from "../../../data/catalogs/ma-musikwissenschaft-po2017.json";
import nfKla12Json from "../../../data/catalogs/nf-klassische-archaeologie-po2012.json";
import nfKla21Json from "../../../data/catalogs/nf-klassische-archaeologie-po2021.json";
import nfMuwJson from "../../../data/catalogs/nf-musikwissenschaft-po2020.json";
import { AKU_2012 } from "../catalog/frames/aku2012";
import { catalogOf, partOptions } from "../catalog/degree";
import { defaultPo, familyOf, poChoices } from "../catalog/poChoice";
import { withdrawalDeadline } from "../regulations/examDates";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { catalogIssues } from "./check";
import { completePlan, outOfTerm, ownCourses, transcript, unmet, withAdditional } from "./completePlans";
import { overallGrade } from "./grade";
import type { ProgrammeCatalog } from "./types";

const load = (json: unknown) => json as ProgrammeCatalog;
const [hfKla12, hfKla21, hfMuw, maKla, maMuw] = [hfKla12Json, hfKla21Json, hfMuwJson, maKlaJson, maMuwJson].map(
  load,
) as [ProgrammeCatalog, ProgrammeCatalog, ProgrammeCatalog, ProgrammeCatalog, ProgrammeCatalog];
const [nfKla12, nfKla21, nfMuw] = [nfKla12Json, nfKla21Json, nfMuwJson].map(load) as [
  ProgrammeCatalog,
  ProgrammeCatalog,
  ProgrammeCatalog,
];
const TODAY = "2027-01-02";
const grade = (catalog: ProgrammeCatalog, states: ReturnType<typeof transcript>, track = "standard") =>
  overallGrade(catalog, states, track).grade;

const KLA_21 = transcript(
  ["KLA-BA-01", 1.7],
  ["KLA-BA-02", 2.0],
  ["KLA-BA-03", 2.3],
  ["KLA-BA-04", 1.3],
  ["KLA-BA-05", 2.0],
  ["KLA-BA-06", 1.0],
  ["KLA-BA-07-B", 3.0],
  ["KLA-BA-08", 1.7],
  ["KLA-BA-09", 2.3],
  ["KLA-BA-10", 1.3],
  ["KLA-BA-11", 4.0],
);
const MUW_NF = transcript(
  ["MUW-BA-01"],
  ["MUW-BA-03", 2.0],
  ["MUW-BA-05-NF", 1.7],
  ["MUW-BA-06", 2.3],
  ["MUW-BA-07-NF", 1.3],
  ["MUW-BA-08", 2.7],
);

describe("every model plan", () => {
  it("begins no module in a term it isn't offered in", () => {
    for (const catalog of [hfKla12, hfKla21, hfMuw, maKla, maMuw, nfKla12, nfKla21, nfMuw])
      expect(outOfTerm(catalog), catalog.id).toEqual([]);
  });
});

describe("Klassische Archäologie", () => {
  it("takes Klassische Philologie or Latein since the PO 2021, never both, and the smaller module of both under the PO 2012", () => {
    expect(unmet(hfKla21, completePlan(hfKla21, "standard", "KLA-BA-07-A"))).toEqual([]);
    expect(unmet(hfKla21, completePlan(hfKla21, "standard"))).toEqual([["importPhilology", "under"]]);
    expect(unmet(hfKla21, completePlan(hfKla21, "standard", "KLA-BA-07-A", "KLA-BA-07-B"))).toEqual([
      ["importPhilology", "over"],
    ]);
    expect(unmet(hfKla12, completePlan(hfKla12, "standard"))).toEqual([]);
    for (const nf of [nfKla12, nfKla21]) {
      expect(unmet(nf, completePlan(nf, "standard")), nf.id).toEqual([]);
      const plan = withAdditional(completePlan(nf, "standard"), "KLA-BA-09");
      expect(unmet(nf, plan), nf.id).toEqual([["compulsory", "under"]]);
    }
  });

  it("weighs the Bachelorarbeit 25 % and leaves the berufsfeldorientierten Module out of the Fachnote", () => {
    // 0,25 · 1,3 + 0,75 · (9 · 14,3 + 12 · 3,0) / 84 = 0,325 + 0,75 · 164,7 / 84 = 1,7955…, cut to 1,79.
    expect(grade(hfKla21, KLA_21)).toBe(1.79);
    // PO 2012: module 7 has 9 CP and module 8 has 12: 0,325 + 0,75 · (9 · 15,6 + 12 · 1,7) / 84 = 1,7607…, cut to 1,76.
    const codes: Record<string, string> = { "KLA-BA-07-B": "KLA-BA-07", "KLA-BA-08": "KLA-BA-08-2012" };
    const po12 = KLA_21.map((state) => ({ ...state, code: codes[state.code] ?? state.code }));
    expect(grade(hfKla12, po12)).toBe(1.76);
    // Nebenfach: (1,7 + 2,0 + 2,3 + 2,0 + 1,0 + 2,3) / 6 = 1,8833…
    for (const nf of [nfKla12, nfKla21]) expect(grade(nf, KLA_21), nf.id).toBe(1.88);
  });

  it("asks a student who began before WS 2021/22 which version is theirs, and nobody else", () => {
    for (const part of ["hf", "nf"]) {
      const family = familyOf(`${part}-klassische-archaeologie-po2021`);
      const choices = (start: "SS 2021" | "WS 2021/22") =>
        family && poChoices(family, start, TODAY).map((p) => p.po.name);
      expect(choices("SS 2021")).toEqual(["PO 2021", "PO 2012"]);
      expect(choices("WS 2021/22")).toEqual(["PO 2021"]);
      expect(family && defaultPo(family, "SS 2021", TODAY)).toBe(`${part}-klassische-archaeologie-po2012`);
    }
  });

  it("lets a master's student take a Profillinie instead of Importmodul and Praxis", () => {
    expect(unmet(maKla, completePlan(maKla, "standard"))).toEqual([]);
    for (const track of ["museum", "digital"]) {
      expect(unmet(maKla, completePlan(maKla, track, "KLA-MA-19"), track), track).toEqual([]);
      expect(unmet(maKla, completePlan(maKla, track), track), track).toEqual([["culturalContact", "under"]]);
    }
    const shared = [
      ["KLA-MA-15", 1.7],
      ["KLA-MA-16", 2.0],
      ["KLA-MA-17", 1.3],
      ["KLA-MA-18", 2.3],
    ] as const;
    const standard = transcript(...shared, ["KLA-MA-19", 1.7], ["KLA-MA-20"], ["KLA-MA-21", 1.0], ["KLA-MA-23", 1.3]);
    // 0,325 + 0,75 · (15 · 3,0 + 12 · 7,0) / 78 = 0,325 + 1,2403… = 1,5653…; BT § 13 Abs. 1 keeps one decimal.
    expect(grade(maKla, standard)).toBe(1.5);
    const museum = transcript(
      ...shared,
      ["MA-MuSa-01", 2.0],
      ["MA-MuSa-02", 1.7],
      ["MA-MuSa-03", 1.0],
      ["KLA-MA-23", 1.3],
    );
    // 0,325 + 0,75 · (15 · 3,0 + 12 · 6,0 + 9 · 3,0) / 84 = 0,325 + 1,2857… = 1,6107…
    expect(grade(maKla, museum, "museum")).toBe(1.6);
  });
});

describe("Musikwissenschaft", () => {
  it("needs 21 CP of überfachliche Kompetenzen in the Hauptfach, and none of its own in the Nebenfach", () => {
    const own = ownCourses({ keySkills: 21 });
    expect(unmet(hfMuw, completePlan(hfMuw, "standard"), "standard", own)).toEqual([]);
    expect(unmet(hfMuw, completePlan(hfMuw, "standard"))).toEqual([["keySkills", "under"]]);
    expect(unmet(nfMuw, completePlan(nfMuw, "standard"))).toEqual([]);
    expect(unmet(nfMuw, withAdditional(completePlan(nfMuw, "standard"), "MUW-BA-02-NF"))).toEqual([
      ["ungraded", "under"],
    ]);
  });

  it("weighs MUW-BA-09 a quarter and the Bachelorarbeit three quarters of the 30 %", () => {
    const hf = transcript(
      ["MUW-BA-03", 2.0],
      ["MUW-BA-04", 1.7],
      ["MUW-BA-05", 2.3],
      ["MUW-BA-06", 1.3],
      ["MUW-BA-07", 1.0],
      ["MUW-BA-08", 2.7],
      ["MUW-BA-09", 1.7],
      ["MUW-BA-10", 1.3],
    );
    // 0,7 · (9 · 7,7 + 15 · 2,3 + 12 · 1,0) / 63 + 0,3 · (1,7 + 3 · 1,3) / 4 = 1,2866… + 0,42 = 1,7066…
    expect(grade(hfMuw, hf)).toBe(1.7);
    // (2,0 + 1,7 + 2,3 + 1,3 + 2,7) / 5 = 2,0.
    expect(grade(nfMuw, MUW_NF)).toBe(2);
  });

  it("weighs the master's Prüfungsmodul half, without its practice modules", () => {
    for (const track of ["standard", "museum", "digital"])
      expect(unmet(maMuw, completePlan(maMuw, track), track), track).toEqual([]);
    expect(unmet(maMuw, withAdditional(completePlan(maMuw, "standard"), "MUW-MA-05"))).toEqual([["practice", "under"]]);
    const states = transcript(
      ["MUW-MA-01", 2.0],
      ["MUW-MA-02", 1.7],
      ["MUW-MA-03"],
      ["MUW-MA-04", 2.3],
      ["MUW-MA-06", 2.7],
      ["MUW-MA-07", 1.0],
      ["MUW-MA-09", 1.3],
    );
    // 0,5 · 1,3 + 0,5 · (15 · 4,3 + 12 · 2,7 + 9 · 2,7) / 63 = 0,65 + 0,9619… = 1,6119…
    expect(grade(maMuw, states)).toBe(1.61);
  });

  it("names the semester to speak with the Erasmuskoordination, two before the stay", () => {
    expect(studyRulesOf(hfMuw.id)?.abroadApplication?.studySemester).toBe(3);
    expect(studyRulesOf(maMuw.id)?.abroadApplication?.studySemester).toBe(1);
  });
});

describe("A degree of both", () => {
  it("offers a Hauptfach every other Nebenfach, never its own", () => {
    const minor = AKU_2012.slots.roles.find((slot) => slot.role === "minor");
    if (!minor) throw new Error("aku2012 has a minor slot");
    for (const hf of [hfKla12, hfKla21, hfMuw]) {
      const offered = partOptions(AKU_2012, minor, [hf.id]).map((p) => p.id);
      const own = hf.part?.subject === "musikwissenschaft" ? nfMuw.id : nfKla21.id;
      expect(offered, hf.id).not.toContain(own);
      expect(offered, hf.id).toEqual(
        expect.arrayContaining(
          [nfMuw.id, nfKla21.id, "nf-palaeoanthropologie-po2015", "nf-bwl-po2023"].filter((id) => id !== own),
        ),
      );
    }
  });

  it("weighs the Fachnoten five to three (AT § 29 Abs. 2)", () => {
    const degree = catalogOf({ programme: hfKla21.id, parts: [hfKla21.id, nfMuw.id] });
    expect(catalogIssues(degree)).toEqual([]);
    const both = overallGrade(degree, [...KLA_21, ...MUW_NF], "standard");
    expect(both.parts?.map((p) => p.mean)).toEqual([1.79, 2]);
    // (5 · 1,79 + 3 · 2,0) / 8 = 1,86875, cut to 1,86.
    expect(both.grade).toBe(1.86);
  });

  it("withdraws one working day before a written and three before an oral exam, in the master on the day before both", () => {
    // Thursday 11.02.2027.
    const days = (id: string) => {
      const procedure = examProcedureOf(id);
      return (
        procedure && (["written", "oral"] as const).map((kind) => withdrawalDeadline(procedure, "2027-02-11", kind))
      );
    };
    for (const { id } of [hfKla12, hfKla21, hfMuw, nfMuw]) expect(days(id), id).toEqual(["2027-02-10", "2027-02-08"]);
    expect(days(maMuw.id)).toEqual(["2027-02-10", "2027-02-10"]);
    expect(days(maKla.id)).toEqual(["2027-02-10", "2027-02-03"]);
  });
});
