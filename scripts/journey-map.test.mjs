import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { featureIds, journeyMapProblems, tableAreas } from "./journey-map.mjs";
import { JOURNEYS, UNCOVERED } from "./journeys.mjs";

const skill = join(import.meta.dirname, "../.claude/skills/verify-app");

describe("the verification map as the journey suite reads it", () => {
  it("takes the areas from the feature table's links", () => {
    const readme = "# Map\n\n| a | b |\n| [x.md](./x.md) | no |\n\n## Features\n\n| Area | File |\n|---|---|\n| Heute | [heute.md](./heute.md) |\n| Mensa | [mensa.md](./mensa.md) |\n";
    expect(tableAreas(readme)).toEqual(["heute", "mensa"]);
  });

  it("takes the ids a sub-feature's list item starts with, not commands or other sections' items", () => {
    const markdown = [
      "## How to get to it",
      "- `not-an-id` here",
      "## Sub-features",
      "- `heute-glance`, `heute-tiles`, `heute-strip` (web) `apps/x.ts#y`",
      "  - `heute-nested` is a command's line",
      "- `RUN --routes \"heute=/\"`, `RUN --devices x`",
      "- `demo` alone",
      "## Gotchas",
      "- `gotcha-item` there",
    ].join("\n");
    expect([...featureIds(markdown)]).toEqual(["heute-glance", "heute-tiles", "heute-strip"]);
  });

  it("finds the manifest in step with the map", () => {
    expect(journeyMapProblems(skill)).toEqual([]);
  });

  it("names a covered id that the map doesn't have and an area left without a journey", () => {
    const changed = JOURNEYS.filter((j) => j.area !== "mensa").map((j) => (j.id === "heute-core" ? { ...j, covers: ["heute-headline"] } : j));
    expect(journeyMapProblems(skill, changed, UNCOVERED)).toEqual([
      "journey heute-core: covers heute-headline, which features/heute.md doesn't name",
      "area mensa: no journey covers it and journeys.mjs gives no reason (UNCOVERED)",
    ]);
  });

  it("names a journey whose arguments web-shot wouldn't take, and a repeated id", () => {
    const changed = [...JOURNEYS, { ...JOURNEYS[0], args: ["--date", "2026-11-16", "--expect", "Guten Tag"] }];
    expect(journeyMapProblems(skill, changed, UNCOVERED)).toEqual([
      "journey heute-core: give both --date and --time",
      "journey heute-core: the id is used more than once",
    ]);
  });
});
