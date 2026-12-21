import { describe, expect, it } from "vitest";
import { formatClock } from "@studium-autopilot/core";
import { fieldDay, fieldMinute } from "./dateFieldValue";

describe("the browser's date field (Neuer Termin › Datum on Windows)", () => {
  it("takes a whole day the student typed or picked", () => {
    expect(fieldDay("2026-12-10")).toBe("2026-12-10");
    expect(fieldDay("2028-02-29")).toBe("2028-02-29");
  });

  it("takes nothing while it is half typed, and no day that doesn't exist", () => {
    for (const value of ["", "2026-12", "2027-02-29", "2026-13-01", "10.12.2026", "+02026-12-10"])
      expect(fieldDay(value)).toBeNull();
    // A year typed digit by digit is a value at each digit; only the fourth makes it a year a study has.
    for (const value of ["0002-12-05", "0020-12-05", "0202-12-05"]) expect(fieldDay(value)).toBeNull();
    expect(fieldDay("2026-12-05")).toBe("2026-12-05");
  });
});

describe("the browser's time field (Von, Bis, Um)", () => {
  it("reads HH:MM, also with the seconds it may add", () => {
    expect(fieldMinute("08:05")).toBe(8 * 60 + 5);
    expect(fieldMinute("23:59:00")).toBe(23 * 60 + 59);
    expect(fieldMinute("00:00:00.000")).toBe(0);
  });

  it("takes nothing half typed or out of the day", () => {
    for (const value of ["", "8:05", "24:00", "12:60", "12"]) expect(fieldMinute(value)).toBeNull();
  });

  it("shows minutes after midnight as the field holds them, and reads them back", () => {
    for (const minute of [0, 9 * 60 + 5, 18 * 60, 23 * 60 + 59]) expect(fieldMinute(formatClock(minute))).toBe(minute);
  });
});
