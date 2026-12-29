import { describe, expect, it } from "vitest";
import { defaultEnd } from "./eventTimes";
import { startParam } from "./sessionRoute";

describe("a new date's times", () => {
  it("ends an hour and a half later, and on its own day", () => {
    expect(defaultEnd(600)).toBe(690);
    expect(defaultEnd(1380)).toBe(1439);
  });

  it("takes a link's minute only where it is a time of the day", () => {
    expect(startParam("600")).toBe(600);
    expect(startParam("0")).toBe(0);
    for (const bad of [undefined, "", "abc", "-5", "1440", "12.5"]) expect(startParam(bad)).toBeUndefined();
  });
});
