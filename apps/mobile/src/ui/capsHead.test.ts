import { describe, expect, it } from "vitest";
import { capsHeadBeside } from "./capsHead";

/** Dynamic Type's body scale as iOS reports it: the largest normal size (23 pt) and AX3, AX5 (40, 53 pt). */
const XXXL = 23 / 17;
const AX3 = 40 / 17;
const AX5 = 53 / 17;
/** Caps stop growing at 1.4×, meta lines at 2× (`Txt`'s limits). */
const sizes = (fontScale: number) => ({ labelSize: 11 * Math.min(1.4, fontScale), metaSize: 13 * Math.min(2, fontScale) });
/** The phone's strip card inside: the window less two 8 pt margins, two 12 pt paddings and the frame. */
const room = (width: number) => width - 16 - 24 - 1;
const label = "Semesterverlauf";
const week = "Woche 7 / 16 · noch 75 Tage";

describe("capsHeadBeside", () => {
  it("keeps the label and the week side by side at the default text size, on every iPhone", () => {
    for (const width of [375, 393, 402, 440]) {
      expect(capsHeadBeside({ label, meta: week, room: room(width), ...sizes(1) })).toBe(true);
      expect(capsHeadBeside({ label, meta: "Woche 16 / 16 · noch 100 Tage", room: room(width), ...sizes(1) })).toBe(true);
    }
  });

  it("puts the week under the label at AX3 and AX5, where the label broke into one- and two-letter pieces (simulator, 23.11.)", () => {
    expect(capsHeadBeside({ label, meta: week, room: room(402), ...sizes(AX3) })).toBe(false);
    expect(capsHeadBeside({ label, meta: week, room: room(402), ...sizes(AX5) })).toBe(false);
  });

  it("stacks wherever the two don't fit with the gap, whatever the size", () => {
    // At the largest normal size the label would have kept ~110 pt beside the week, too few for its ~170.
    expect(capsHeadBeside({ label, meta: week, room: room(402), ...sizes(XXXL) })).toBe(false);
    // A long phase line at the default size on the narrowest iPhone.
    expect(capsHeadBeside({ label, meta: "Vorlesungen ab Mo 12.04. · in 3 Wochen", room: room(375), ...sizes(1) })).toBe(false);
  });

  it("counts the caps' tracking: the label alone is wider than its letters", () => {
    const tight = { label, meta: "", labelSize: 11, metaSize: 13 };
    // 15 capitals at 11 pt with semibold advances come to about 115 pt; the tracking adds 15 × 0.7.
    expect(capsHeadBeside({ ...tight, room: 16 + 118 })).toBe(false);
    expect(capsHeadBeside({ ...tight, room: 16 + 140 })).toBe(true);
  });
});
