import { addDays } from "@studium-autopilot/core";
import { afterAll, describe, expect, it } from "vitest";
import { pickedDay, pickedMinute, pickerDay, pickerTime } from "./pickerValues";

// The phone's zone decides what the pickers read: Berlin itself, a zone behind UTC and one far ahead of it.
const ZONES = ["Europe/Berlin", "America/Los_Angeles", "Pacific/Auckland"];
// A winter and a summer day, the nights Berlin's summer time starts and ends, and the day after its start.
const DAYS = ["2027-01-15", "2027-07-15", "2027-03-28", "2027-10-31", "2027-03-30"];

const before = process.env.TZ;
afterAll(() => {
  process.env.TZ = before;
});

describe.each(ZONES)("Android's picker values in %s", (zone) => {
  it("give the date picker the day as its UTC day, and take the UTC day it reports as the day tapped", () => {
    process.env.TZ = zone;
    for (const day of DAYS) {
      // Material shows the UTC day of the instant it is given and reports the UTC midnight of the day tapped.
      const shown = new Date(pickerDay(day));
      expect([shown.getUTCFullYear(), shown.getUTCMonth() + 1, shown.getUTCDate(), shown.getUTCHours()], day).toEqual([
        ...day.split("-").map(Number),
        0,
      ]);
      const next = addDays(day, 1);
      expect(pickedDay(new Date(pickerDay(next))), day).toBe(next);
    }
  });

  it("give the time picker each minute of the day as the phone's clock reads it, and take the one set back unchanged", () => {
    process.env.TZ = zone;
    for (let minute = 0; minute < 1440; minute++) {
      // Android's time dialog reads the hour and minute in the phone's zone and sets the picked ones on the same day.
      const shown = new Date(pickerTime(minute));
      expect(shown.getHours() * 60 + shown.getMinutes(), `${zone} ${minute}`).toBe(minute);
      const picked = new Date(shown);
      picked.setHours(Math.floor((1439 - minute) / 60), (1439 - minute) % 60);
      expect(pickedMinute(picked), `${zone} ${minute}`).toBe(1439 - minute);
    }
    expect(pickedMinute(new Date(pickerTime(150)))).toBe(150);
  });
});
