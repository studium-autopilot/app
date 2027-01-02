/**
 * The Institut für Naturwissenschaftliche Archäologie's programmes and the Nebenfach Evangelische Theologie with invented students: a
 * complete plan passes, a typical mistake fails, a transcript gives the grade worked out by hand, and the ordinance's withdrawal days.
 */
import { describe, expect, it } from "vitest";
import asheJson from "../../../data/catalogs/msc-archaeological-sciences-and-human-evolution-po2021.json";
import artJson from "../../../data/catalogs/msc-palaeolithic-archaeology-po2022.json";
import evtJson from "../../../data/catalogs/nf-evangelische-theologie-po2014.json";
import nwaJson from "../../../data/catalogs/nf-naturwissenschaftliche-archaeologie-po2015.json";
import palJson from "../../../data/catalogs/nf-palaeoanthropologie-po2015.json";
import { catalogOf } from "../catalog/degree";
import { withdrawalDeadline } from "../regulations/examDates";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { completePlan, outOfTerm, ownCourses, transcript, unmet, withAdditional } from "./completePlans";
import { overallGrade } from "./grade";
import type { ProgrammeCatalog } from "./types";

const load = (json: unknown) => json as ProgrammeCatalog;
const grade = (catalog: ProgrammeCatalog, states: ReturnType<typeof transcript>, track = "standard") =>
  overallGrade(catalog, states, track).grade;
/** The last days to withdraw from a written and an oral exam on Thursday 11.02.2027. */
const withdrawalDays = (id: string) => {
  const procedure = examProcedureOf(id);
  return procedure && (["written", "oral"] as const).map((kind) => withdrawalDeadline(procedure, "2027-02-11", kind));
};
const ashe = load(asheJson);
const art = load(artJson);
const evt = load(evtJson);
const nwa = load(nwaJson);
const pal = load(palJson);

describe("every model plan", () => {
  it("begins no module in a term it isn't offered in", () => {
    for (const catalog of [ashe, art, evt, nwa, pal]) expect(outOfTerm(catalog), catalog.id).toEqual([]);
  });
});

describe("M.Sc. Archaeological Sciences and Human Evolution", () => {
  it("takes the introductions of two other specialisations beside one's own, in each of the seven", () => {
    const tracks = Object.keys(ashe.rules);
    expect(tracks).toHaveLength(7);
    for (const track of tracks) {
      const own = completePlan(ashe, track).map((state) => state.code);
      const others = ["ASHE-3a", "ASHE-3b", "ASHE-3c"].filter((code) => !own.includes(code)).slice(0, 2);
      expect(unmet(ashe, completePlan(ashe, track, ...others), track), track).toEqual([]);
      expect(unmet(ashe, completePlan(ashe, track, ...others.slice(1)), track), track).toEqual([
        ["introductions", "under"],
      ]);
    }
  });

  it("averages every graded module by CP and keeps one decimal, cut (BT § 12)", () => {
    const states = transcript(["ASHE-2", 1.3], ["ASHE-3a", 2.0], ["ASHE-4", 1.7], ["ASHE-1b"], ["ASHE-12", 1.3]);
    // (6 · 5,0 + 30 · 1,3) / 48 = 69 / 48 = 1,4375.
    expect(grade(ashe, states, "archaeobotany")).toBe(1.4);
  });
});

describe("M.Sc. Palaeolithic Archaeology", () => {
  const abroad = { rome: 30, aix: 30 };
  it("fills the semesters in Rome and Aix-Marseille with the courses the student enters", () => {
    const plan = completePlan(art, "standard", "ART 04c");
    expect(unmet(art, plan, "standard", ownCourses(abroad))).toEqual([]);
    expect(unmet(art, plan, "standard", ownCourses({ rome: 30 }))).toEqual([["aix", "under"]]);
    expect(unmet(art, completePlan(art, "standard"), "standard", ownCourses(abroad))).toEqual([
      ["introduction", "under"],
    ]);
  });

  it("averages every graded module by CP and keeps one decimal, cut (BT § 10)", () => {
    const states = transcript(["ART 01", 1.3], ["ART 02", 2.0], ["ART 04a", 1.7], ["ART 05"], ["ART 14", 1.7]);
    // (6 · 5,0 + 30 · 1,7) / 48 = 81 / 48 = 1,6875.
    expect(grade(art, states)).toBe(1.6);
  });
});

describe("the Nebenfächer of the archaeological sciences", () => {
  it("take two electives in Naturwissenschaftliche Archäologie, and one free module in Paläoanthropologie", () => {
    expect(unmet(nwa, completePlan(nwa, "standard", "BNWA-8a", "BNWA-9b"))).toEqual([]);
    expect(unmet(nwa, completePlan(nwa, "standard", "BNWA-8a"))).toEqual([["electives", "under"]]);
    expect(unmet(pal, completePlan(pal, "standard"))).toEqual([]);
    expect(unmet(pal, withAdditional(completePlan(pal, "standard"), "PAL-10"))).toEqual([["elective", "under"]]);
  });

  it("average the graded modules by CP; BNWA-10 has no grade", () => {
    const notes = transcript(["BNWA-1", 1.0], ["BNWA-3", 1.3], ["BNWA-8b", 2.0], ["BNWA-9c", 2.3], ["BNWA-10"]);
    // (1,0 + 1,3 + 2,0 + 2,3) / 4 = 1,65.
    expect(grade(nwa, notes)).toBe(1.65);
    // (1,0 + 1,3 + 2,3) / 3 = 1,5333…
    expect(grade(pal, transcript(["PAL-1", 1.0], ["PAL-4", 1.3], ["PAL-10", 2.3]))).toBe(1.53);
  });
});

describe("Nebenfach Evangelische Theologie", () => {
  it("takes both modules of one Schwerpunktbereich, never of two", () => {
    expect(Object.keys(evt.rules)).toEqual(["at", "ba", "nt", "kg", "st", "pt"]);
    for (const track of Object.keys(evt.rules)) expect(unmet(evt, completePlan(evt, track), track), track).toEqual([]);
    const states = completePlan(evt, "at", "EVTH-N3-NT");
    expect(unmet(evt, states, "at")).toEqual([]);
    expect(unmet(evt, withAdditional(states, "EVTH-N3-AT"), "at")).toEqual([["focus", "under"]]);
  });

  it("averages modules 1 to 4 by CP; the Vertiefungsmodul has no grade (BT § 10)", () => {
    const states = transcript(
      ["EVTH-N1", 1.3],
      ["EVTH-N2-AT", 2.0],
      ["EVTH-N3-AT", 1.7],
      ["EVTH-N4", 2.3],
      ["EVTH-N5"],
    );
    // (12 · 3,6 + 15 · 3,7) / 54 = 98,7 / 54 = 1,8277…
    expect(grade(evt, states, "at")).toBe(1.82);
  });

  it("keeps its Schwerpunktbereiche beside a Hauptfach", () => {
    const degree = catalogOf({ programme: "hf-ufg-po2021", parts: ["hf-ufg-po2021", evt.id] });
    expect(degree.tracks).toHaveLength(6);
    expect(degree.tracks[2]?.name).toContain("Neues Testament");
  });
});

describe("withdrawing", () => {
  it("is possible until the day before in the Nebenfächer's own general parts, under the MRPO six days before an oral exam", () => {
    for (const { id } of [evt, nwa, pal]) expect(withdrawalDays(id), id).toEqual(["2027-02-10", "2027-02-10"]);
    for (const { id } of [ashe, art]) {
      expect(withdrawalDays(id), id).toEqual(["2027-02-10", "2027-02-03"]);
      expect(studyRulesOf(id)?.allExamsBy?.studySemester, id).toBe(7);
    }
  });
});
