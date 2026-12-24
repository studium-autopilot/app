import { expect, it } from "vitest";
import { noteStart, takeStart } from "./arrival";

it("welcomes once after a first start, and never without one (a restore from another device)", () => {
  expect(takeStart()).toBeNull();
  noteStart("Lena");
  expect(takeStart()).toEqual({ name: "Lena" });
  expect(takeStart()).toBeNull();
});
