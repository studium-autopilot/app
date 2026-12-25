import { expect, it } from "vitest";
import { LOOK_TRIAL, TODAY_LOOK, TODAY_LOOKS } from "./todayLooks";

it("offers the three designs of Heute on this branch only, Plakat first", () => {
  expect(LOOK_TRIAL).toBe(true);
  expect(TODAY_LOOK).toBe("plakat");
  expect(TODAY_LOOKS.map((look) => look.label)).toEqual(["Plakat", "Zifferblatt", "Wandtafel"]);
});
