import { describe, expect, it } from "vitest";
import { coverageProblems, duplicateIds, planJourney, selectJourneys } from "./journey-plan.mjs";

const AT = ["--date", "2026-11-16", "--time", "14:00"];
const journey = (args, more = {}) => ({ id: "heute-core", area: "heute", covers: ["heute-head"], args, ...more });

describe("a journey's plan", () => {
  it("reads its arguments as web-shot does", () => {
    const plan = planJourney(journey([...AT, "--viewport", "iphone", "--route", "/mensa", "--tap", "Mensa Morgenstelle", "--expect", "Geöffnet"]));
    expect(plan.settings).toMatchObject({ route: "/mensa", date: "2026-11-16", clock: ["14", "00"], viewports: ["iphone"] });
    expect(plan.steps).toEqual([{ kind: "tap", value: "Mensa Morgenstelle" }, { kind: "expect", value: "Geöffnet" }]);
  });

  it("needs both --date and --time", () => {
    expect(planJourney(journey(["--date", "2026-11-16", "--expect", "Guten Tag"]))).toEqual({ error: "journey heute-core: give both --date and --time" });
    expect(planJourney(journey(["--time", "14:00", "--expect", "Guten Tag"])).error).toMatch(/both --date and --time/);
  });

  it("asserts something", () => {
    expect(planJourney(journey([...AT, "--tap", "Fällt"]))).toEqual({ error: "journey heute-core: asserts nothing (no --expect…)" });
  });

  it("leaves the run's options to the runner and refuses what web-shot refuses", () => {
    expect(planJourney(journey([...AT, "--build", "--expect", "x"])).error).toBe("journey heute-core: unknown or incomplete option --build");
    expect(planJourney(journey([...AT, "--name", "a", "--expect", "x"])).error).toMatch(/unknown or incomplete option --name/);
    expect(planJourney(journey([...AT, "--viewport", "pixel", "--expect", "x"])).error).toMatch(/unknown viewport pixel/);
    expect(planJourney(journey([...AT, "--scroll", "far", "--expect", "x"])).error).toBe("journey heute-core: --scroll takes pixels: far");
  });

  it("needs an id, an area and something it covers", () => {
    expect(planJourney(journey(AT, { id: "Heute Core" })).error).toMatch(/id must be lower case/);
    expect(planJourney(journey(AT, { area: "heute.md" })).error).toMatch(/area must name a feature file/);
    expect(planJourney(journey(AT, { covers: [] })).error).toBe("journey heute-core: covers names no sub-feature");
  });
});

describe("picking journeys", () => {
  const journeys = [
    { id: "heute-core", area: "heute" },
    { id: "mensa", area: "mensa" },
    { id: "heute-todo", area: "heute" },
  ];

  it("takes ids and areas, in manifest order", () => {
    expect(selectJourneys(journeys, []).journeys).toHaveLength(3);
    expect(selectJourneys(journeys, ["heute"]).journeys.map((j) => j.id)).toEqual(["heute-core", "heute-todo"]);
    expect(selectJourneys(journeys, ["heute-todo", "mensa"]).journeys.map((j) => j.id)).toEqual(["mensa", "heute-todo"]);
    expect(selectJourneys(journeys, ["termine"])).toEqual({ error: "--only: no journey or area termine" });
  });

  it("finds a repeated id", () => {
    expect(duplicateIds([...journeys, { id: "mensa" }])).toEqual(["mensa"]);
  });
});

describe("the manifest against the map", () => {
  const areas = new Map([
    ["heute", new Set(["heute-head", "heute-todo"])],
    ["mensa", new Set(["mensa-head"])],
    ["notifications", new Set(["notif-switches"])],
  ]);
  const journeys = [
    { id: "heute-core", area: "heute", covers: ["heute-head"] },
    { id: "mensa", area: "mensa", covers: ["mensa-head"] },
  ];

  it("holds when every area has a journey or a reason", () => {
    expect(coverageProblems(journeys, { notifications: "unit-tested" }, areas)).toEqual([]);
  });

  it("names a covered id the area's file doesn't have, and an area that isn't in the table", () => {
    const wrong = [{ id: "heute-core", area: "heute", covers: ["heute-headline"] }, { id: "x", area: "kantine", covers: ["a-b"] }, journeys[1]];
    expect(coverageProblems(wrong, { notifications: "unit-tested" }, areas)).toEqual([
      "journey heute-core: covers heute-headline, which features/heute.md doesn't name",
      "journey x: area kantine is not in the feature table of features/README.md",
    ]);
  });

  it("names an area without a journey or a reason, and a reason for nothing", () => {
    expect(coverageProblems([journeys[0]], { notifications: "unit-tested", heute: "why", kantine: "?" }, areas)).toEqual([
      "area mensa: no journey covers it and journeys.mjs gives no reason (UNCOVERED)",
      "UNCOVERED heute: it has a journey; drop the reason",
      "UNCOVERED kantine: not an area of the feature table",
    ]);
  });
});
