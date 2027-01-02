import { expect, it } from "vitest";
import { DEFAULT_COLOUR_SET, lookOf, themeFor } from "../ui/tokens/theme";
import { firstStartBar, rootStackOptions } from "./stackOptions";

it("draws the system's bar light while the arrival's dark stage stands, and as the page needs it otherwise", () => {
  const bar = (scheme: "light" | "dark", stage: boolean) =>
    rootStackOptions(themeFor(lookOf(scheme, DEFAULT_COLOUR_SET)), false, stage).statusBarStyle;
  expect([bar("light", true), bar("dark", true)]).toEqual(["light", "light"]);
  expect([bar("light", false), bar("dark", false)]).toEqual(["dark", "light"]);
});

it("draws Android's bar for the page that covers the first start when the database can't be opened", () => {
  expect([firstStartBar("light", true, "android"), firstStartBar("dark", true, "android")]).toEqual(["dark", "light"]);
  expect([firstStartBar("light", false, "android"), firstStartBar("light", true, "ios")]).toEqual(["light", "light"]);
});
