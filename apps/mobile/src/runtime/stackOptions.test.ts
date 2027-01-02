import { expect, it } from "vitest";
import { DEFAULT_COLOUR_SET, lookOf, themeFor } from "../ui/tokens/theme";
import { rootStackOptions } from "./stackOptions";

it("draws the system's bar light while the arrival's dark stage stands, and as the page needs it otherwise", () => {
  const bar = (scheme: "light" | "dark", stage: boolean) =>
    rootStackOptions(themeFor(lookOf(scheme, DEFAULT_COLOUR_SET)), false, stage).statusBarStyle;
  expect([bar("light", true), bar("dark", true)]).toEqual(["light", "light"]);
  expect([bar("light", false), bar("dark", false)]).toEqual(["dark", "light"]);
});
