import { describe, expect, it } from "vitest";
import { MISSING_LINE, weekFill } from "./weekFill";

describe("weekFill", () => {
  const week = { cardHeight: 680, hours: 10, hourHeight: 44 };

  it("leaves the missing groups the room they take, on one line or two", () => {
    const none = weekFill({ ...week, missing: 0 }) ?? 0;
    expect(weekFill({ ...week, missing: MISSING_LINE })).toBe(none - 40);
    expect(weekFill({ ...week, missing: 72 })).toBe(none - 80);
  });

  it("fills nothing where an hour would get less than its usual height", () => {
    expect(weekFill({ ...week, cardHeight: 520, missing: 0 })).toBeUndefined();
    expect(weekFill({ ...week, cardHeight: undefined, missing: 0 })).toBeUndefined();
  });
});
