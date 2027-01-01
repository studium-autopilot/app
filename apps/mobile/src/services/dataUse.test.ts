import { expect, it } from "vitest";
import { fileLimit } from "./dataUse";

it("loads a usual script over mobile data, everything in a Wi-Fi, and nothing by itself while the student saves data", () => {
  const script = 4_000_000;
  const book = 40_000_000;
  expect([script <= fileLimit("metered"), book <= fileLimit("metered")]).toEqual([true, false]);
  expect(book <= fileLimit("free")).toBe(true);
  expect(fileLimit("saving")).toBe(0);
});
