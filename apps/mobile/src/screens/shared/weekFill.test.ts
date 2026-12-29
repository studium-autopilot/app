import { describe, expect, it } from "vitest";
import { weekFill } from "./weekFill";

describe("weekFill", () => {
  const week = { cardHeight: 680, hours: 10, hourHeight: 44, head: 106 };

  it("leaves the head the room it takes, with the missing groups on one line or two", () => {
    const none = weekFill(week) ?? 0;
    expect(weekFill({ ...week, head: 146 })).toBe(none - 40);
    expect(weekFill({ ...week, head: 186 })).toBe(none - 80);
  });

  it("fills nothing where an hour would get less than its usual height", () => {
    expect(weekFill({ ...week, cardHeight: 520 })).toBeUndefined();
    expect(weekFill({ ...week, cardHeight: undefined })).toBeUndefined();
  });
});
