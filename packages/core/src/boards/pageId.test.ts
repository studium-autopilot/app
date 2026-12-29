import { expect, it } from "vitest";
import { isPageOf, pageId } from "./pageId";

it("tells a page from the id its assistant asked for, also a long one", () => {
  const long = "a".repeat(32);
  expect(pageId("gym", "x8d2k")).toBe("gym-x8d2k");
  expect(pageId(long, "x8d2k")).toHaveLength(32);
  expect(isPageOf(pageId("gym", "x8d2k"), "gym")).toBe(true);
  expect(isPageOf(pageId(long, "x8d2k"), long)).toBe(true);
  expect(isPageOf(pageId("gym-beine", "x8d2k"), "gym")).toBe(false);
  expect(isPageOf("gym", "gym")).toBe(false);
});
