import type { GridItem } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { boxFrame, frameLines, frameText } from "./weekBoxes";

const item = (over: Partial<GridItem>): GridItem =>
  ({ kind: "tutorial", exception: false, cancelReason: null, placeholder: false, online: false, now: false, blockStart: 735, blockEnd: 780, ...over }) as GridItem;

describe("a week box's frame", () => {
  it("sets a box shorter than an hour 14 pt a line where that holds one more: two lines in an iPhone's 45 minutes (review 17.11.)", () => {
    // 45 minutes of the demo week's 45 pt hour, less the 2 pt between boxes: 31.75 pt. At 16 pt a line, one line ("Jahresab-").
    const tutorial = item({});
    expect(frameLines(boxFrame(tutorial, 64.2, true), 31.75)).toBe(1);
    const tight = boxFrame(tutorial, 64.2, true, 31.75);
    expect([tight.line, tight.gap, frameLines(tight, 31.75)]).toEqual([14, 0, 2]);
    // The lines and the frame within the box, what is left as padding (a quarter point here).
    expect(2 * tight.padY + 2 * tight.edgeY + 2 * tight.line).toBeLessThanOrEqual(31.75);
    // At the base hour (38 pt: 26.5) two lines don't fit either way: 16 pt and its padding stay.
    expect(boxFrame(tutorial, 64.2, true, 26.5).line).toBe(16);
    // An hour or more keeps 16 pt lines, and so does a short box where 14 gains nothing.
    expect(boxFrame(item({ blockStart: 600, blockEnd: 720 }), 64.2, true, 74).line).toBe(16);
    // An iPad Pro's 45 minutes at the web's 58 pt hour (41.5 pt): two lines of 16 pt already, two of 14.
    expect(boxFrame(tutorial, 169, false, 41.5).line).toBe(16);
    expect(boxFrame(tutorial, 169, false, 37).line).toBe(14);
  });

  it("keeps 1 pt beside the text in an iPhone SE's column, 3 on an iPhone 18 Pro (\"abschluss\" fit no SE line, review 17.11.)", () => {
    const lecture = item({ kind: "lecture", blockStart: 600, blockEnd: 720 });
    expect(boxFrame(lecture, 58.8, true).padX).toBe(1);
    expect(frameText(boxFrame(lecture, 58.8, true), 58.8)).toBeCloseTo(53.8);
    expect(boxFrame(lecture, 64.2, true).padX).toBe(3);
    // An iPad's boxes as before: 4 pt, 2 in a narrow one.
    expect(boxFrame(lecture, 169, false).padX).toBe(4);
    expect(boxFrame(lecture, 50, false).padX).toBe(2);
  });

  it("counts a box as narrow per 12 pt of its text: a 393 pt iPhone's 61 pt box keeps 1 pt at 1.35 times the size", () => {
    // With 3 pt, 52 pt for text at 1.35 times 12 pt: "Jahres-" fit no line even shrunk, and Tuesday's B180 said "B180" alone.
    const lecture = item({ kind: "lecture", blockStart: 600, blockEnd: 720 });
    expect(boxFrame(lecture, 61.4, true).padX).toBe(3);
    expect(boxFrame(lecture, 61.4, true, undefined, 1.35).padX).toBe(1);
    expect(boxFrame(lecture, 70, false, undefined, 1.35).padX).toBe(2);
    expect(boxFrame(lecture, 80, false, undefined, 1.35).padX).toBe(4);
  });
});
