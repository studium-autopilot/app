import { describe, expect, it } from "vitest";
import { crashState, CRASH_TEXT, NO_CRASH } from "./crashState";

describe("the crash screen's state", () => {
  it("fails for anything thrown, a string or a broken date's RangeError too", () => {
    expect(crashState(new RangeError("Invalid date"))).toEqual({ failed: true, name: "RangeError" });
    expect(crashState("kaputt")).toEqual({ failed: true, name: "string" });
  });

  it("fails for a thrown null too, which would otherwise draw the throwing screen again and again", () => {
    expect(crashState(null)).toEqual({ failed: true, name: "null" });
    expect(crashState(undefined)).toEqual({ failed: true, name: "undefined" });
    expect(NO_CRASH).toEqual({ failed: false });
  });

  it("speaks German and shows no error text", () => {
    expect(Object.values(CRASH_TEXT).join(" ")).not.toMatch(/Error|undefined/);
  });
});
