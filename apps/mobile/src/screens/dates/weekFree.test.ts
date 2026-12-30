import { expect, it } from "vitest";
import { freeNames } from "./weekFree";

it("writes a break's name once, on its first empty day", () => {
  const names = ["Pause", "Pause", "Pause", null, "Feiertag"];
  expect(freeNames(names, [true, false, false, true, false])).toEqual({
    ground: [null, "Pause", null, null, "Feiertag"],
    above: [null, null, null, null, null],
  });
});

it("a free day that holds a date keeps its name, over the hours", () => {
  expect(freeNames([null, "Fronleichnam", null], [true, true, false])).toEqual({
    ground: [null, null, null],
    above: [null, "Fronleichnam", null],
  });
});
