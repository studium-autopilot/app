import { describe, expect, it } from "vitest";
import { switchNames } from "./switchNames";

describe("a switch row's names (F12)", () => {
  it("names the web build's switch by the row's title, and the row once, by its text", () => {
    expect(switchNames(true, "Erledigt", "Für alle drei Listen")).toEqual({ row: "Erledigt Für alle drei Listen", switch: "Erledigt" });
    expect(switchNames(true, "Uhrzeit")).toEqual({ row: "Uhrzeit", switch: "Uhrzeit" });
  });

  it("leaves iOS and Android as they read the row: by its text, the switch unnamed", () => {
    expect(switchNames(false, "Erledigt", "Für alle drei Listen")).toEqual({});
  });
});
