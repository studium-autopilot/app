import { describe, expect, it } from "vitest";
import { parseJourneyArgs, planJourney, selectJourneys } from "./journey-plan.mjs";
import { JOURNEYS, SMOKE_JOURNEYS } from "./journeys.mjs";
import { EXPORT_LIMIT } from "./web-export.mjs";

describe("JOURNEYS and SMOKE_JOURNEYS", () => {
  it("plans every journey in the manifest without errors and with unique ids", () => {
    const ids = new Set();
    for (const journey of JOURNEYS) {
      expect(ids.has(journey.id), `duplicate journey id: ${journey.id}`).toBe(false);
      ids.add(journey.id);
      const planned = planJourney(journey);
      expect(planned.error, `${journey.id}: ${planned.error}`).toBeUndefined();
    }
  });

  it("defines SMOKE_JOURNEYS with valid unique ids covering every journey area", () => {
    expect(new Set(SMOKE_JOURNEYS).size).toBe(SMOKE_JOURNEYS.length);
    const picked = selectJourneys(JOURNEYS, SMOKE_JOURNEYS, { idsOnly: true });
    expect(picked.error).toBeUndefined();
    expect(picked.journeys).toHaveLength(SMOKE_JOURNEYS.length);
    expect(picked.journeys.map((j) => j.id)).toEqual(SMOKE_JOURNEYS);

    const allAreas = new Set(JOURNEYS.map((j) => j.area));
    const smokeAreas = new Set(picked.journeys.map((j) => j.area));
    expect(smokeAreas).toEqual(allAreas);
  });

  it("matches only exact ids when idsOnly is true even if an id shares an area name", () => {
    const byId = selectJourneys(JOURNEYS, ["lernplan", "postfach"], { idsOnly: true });
    expect(byId.error).toBeUndefined();
    expect(byId.journeys.map((j) => j.id)).toEqual(["lernplan", "postfach"]);

    const byArea = selectJourneys(JOURNEYS, ["lernplan"]);
    expect(byArea.journeys.length).toBeGreaterThan(1);
  });
});

describe("parseJourneyArgs", () => {
  it("returns defaults when given no arguments", () => {
    expect(parseJourneyArgs([])).toEqual({
      only: [],
      smoke: false,
      build: false,
      jobs: 4,
      name: null,
      exportLimit: EXPORT_LIMIT,
    });
  });

  it("parses --build, --smoke, --jobs, --name, and --export-limit", () => {
    expect(parseJourneyArgs(["--build", "--smoke", "--jobs", "3", "--name", "ci", "--export-limit", "300"])).toEqual({
      only: [],
      smoke: true,
      build: true,
      jobs: 3,
      name: "ci",
      exportLimit: 300,
    });
  });

  it("reads SA_WEB_EXPORT_LIMIT from env when --export-limit is omitted", () => {
    expect(parseJourneyArgs(["--build"], { SA_WEB_EXPORT_LIMIT: "180" }).exportLimit).toBe(180);
  });

  it("rejects combining --smoke with --only (including an empty operand)", () => {
    expect(parseJourneyArgs(["--smoke", "--only", "heute"]).error).toContain("--smoke and --only");
    expect(parseJourneyArgs(["--smoke", "--only", ""]).error).toBeDefined();
  });

  it("rejects empty --only and --export-limit operands instead of ignoring them", () => {
    expect(parseJourneyArgs(["--only", ""]).error).toContain("malformed");
    expect(parseJourneyArgs(["--only", ","]).error).toContain("malformed");
    expect(parseJourneyArgs(["--export-limit", ""], { SA_WEB_EXPORT_LIMIT: "180" }).error).toContain("malformed");
  });

  it("rejects malformed options and missing values", () => {
    expect(parseJourneyArgs(["--jobs"]).error).toContain("needs a value");
    expect(parseJourneyArgs(["--jobs", "0"]).error).toContain("malformed");
    expect(parseJourneyArgs(["--export-limit", "0"]).error).toContain("malformed");
    expect(parseJourneyArgs(["--unknown", "x"]).error).toContain("unknown");
  });
});
