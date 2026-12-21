import { describe, expect, it } from "vitest";
import { catalogOf, type GradeScale } from "@studium-autopilot/core";
import { NO_OUTLOOK, outlookText, targetRowDetail } from "./targetText";

const GRADES: GradeScale = { steps: [1, 1.3, 1.7, 2, 2.3, 2.7, 3, 3.3, 3.7, 4, 5], passedUpTo: 4, decimals: 1 };
const POINTS: GradeScale = {
  kind: "points",
  max: 18,
  passedFrom: 4,
  decimals: 2,
  toGrade: [
    { from: 14, grade: 1 },
    { from: 4, grade: 4 },
    { from: 0, grade: 5 },
  ],
};

describe("outlookText", () => {
  it("says the Zielnote's outlook as before for a single programme or a degree with every part", () => {
    expect(outlookText({ kind: "needs", average: 1.84 }, GRADES)).toBe("Im Schnitt 1,8 in den übrigen Modulen nötig");
    expect(outlookText({ kind: "done", reached: true }, GRADES)).toBe("Erreicht");
    expect(outlookText({ kind: "done", reached: false }, GRADES, [])).toBe("Nicht erreicht");
    expect(outlookText({ kind: "safe" }, GRADES)).toBe("Sicher: Bestehen reicht");
  });

  it("says every conclusion only for the parts in the app while one is missing, never for the degree (CodeRabbit, #71)", () => {
    // B.Ed. with the second subject missing: the loaded parts have no open grade left, the subject still does.
    expect(outlookText({ kind: "done", reached: true }, GRADES, ["subject"])).toBe(
      "Ohne Zweites Fach gerechnet: erreicht",
    );
    expect(outlookText({ kind: "done", reached: false }, GRADES, ["subject"])).toBe(
      "Ohne Zweites Fach gerechnet: nicht erreicht",
    );
    expect(outlookText({ kind: "unreachable" }, GRADES, ["subject"])).toBe(
      "Ohne Zweites Fach gerechnet: nicht mehr erreichbar, auch nicht mit lauter 1,0",
    );
    expect(outlookText({ kind: "needs", average: 2.35 }, GRADES, ["minor"])).toBe(
      "Ohne Nebenfach gerechnet: im Schnitt 2,3 in den übrigen Modulen nötig",
    );
    expect(outlookText({ kind: "safe" }, GRADES, ["subject", "education"])).toBe(
      "Ohne Zweites Fach und Bildungswissenschaften gerechnet: sicher, Bestehen reicht",
    );
  });

  it("keeps the hint before the first grade as it is", () => {
    expect(outlookText({ kind: "none" }, GRADES, ["subject"])).toBe("Ab der ersten Note steht hier der nötige Schnitt");
  });

  it("says a mean in Punkten on the points scale", () => {
    expect(outlookText({ kind: "needs", average: 10.09 }, POINTS)).toBe(
      "Im Schnitt 10,09 Punkte in den übrigen Modulen nötig",
    );
    expect(outlookText({ kind: "unreachable" }, POINTS)).toBe(
      "Nicht mehr erreichbar, auch nicht mit lauter 18 Punkten",
    );
  });
});

describe("targetRowDetail", () => {
  it("promises Studium's Schnitt only where the degree has a Gesamtnote", () => {
    const bed = catalogOf({ programme: "bed-wiwi-po2015", parts: ["bed-wiwi-po2015"] });
    expect(targetRowDetail(bed)).toBe("Studium zeigt, welcher Schnitt dafür nötig ist");
    // The subject part put on points, as `compose` marks one (no bundled degree has a part in Punkten).
    const parts = bed.composition!.parts.map((part, index) =>
      index === 0 ? { ...part, scale: { grades: POINTS, modules: ["L100"] } } : part,
    );
    expect(targetRowDetail({ composition: { ...bed.composition!, parts } })).toBe(NO_OUTLOOK);
  });
});
