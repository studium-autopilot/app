import type { Registration, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { axisBar, axisLabels, axisMonths, timeAxis } from "./timeline";

const TODAY = "2026-11-11";

/**
 * A talk's window that names only its opening, as `registrations` gives it: no `until`, closing with the talk (review 21.11.: its
 * bar ran to the axis' end and the axis ended at its opening).
 */
const talk = (from: string, closes: string): Registration => ({ event: {} as StudyEvent, from, closes, phase: "open", registered: false, eventIds: ["vortrag"] });

describe("timeAxis", () => {
  it("starts a week before today and runs to the last window's end", () => {
    const axis = timeAxis([{ from: "2026-12-07", closes: "2027-01-18" }], TODAY);
    expect([axis.start, axis.end]).toEqual(["2026-11-04", "2027-01-18"]);
    expect(axis.months.map((m) => m.month)).toEqual([12, 1]);
    expect(axis.today).toBeCloseTo(7 / 76);
  });

  it("shows at most four weeks of a window that opened long ago, and at most half a year ahead", () => {
    const axis = timeAxis([{ closes: "2027-09-30" }, { from: "2026-08-01", closes: "2026-11-20" }], TODAY);
    expect([axis.start, axis.end]).toEqual(["2026-10-14", "2027-05-12"]);
  });

  it("spans eight weeks at least, so a short window isn't stretched over the width", () => {
    const axis = timeAxis([{ from: "2026-11-09", closes: "2026-11-16" }], TODAY);
    expect([axis.start, axis.end]).toEqual(["2026-11-04", "2026-12-29"]);
  });

  it("puts a month's first day at its share of the axis, and the start's own first day at 0", () => {
    const axis = timeAxis([{ from: "2026-12-01", closes: "2027-01-25" }], "2026-12-08");
    expect(axis.months[0]).toEqual({ at: 0, month: 12 });
  });
});

describe("axisMonths", () => {
  it("names the month the axis begins in at its start, then each first of a month", () => {
    const axis = timeAxis([{ closes: "2027-03-15" }, { from: "2026-10-15", closes: "2026-11-30" }], "2026-11-12");
    expect(axis.start).toBe("2026-10-15");
    expect(axisMonths(axis)).toEqual([{ at: 0, month: 10 }, ...axis.months]);
  });

  it("names a month once where the axis begins on its first day", () => {
    const axis = timeAxis([{ from: "2026-12-01", closes: "2027-01-25" }], "2026-12-08");
    expect(axisMonths(axis)).toEqual(axis.months);
  });
});

describe("axisLabels", () => {
  // Anmeldungen on 12.11.: a window opened 15.10., another runs to March.
  const axis = timeAxis([{ closes: "2027-03-15" }, { from: "2026-10-15", closes: "2026-11-30" }], "2026-11-12");
  const room = { month: 26, today: 36, gap: 8 };

  it("puts 'heute' on a line of its own where a month comes close, and keeps every month (a phone)", () => {
    const { months, todayBelow } = axisLabels(axis, 340, room);
    expect(months.map((m) => m.month)).toEqual([10, 11, 12, 1, 2, 3]);
    expect(todayBelow).toBe(true);
  });

  it("keeps 'heute' on the months' line where it stands clear of them (an iPad)", () => {
    const { months, todayBelow } = axisLabels(axis, 700, room);
    expect(months.map((m) => m.month)).toEqual([10, 11, 12, 1, 2, 3]);
    expect(todayBelow).toBe(false);
  });

  it("drops a month that would run into the next one or past the edge", () => {
    const short = timeAxis([{ from: "2026-11-30", closes: "2027-01-10" }], "2026-12-07");
    expect(short.start).toBe("2026-11-30");
    // The axis begins a day before 01.12.: "Nov" at its start gives way to "Dez".
    expect(axisLabels(short, 340, room).months.map((m) => m.month)).toEqual([12, 1]);
    expect(axisLabels(short, 20, room).months).toEqual([]);
  });
});

describe("a talk's window that names only its opening", () => {
  it("sets the axis' end by the day it closes", () => {
    expect(timeAxis([talk("2026-12-07", "2027-03-12")], TODAY).end).toBe("2027-03-12");
  });

  it("draws its bar to the day it closes, closed on the right", () => {
    const axis = timeAxis([{ from: "2026-11-04", closes: "2026-12-29" }], TODAY);
    expect(axisBar(axis, talk("2026-11-04", "2026-11-17"))).toEqual({ from: 0, to: 0.25, openStart: false, openEnd: false });
  });
});

describe("axisBar", () => {
  const axis = timeAxis([{ from: "2026-11-04", closes: "2026-12-29" }], TODAY);

  it("draws a window from the start of its first day to the end of its last", () => {
    expect(axisBar(axis, { from: "2026-11-04", closes: "2026-11-17" })).toEqual({ from: 0, to: 0.25, openStart: false, openEnd: false });
  });

  it("draws a window without an opening day, or one that began before the axis, open on the left", () => {
    expect(axisBar(axis, { closes: "2026-11-17" })).toMatchObject({ from: 0, openStart: true });
    expect(axisBar(axis, { from: "2026-10-01", closes: "2026-11-17" })).toMatchObject({ from: 0, openStart: true });
  });

  it("draws a window without a closing day, or one that ends after the axis, open on the right", () => {
    expect(axisBar(axis, { from: "2026-12-16" })).toMatchObject({ from: 0.75, to: 1, openEnd: true });
    expect(axisBar(axis, { from: "2026-12-16", closes: "2027-02-01" })).toMatchObject({ to: 1, openEnd: true });
  });
});
