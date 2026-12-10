import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { luminance } from "./colour";
import { rootStackOptions } from "./stackOptions";
import { LOOKS, themeFor } from "./theme";

/**
 * A screen without `statusBarStyle` stays at react-native-screens' "auto", which reads the device's appearance: white text on
 * the ivory page with Hell on a dark iPad (18.11.).
 */
describe("the root stack's screens", () => {
  it.each(LOOKS)("set a status bar that stands out from the %s page", (look) => {
    const theme = themeFor(look);
    const expected = luminance(theme.colors.bg) > 0.5 ? "dark" : "light";
    expect(rootStackOptions(theme, true).statusBarStyle).toBe(expected);
    expect(rootStackOptions(theme, false).statusBarStyle).toBe(expected);
  });

  it("are the options the root layout gives its stack", () => {
    const layout = readFileSync(fileURLToPath(new URL("../../app/_layout.tsx", import.meta.url)), "utf8");
    expect(layout).toMatch(/<Stack screenOptions=\{rootStackOptions\(theme, regular\)\}>/);
  });
});
