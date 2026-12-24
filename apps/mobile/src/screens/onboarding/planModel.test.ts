import { catalogOf, PROGRAMMES } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { planOf, semesterLine, stretches } from "./planModel";

const ecoba = catalogOf({ programme: "ecoba-po2023" });
const shape = (track: string, now: number | null) =>
  stretches(planOf(ecoba, track), now).map((stretch) => stretch.map((semester) => semester.n));

describe("the plan on the first start's stage", () => {
  it("leaves open what depends on the Variante, as one stretch, until it is chosen", () => {
    expect(shape("open", null)).toEqual([[1], [2], [3, 4, 5], [6]]);
    expect(shape("economics", null)).toEqual([[1], [2], [3], [4], [5], [6]]);
  });

  it("keeps the student's own semester apart from the open ones round it", () => {
    expect(shape("open", 4)).toEqual([[1], [2], [3], [4], [5], [6]]);
  });

  it("names a semester's modules and counts the rest, says so where it is open, and nothing outside the plan", () => {
    const plan = planOf(ecoba, "open");
    expect(semesterLine(plan, 1)).toBe("1. Semester: BWL, Mathe, Datenanalyse und 2 weitere");
    expect(semesterLine(plan, 3)).toBe("3. Semester: je nach Variante");
    expect(semesterLine(plan, 9)).toBeNull();
  });

  it("has something to draw for every programme of the app", () => {
    const bare = PROGRAMMES.filter(
      ({ id }) => !planOf(catalogOf({ programme: id }), "open").some((s) => s.blocks.length),
    );
    expect(bare.map(({ id }) => id)).toEqual([]);
  });
});
