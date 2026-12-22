/** The track rules on EcoBA: what the plan holds, where a module sits, where it counts and what may be a Zusatzleistung. */
import { describe, expect, it } from "vitest";
import { catalogModule } from "../catalog/lookup";
import { bundledCatalog } from "../catalog/registry";
import type { ModuleState } from "../plan/status";
import { studyTimeline } from "../semester/studySemesters";
import { calendar, catalog, profile, state } from "../testFixtures";
import { assignment, countsInChoice, inPlan, mayBeAdditional, placement } from "./track";
import type { ModuleFacts, TrackChoice } from "./types";

const module = (code: string): ModuleFacts => {
  const found = catalogModule(catalog, code);
  if (!found) throw new Error(code);
  return found;
};
const planned = (code: string, track: TrackChoice, s?: ModuleState) => inPlan(catalog, module(code), s, track);

describe("inPlan", () => {
  it("includes the basics, key skills and the thesis from the start", () => {
    expect(planned("B110", "economics")).toBe(true);
    expect(planned("SQ100", "open")).toBe(true);
    expect(planned("BA302", "ba")).toBe(true);
  });

  it("includes an advanced module where the track makes it compulsory (open: compulsory in every track)", () => {
    expect(planned("B220", "economics")).toBe(false);
    expect(planned("B220", "ba")).toBe(true);
    expect(planned("B220", "open")).toBe(false);
    expect(planned("E230", "economics")).toBe(true);
    expect(planned("E230", "none")).toBe(false);
  });

  it("includes anything the student planned, registered, wrote or got recognised", () => {
    for (const status of ["planned", "registered", "running", "passed", "failed", "recognised"] as const) {
      expect(planned("E313", "economics", state("E313", { status })), status).toBe(true);
    }
    expect(planned("E313", "economics")).toBe(false);
    expect(planned("E313", "economics", state("E313"))).toBe(false);
  });

  it("never includes additional modules or courses outside the regulations", () => {
    expect(planned("B110", "economics", state("B110", { status: "passed", additional: true }))).toBe(false);
    expect(planned("SQ888", "economics", state("SQ888", { status: "planned" }))).toBe(false);
  });
});

describe("placement", () => {
  const timeline = studyTimeline(profile(), calendar, "2026-10-15", 6);
  const place = (code: string, track: TrackChoice, s?: ModuleState) =>
    placement(catalog, timeline, module(code), s, track)?.semester ?? null;

  it("follows the model plan of the track, the earliest entry for SQ100", () => {
    expect(place("B110", "economics")).toBe("WS 2026/27");
    expect(place("SQ100", "economics")).toBe("SS 2028");
    expect(place("J200", "ba")).toBe("WS 2027/28");
  });

  it("places a module outside the track's plan only once chosen, in its recommended semester", () => {
    expect(place("J200", "economics")).toBeNull();
    expect(place("J200", "economics", state("J200", { status: "planned" }))).toBe("WS 2027/28");
  });

  it("uses the recommended semester while the track is open, and none for focus modules", () => {
    expect(place("E230", "open")).toBe("WS 2027/28");
    expect(place("E313", "economics", state("E313", { status: "planned" }))).toBeNull();
    expect(place("SQ888", "open")).toBeNull();
    expect(place("SQ888", "open", state("SQ888", { status: "planned" }))).toBe("WS 2026/27");
  });

  it("places a focus module the track's model plan names in that semester, chosen or not", () => {
    const master = bundledCatalog("msc-accounting-and-finance-po2023");
    const at = (s?: ModuleState) =>
      placement(master, timeline, catalogModule(master, "B404") as ModuleFacts, s, "standard")?.semester ?? null;
    expect(at()).toBe("WS 2026/27");
    expect(at(state("B404", { status: "planned" }))).toBe("WS 2026/27");
  });

  it("lets the student's own semester win", () => {
    const own = state("E313", { status: "planned", plannedSemester: "SS 2028" });
    expect(placement(catalog, timeline, module("E313"), own, "economics")).toEqual({
      semester: "SS 2028",
      source: "own",
    });
    expect(place("B110", "economics", state("B110", { plannedSemester: "SS 2027" }))).toBe("SS 2027");
  });
});

describe("Zählt in", () => {
  const choice = (code: string, track: TrackChoice) => countsInChoice(catalog, module(code), track);
  const ids = (code: string, track: TrackChoice) => choice(code, track)?.options.map((o) => o.id) ?? null;

  it("offers a focus module's areas and Elective Studies, its first area by default", () => {
    expect(choice("E313", "economics")).toEqual({
      default: "economicPolicy",
      options: [
        { id: "economicPolicy", name: "Economic Policy" },
        { id: "financialAccounting", name: "Financial Accounting and Business Taxation" },
        { id: "electiveStudies", name: "Elective Studies" },
      ],
    });
    expect(ids("S312", "ba")).toEqual(["dataScience", "electiveStudies"]);
  });

  it("offers a Profilbildung module its Profilbildung block or Elective Studies, the block by default", () => {
    expect(choice("B220", "none")).toEqual({
      default: "profileBusiness",
      options: [
        { id: "profileBusiness", name: "Profilbildungsbereich BWL" },
        { id: "electiveStudies", name: "Elective Studies" },
      ],
    });
    expect(ids("B290", "ba")).toEqual(["profile", "electiveStudies"]);
  });

  it("offers both Profilbildung parts for a module on both lists, VWL by default", () => {
    expect(choice("B240", "none")?.default).toBe("profileEconomics");
    expect(ids("B240", "none")).toEqual(["profileEconomics", "profileBusiness", "electiveStudies"]);
    const business = state("B240", { status: "planned", countsIn: "profileBusiness" });
    expect(assignment(catalog, module("B240"), business, "none")?.block.id).toBe("profileBusiness");
  });

  it("has nothing to choose where the track fixes the place", () => {
    expect(choice("B220", "economics")).toBeNull();
    expect(choice("B220", "ba")).toBeNull();
    expect(choice("B110", "economics")).toBeNull();
    expect(choice("SQ100", "economics")).toBeNull();
    expect(choice("BA302", "economics")).toBeNull();
    expect(choice("SQ888", "economics")).toBeNull();
  });

  it("counts a module where the student put it, and keeps the old area ids valid", () => {
    const at = (code: string, track: TrackChoice, countsIn?: string) => {
      const found = assignment(
        catalog,
        module(code),
        state(code, { status: "planned", ...(countsIn ? { countsIn } : {}) }),
        track,
      );
      return found ? [found.block.id, found.area] : null;
    };
    expect(at("B220", "economics")).toEqual(["focus", "electiveStudies"]);
    expect(at("B220", "none")).toEqual(["profileBusiness", undefined]);
    expect(at("B220", "none", "electiveStudies")).toEqual(["focus", "electiveStudies"]);
    expect(at("E313", "economics")).toEqual(["focus", "economicPolicy"]);
    expect(at("E313", "economics", "marketing")).toEqual(["focus", null]);
    expect(at("E210", "economics", "electiveStudies")).toEqual(["compulsory", undefined]);
  });
});

describe("Zusatzleistung", () => {
  it("is possible for modules the regulations don't require, never for compulsory ones or courses outside them", () => {
    expect(mayBeAdditional(catalog, module("E313"), "economics")).toBe(true);
    expect(mayBeAdditional(catalog, module("B220"), "economics")).toBe(true);
    expect(mayBeAdditional(catalog, module("B220"), "ba")).toBe(false);
    expect(mayBeAdditional(catalog, module("B110"), "open")).toBe(false);
    expect(mayBeAdditional(catalog, module("SQ100"), "economics")).toBe(false);
    expect(mayBeAdditional(catalog, module("BA302"), "economics")).toBe(false);
    expect(mayBeAdditional(catalog, module("SQ888"), "open")).toBe(false);
  });

  it("is never possible where the ordinance sets additionalMaxEcts to 0, and stays allowed when it is null", () => {
    const economics = catalog.rules.economics;
    if (!economics) throw new Error("economics");
    const disallowed = { ...catalog, rules: { ...catalog.rules, economics: { ...economics, additionalMaxEcts: 0 } } };
    const unbounded = { ...catalog, rules: { ...catalog.rules, economics: { ...economics, additionalMaxEcts: null } } };
    expect(mayBeAdditional(disallowed, module("E313"), "economics")).toBe(false);
    expect(mayBeAdditional(unbounded, module("E313"), "economics")).toBe(true);
  });
});
