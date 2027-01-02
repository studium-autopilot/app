import type { IsoDate } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { journeyLayout, type JourneyInput, type JourneyStop } from "./journeyGeometry";

/** Six semesters from a winter semester on. */
const stops: JourneyStop[] = [2025, 2026, 2027].flatMap((year) => [
  { start: `${year}-10-01`, end: `${year + 1}-03-31`, lines: [`WS ${year - 2000}/${year - 1999}`, "0 / 30 ECTS"] },
  { start: `${year + 1}-04-01`, end: `${year + 1}-09-30`, lines: [`SS ${year - 1999}`, "0 / 30 ECTS"] },
]);
const layout = (width: number, today: IsoDate, milestones: JourneyInput["milestones"]) =>
  journeyLayout({ width, scale: 1, stops, goal: ["B.Sc.", "30.09.28"], today, milestones, pin: "Du bist hier" });
const step = (key: string, date: IsoDate) => ({ key, date, label: key });

// Small and large phones (a snake), a narrow and a wide iPad page (a wave).
const WIDTHS = [320, 343, 361, 390, 430, 700, 900];
/** From the semester's middle to its last day: the pin comes closer to the next ring than a diamond's room. */
const DAYS = ["2027-01-02", "2027-02-20", "2027-03-20", "2027-03-31"];

describe("journeyLayout: a deadline at the end of today's semester", () => {
  const cases = WIDTHS.flatMap((width) => DAYS.map((today) => [width, today] as const));

  it.each(cases)("stands between today and the next semester, %i wide on %s", (width, today) => {
    const { diamonds, pin, stations } = layout(width, today, [step("Frist", "2027-03-31")]);
    const [own, next] = [stations[2]!.at, stations[3]!.at];
    expect(pin!.at).toBeGreaterThan(own);
    expect(diamonds[0]!.at).toBeGreaterThan(pin!.at);
    expect(diamonds[0]!.at).toBeLessThan(next);
  });

  it.each(cases)("has room for two on one day, neither on a ring, %i wide on %s", (width, today) => {
    const { diamonds, pin, stations } = layout(width, today, [
      step("Eine", "2027-03-31"),
      step("Andere", "2027-03-31"),
    ]);
    const at = diamonds.map((d) => d.at).sort((a, b) => a - b);
    expect(at[0]).toBeGreaterThan(pin!.at);
    expect(at[1]! - at[0]!).toBeGreaterThanOrEqual(16);
    expect(at[1]).toBeLessThanOrEqual(stations[3]!.at - 25);
  });

  it("keeps a step that is over behind today and the open one ahead, in the same semester", () => {
    for (const [width, today] of cases) {
      const over = { ...step("Vorbei", "2026-11-15"), behind: true };
      const { diamonds, pin, stations } = layout(width, today, [over, step("Frist", "2027-03-31")]);
      const at = (key: string) => diamonds.find((d) => d.key === key)!.at;
      expect(at("Vorbei"), `${width}, ${today}`).toBeLessThan(pin!.at);
      expect(at("Frist"), `${width}, ${today}`).toBeGreaterThan(pin!.at);
      expect(at("Frist"), `${width}, ${today}`).toBeLessThan(stations[3]!.at);
    }
  });

  it("leaves today where it falls while the semester has nothing ahead", () => {
    const without = layout(390, "2027-03-20", []).pin!.at;
    expect(layout(390, "2027-03-20", [step("Später", "2027-09-30")]).pin!.at).toBe(without);
    expect(layout(390, "2027-03-20", [step("Frist", "2027-03-31")]).pin!.at).toBeLessThan(without);
  });
});
