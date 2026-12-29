import { expect, it } from "vitest";
import { startParam } from "./sessionRoute";

it("takes a link's minute only where it is a time of the day", () => {
  expect(startParam("600")).toBe(600);
  expect(startParam("0")).toBe(0);
  for (const bad of [undefined, "", "abc", "-5", "1440", "12.5"]) expect(startParam(bad)).toBeUndefined();
});
