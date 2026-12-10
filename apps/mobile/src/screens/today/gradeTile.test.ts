import type { OverallGrade } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { gradeTile } from "./gradeTile";

const grade = (value: number | null, missing: string[] = []): OverallGrade => ({ grade: value, groups: [], invalid: [], missing });

describe("Heute's Gesamtnote tile", () => {
  it("says there is no grade yet instead of a lone dash (a first semester, Philip's iPad 12.11.)", () => {
    expect(gradeTile(grade(null), null)).toEqual({ value: "noch keine Note", words: true });
    expect(gradeTile(grade(null), 2)).toEqual({ value: "noch keine Note", words: true, sub: "Zielnote 2,0" });
  });

  it("names passed modules still without their grade", () => {
    expect(gradeTile(grade(null, ["B110", "E101"]), 2).sub).toBe("2 Noten fehlen");
  });

  it("shows the grade with the target under it", () => {
    expect(gradeTile(grade(2.16), 2)).toEqual({ value: "2,16", words: false, sub: "Zielnote 2,0" });
  });
});
