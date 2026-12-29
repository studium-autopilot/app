import { describe, expect, it } from "vitest";
import { opensSwipe, swipeOutcome } from "./swipe";

const BOTH = { right: true, left: true };

describe("swiping a row", () => {
  it("leaves taps and the list's scroll alone", () => {
    expect(opensSwipe(6, 0, BOTH)).toBe(false);
    expect(opensSwipe(20, 18, BOTH)).toBe(false);
    expect(opensSwipe(-20, 4, BOTH)).toBe(true);
    expect(opensSwipe(-20, 4, { right: true, left: false })).toBe(false);
  });

  it("runs the action only from far enough, and sooner in a narrow list", () => {
    expect(swipeOutcome(60, 377, BOTH)).toEqual({ x: 60, side: "right", armed: false });
    expect(swipeOutcome(-96, 377, BOTH)).toEqual({ x: -96, side: "left", armed: true });
    expect(swipeOutcome(-84, 200, BOTH).armed).toBe(true);
  });

  it("gives a little towards a side with nothing behind it, and never runs anything there", () => {
    const outcome = swipeOutcome(-200, 377, { right: true, left: false });
    expect(outcome).toMatchObject({ side: null, armed: false });
    expect(Math.abs(outcome.x)).toBeLessThan(40);
  });
});
