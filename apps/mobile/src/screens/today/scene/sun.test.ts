import { berlinToUtc, type IsoDate } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { contrast } from "../../../ui/tokens";
import { lightAt } from "./light";
import { moonPhase, sunAt } from "./sun";

const at = (date: IsoDate, clock: string) => {
  const [hour = 0, minute = 0] = clock.split(":").map(Number);
  return berlinToUtc(date, hour * 60 + minute);
};

describe("sunAt", () => {
  it.each([
    ["2026-12-21", "08:13", "16:29"],
    ["2027-06-21", "05:23", "21:29"],
    ["2026-10-20", "07:52", "18:24"],
  ])("rises and sets in Tübingen on %s when the almanac says, within ten minutes", (date, rise, set) => {
    // The almanac's sunrise is the disc's upper edge, refracted: 0.83° under the horizon.
    for (const [clock, rising] of [
      [rise, true],
      [set, false],
    ] as const) {
      const sun = sunAt(at(date, clock));
      expect(Math.abs(sun.altitude + 0.83)).toBeLessThan(1.6);
      expect(sun.rising).toBe(rising);
    }
  });
});

describe("moonPhase", () => {
  it("is new and full on known days", () => {
    const eclipseOfTheSun = moonPhase(at("2026-08-12", "19:45"));
    expect(Math.min(eclipseOfTheSun, 1 - eclipseOfTheSun)).toBeLessThan(0.03);
    expect(Math.abs(moonPhase(at("2026-08-28", "06:15")) - 0.5)).toBeLessThan(0.03);
  });
});

describe("lightAt", () => {
  it("keeps the words readable on every sky of the day", () => {
    const failing: string[] = [];
    for (const rising of [true, false])
      for (let altitude = -20; altitude <= 65; altitude += 0.5) {
        const light = lightAt({ altitude, rising });
        const worst = contrast(light.ink, light.top);
        if (worst < 4.5) failing.push(`${rising ? "morning" : "evening"} ${altitude}: ${worst.toFixed(2)}`);
      }
    expect(failing).toEqual([]);
  });

  it("lights the lamps at dusk and not at noon", () => {
    expect(lightAt({ altitude: 40, rising: true })).toMatchObject({ dark: false, night: false, windows: 0 });
    expect(lightAt({ altitude: -3, rising: false })).toMatchObject({ dark: true, night: false });
    expect(lightAt({ altitude: -30, rising: false }).night).toBe(true);
  });
});
