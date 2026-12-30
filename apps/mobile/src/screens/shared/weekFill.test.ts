import { describe, expect, it } from "vitest";
import { weekFill } from "./weekFill";

describe("weekFill", () => {
  const week = { cardHeight: 680, hours: 10, hourHeight: 44, head: 34 };

  it("leaves the head the room it takes, with the missing groups opened on one line or two", () => {
    const none = weekFill(week) ?? 0;
    expect(weekFill({ ...week, head: 74 })).toBe(none - 40);
    expect(weekFill({ ...week, head: 114 })).toBe(none - 80);
    expect(weekFill({ ...week, foot: true })).toBe(none - 26);
  });

  it("fills nothing where an hour would get less than its usual height", () => {
    expect(weekFill({ ...week, cardHeight: 500 })).toBeUndefined();
    expect(weekFill({ ...week, cardHeight: undefined })).toBeUndefined();
  });
});
