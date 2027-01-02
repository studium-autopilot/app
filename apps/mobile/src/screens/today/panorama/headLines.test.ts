import type { IsoDate } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { textWidth } from "../../../ui/text";
import { headLines } from "./headLines";
import { spireAt } from "./places";

const WEEK = "Woche 6 von 16";
const LONG = "Noch 18 Tage · Vorlesungen ab Mo 12.10.";
const at = (width: number, status: string, more: Partial<Parameters<typeof headLines>[0]> = {}) =>
  headLines({
    today: "2026-09-24" as IsoDate,
    status,
    week: null,
    width,
    inset: 16,
    size: 13,
    wide: width >= 600,
    ...more,
  });

describe("headLines", () => {
  it("puts the date and the week on one line of an iPad's picture, and on two of a phone's", () => {
    expect(at(780, WEEK)).toEqual(["Donnerstag, 24. September · Woche 6 von 16"]);
    expect(at(357, WEEK)).toEqual(["Donnerstag, 24. September", WEEK]);
  });

  it("never runs into the church's spire", () => {
    expect(at(620, LONG)).toEqual(["Donnerstag, 24. September", LONG]);
    for (let width = 600; width < 1300; width += 20)
      for (const status of [WEEK, LONG, "Alles geschrieben · 6 Prüfungen liegen hinter dir"]) {
        const lines = at(width, status);
        if (lines.length === 1)
          expect(16 + textWidth(lines[0]!, "semibold", 13), `${status} at ${width}`).toBeLessThan(spireAt(width));
      }
  });

  it("keeps today's number of lines for every week the boat is moved to", () => {
    const week = { title: "Woche 9", sub: "07.12.–13.12." };
    expect(at(620, LONG, { week })).toEqual(["07.12.–13.12.", "Woche 9"]);
    expect(at(780, WEEK, { week })).toEqual(["07.12.–13.12. · Woche 9"]);
  });
});
