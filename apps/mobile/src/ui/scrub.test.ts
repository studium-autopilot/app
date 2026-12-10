import { describe, expect, it } from "vitest";
import { scrubCell, scrubStep, TAP_SLOP, type ScrubEvent, type ScrubState } from "./scrub";

const run = (start: ScrubState, events: readonly ScrubEvent[]) => events.reduce(scrubStep, start);
const none: ScrubState = { index: null, before: null, touch: null };
const down = (cell: number, x = 50, y = 30): ScrubEvent => ({ kind: "down", cell, x, y });
const move = (cell: number, x: number, y: number): ScrubEvent => ({ kind: "move", cell, x, y });
const up: ScrubEvent = { kind: "up" };

describe("picking a chart's cell by touch", () => {
  it("picks the cell a tap lifts on, not before", () => {
    expect(run(none, [down(3)]).index).toBeNull();
    expect(run(none, [down(3), up]).index).toBe(3);
    // A finger's wobble within the slop is still a tap on the cell it went down on.
    expect(run(none, [down(3), move(3, 50 + TAP_SLOP - 1, 30 + 4), up]).index).toBe(3);
  });

  it("moves the pick along a sideways drag and keeps it after lifting", () => {
    expect(run(none, [down(3), move(4, 50 + TAP_SLOP + 2, 32)]).index).toBe(4);
    expect(run(none, [down(3), move(4, 64, 32), move(6, 90, 40), up]).index).toBe(6);
  });

  it("picks nothing when a swipe began on the chart, even if the scroll view never takes it over (review o4: \"So 15.11.: 0 Karten\")", () => {
    expect(run(none, [down(4), move(4, 52, 30 + TAP_SLOP + 5), up]).index).toBeNull();
    expect(run(none, [down(4), move(5, 60, 80), move(6, 70, 140), up]).index).toBeNull();
    expect(run(none, [down(4), move(4, 51, 60), { kind: "scrolled" }]).index).toBeNull();
  });

  it("keeps an earlier pick through a scroll, and the default a chart starts with", () => {
    const picked = run(none, [down(2), up]);
    expect(run(picked, [down(6), move(6, 50, 90), up]).index).toBe(2);
    expect(run(picked, [down(6), { kind: "scrolled" }]).index).toBe(2);
    expect(run({ index: 0, before: 0, touch: null }, [down(9), move(9, 50, 100), up]).index).toBe(0);
    expect(run(none, [{ kind: "pick", index: 1 }, down(7), { kind: "scrolled" }]).index).toBe(1);
  });

  it("finds the cell under the finger, clamped to the chart", () => {
    const size = { width: 140, height: 70 };
    expect(scrubCell(0, 0, size, 14, 1)).toBe(0);
    expect(scrubCell(139, 10, size, 14, 1)).toBe(13);
    expect(scrubCell(200, 10, size, 14, 1)).toBe(13);
    expect(scrubCell(-5, 10, size, 14, 1)).toBe(0);
    // Weeks as columns, days as rows: column 2, row 3.
    expect(scrubCell(25, 35, size, 14, 7)).toBe(2 * 7 + 3);
    expect(scrubCell(10, 10, { width: 0, height: 0 }, 14, 1)).toBeNull();
  });
});
